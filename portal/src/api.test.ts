import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  approveDesktopTicket,
  createOrder,
  getAccountMe,
  getCsrfToken,
  getOrderRefundPreview,
  mapErrorCodeToMessage,
  safeNextPath,
  submitOrderRefund,
  toRouterPath,
  unbindIdentity,
  updateNotifyPrefs,
  wechatLoginUrl,
} from './api';
import { adjustAdminAccountCredits } from './adminApi';
import { formatCreditsUnits, formatDateTime, formatMoney } from './utils/format';
import { en } from './i18n/en';
import { zh } from './i18n/zh';

describe('getCsrfToken', () => {
  it('extracts zeru_csrf cookie accurately without matching partial names', () => {
    expect(getCsrfToken('foo=1; not_zeru_csrf=bad; zeru_csrf=token123; bar=2')).toBe(
      'token123',
    );
    expect(getCsrfToken('zeru_csrf=abc%2Bdef%3D')).toBe('abc+def=');
    expect(getCsrfToken('foo=1; bar=2')).toBeNull();
    expect(getCsrfToken('')).toBeNull();
  });
});

describe('safeNextPath & wechatLoginUrl', () => {
  it('accepts valid /app relative paths and preserves query params', () => {
    expect(safeNextPath('/app')).toBe('/app');
    expect(safeNextPath('/app/')).toBe('/app/');
    expect(safeNextPath('/app/pricing')).toBe('/app/pricing');
    expect(safeNextPath('/app/auth/desktop?ticket=t1&device=MyPC')).toBe(
      '/app/auth/desktop?ticket=t1&device=MyPC',
    );
  });

  it('rejects open redirects, protocol-relative URLs, backslashes, and path traversal', () => {
    expect(safeNextPath('https://evil.com/app')).toBe('/app/account');
    expect(safeNextPath('//evil.com/app')).toBe('/app/account');
    expect(safeNextPath('/\\evil.com')).toBe('/app/account');
    expect(safeNextPath('/app/../evil')).toBe('/app/account');
    expect(safeNextPath('/app/../../secret')).toBe('/app/account');
    expect(safeNextPath('javascript:alert(1)')).toBe('/app/account');
    expect(safeNextPath('/other')).toBe('/app/account');
    expect(safeNextPath('/app-evil')).toBe('/app/account');
    expect(safeNextPath(null)).toBe('/app/account');
    expect(safeNextPath('   ')).toBe('/app/account');
  });

  it('converts safe /app paths to BrowserRouter relative paths', () => {
    expect(toRouterPath('/app')).toBe('/account');
    expect(toRouterPath('/app/')).toBe('/account');
    expect(toRouterPath('/app/pricing')).toBe('/pricing');
    expect(toRouterPath('/app/auth/desktop?ticket=123')).toBe('/auth/desktop?ticket=123');
  });

  it('builds sanitized wechatLoginUrl', () => {
    expect(wechatLoginUrl('/app/pricing', 'login')).toBe(
      '/api/v1/auth/wechat/start?next=%2Fapp%2Fpricing&mode=login',
    );
    expect(wechatLoginUrl('https://evil.com', 'bind')).toBe(
      '/api/v1/auth/wechat/start?next=%2Fapp%2Faccount&mode=bind',
    );
  });
});

describe('error mapping', () => {
  it('maps all documented server error codes to friendly Chinese messages', () => {
    const expectedCodes = [
      'identity_already_bound',
      'last_identity_cannot_unbind',
      'unauthorized',
      'ticket_consumed',
      'ticket_expired',
      'otp_invalid_or_expired',
      'csrf_invalid',
      'subscription_frozen',
      'rate_limited',
      'unsupported_provider',
      'refund_window_expired',
      'no_refundable_period',
      'refund_in_progress',
      'refund_provider_unavailable',
    ] as const;
    for (const code of expectedCodes) {
      expect(mapErrorCodeToMessage(code)).toBe(zh.errors[code]);
    }
    expect(mapErrorCodeToMessage('unknown_custom', '自定义提示')).toBe('自定义提示');
    expect(mapErrorCodeToMessage('unknown_custom', '')).toBe(zh.errors.unknown);
  });

  it('maps error codes to English when locale is en and formats USD/CNY money', () => {
    expect(mapErrorCodeToMessage('unauthorized', null, 'en')).toBe(en.errors.unauthorized);
    expect(mapErrorCodeToMessage('insufficient_credits', null, 'en')).toBe(
      en.errors.insufficient_credits,
    );
    expect(mapErrorCodeToMessage('channel_disabled', null, 'en')).toBe(
      en.errors.channel_disabled,
    );
    expect(mapErrorCodeToMessage('channel_disabled', null, 'zh-CN')).toBe(
      zh.errors.channel_disabled,
    );
    expect(mapErrorCodeToMessage('unknown_custom', '', 'en')).toBe(en.errors.unknown);

    expect(formatMoney(3999, 'USD')).toBe('$39.99');
    expect(formatMoney(399, 'USD')).toBe('$3.99');
    expect(formatMoney(450, 'USD')).toBe('$4.50');
    expect(formatMoney(9800, 'CNY')).toBe('¥98');
    expect(formatMoney(1683, 'CNY')).toBe('¥16.83');

    const enDate = formatDateTime('2026-12-06T12:30:00Z', 'en');
    const zhDate = formatDateTime('2026-12-06T12:30:00Z', 'zh-CN');
    expect(enDate).toContain('2026');
    expect(zhDate).toContain('2026');
  });
});

describe('fetch credentials & CSRF header injection', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    document.cookie = 'zeru_csrf=csrf_secret_xyz; path=/';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    document.cookie = 'zeru_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    vi.restoreAllMocks();
  });

  it('sends credentials=include on GET without X-Zeru-CSRF', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          account: { id: 'acc_1', display_name: 'Alice' },
          identities: [],
          subscription: null,
          licenses: [],
        }),
        { status: 200 },
      ),
    );
    globalThis.fetch = fetchMock;

    const res = await getAccountMe();
    expect(res.account.id).toBe('acc_1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/account/me');
    expect(init.credentials).toBe('include');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Zeru-CSRF']).toBeUndefined();
  });

  it('attaches X-Zeru-CSRF from cookie on POST and DELETE requests', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 })),
    );
    globalThis.fetch = fetchMock;

    await approveDesktopTicket('dlt_123');
    await unbindIdentity('wechat');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, postInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(postInit.method).toBe('POST');
    expect(postInit.credentials).toBe('include');
    expect((postInit.headers as Record<string, string>)['X-Zeru-CSRF']).toBe('csrf_secret_xyz');

    const [delUrl, delInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(delUrl).toBe('/api/v1/account/identities/wechat');
    expect(delInit.method).toBe('DELETE');
    expect(delInit.credentials).toBe('include');
    expect((delInit.headers as Record<string, string>)['X-Zeru-CSRF']).toBe('csrf_secret_xyz');
  });

  it('throws ApiError with mapped Chinese message on error response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: 'identity_already_bound', message: 'conflict' }),
        { status: 409 },
      ),
    );

    await expect(unbindIdentity('email')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'identity_already_bound',
      message: zh.errors.identity_already_bound,
    } satisfies Partial<ApiError>);
  });

  it('calls refund-preview via GET and submitOrderRefund via POST with CSRF header', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            out_trade_no: 'ZR100',
            order_kind: 'cloud_subscription',
            eligible: true,
            message: 'ok',
            refund_kind: 'prorated',
            is_cooling_off: false,
            is_future_period: false,
            original_amount_minor: 1800,
            already_refunded_minor: 0,
            refund_amount_minor: 1683,
            currency: 'CNY',
            total_days: 31,
            used_days: 2,
            refundable_days: 29,
            deduct_days: 29,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'succeeded',
            payment_status: 'partially_refunded',
            refunded_amount_minor: 1683,
            refund: {
              id: 'ref_1',
              out_refund_no: 'ZRR1',
              refund_kind: 'prorated',
              amount_minor: 1683,
              currency: 'CNY',
              deduct_days: 29,
              status: 'succeeded',
              created_at: '2026-12-03T00:00:00Z',
            },
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock;

    const preview = await getOrderRefundPreview('ZR100');
    expect(preview.refund_amount_minor).toBe(1683);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/orders/ZR100/refund-preview',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );

    const submitted = await submitOrderRefund('ZR100', '暂不需要');
    expect(submitted.payment_status).toBe('partially_refunded');
    const [url, postInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe('/api/v1/orders/ZR100/refund');
    expect(postInit.method).toBe('POST');
    expect((postInit.headers as Record<string, string>)['X-Zeru-CSRF']).toBe('csrf_secret_xyz');
    expect(postInit.body).toBe(JSON.stringify({ reason: '暂不需要' }));
  });

  it('formats credit_units cleanly and sends camelCase payloads with CSRF for notify prefs, credit_pack order, and admin credit adjustment', async () => {
    expect(formatCreditsUnits(200)).toBe('20');
    expect(formatCreditsUnits(5)).toBe('0.5');
    expect(formatCreditsUnits(15)).toBe('1.5');
    expect(formatCreditsUnits(-15)).toBe('-1.5');
    expect(formatCreditsUnits(null)).toBe('0');

    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 })),
    );
    globalThis.fetch = fetchMock;

    await updateNotifyPrefs(true);
    await createOrder({ provider: 'alipay', plan_code: 'credit_pack', credits: 100 });
    await adjustAdminAccountCredits('acc_1', {
      units: 200,
      reason: '补偿',
      expiresDays: 90,
    });

    const [prefsUrl, prefsInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(prefsUrl).toBe('/api/v1/notify/prefs');
    expect(prefsInit.method).toBe('PATCH');
    expect((prefsInit.headers as Record<string, string>)['X-Zeru-CSRF']).toBe('csrf_secret_xyz');
    expect(prefsInit.body).toBe(JSON.stringify({ allowTitle: true }));

    const [orderUrl, orderInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(orderUrl).toBe('/api/v1/orders');
    expect(orderInit.method).toBe('POST');
    expect(orderInit.body).toBe(
      JSON.stringify({ provider: 'alipay', plan_code: 'credit_pack', credits: 100 }),
    );

    const [adjUrl, adjInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(adjUrl).toBe('/api/v1/admin/accounts/acc_1/credits/adjust');
    expect(adjInit.method).toBe('POST');
    expect((adjInit.headers as Record<string, string>)['X-Zeru-CSRF']).toBe('csrf_secret_xyz');
    expect(adjInit.body).toBe(JSON.stringify({ units: 200, reason: '补偿', expiresDays: 90 }));
  });
});
