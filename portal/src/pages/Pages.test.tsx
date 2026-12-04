import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from '../App';
import { zh } from '../i18n/zh';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCKQR'),
  },
}));

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
}

describe('Portal pages', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('LoginPage disables WeChat login when wechat_login_enabled=false and preserves safe next', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['alipay'],
          wechat_login_enabled: false,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/login?next=/app/pricing']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.login.wechatDisabled)).toBeInTheDocument();
    });
    const wechatBtn = screen.getByRole('button', { name: zh.login.wechatCta });
    expect(wechatBtn).toBeDisabled();
  });

  it('AccountPage shows bind_error banner and disables unbinding the last identity', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: {
            id: 'acc_001',
            display_name: '泽录测试',
            primary_email: null,
          },
          identities: [
            { provider: 'wechat', display_label: '微信昵称' },
          ],
          subscription: {
            plan_code: 'cloud_yearly',
            plan_title: '泽录云同步订阅（年付）',
            status: 'grace',
            quota_bytes: 1073741824,
            used_bytes: 10485760,
            max_sync_devices: 10,
            expires_at: '2026-12-01T00:00:00Z',
            grace_until: '2026-12-08T00:00:00Z',
          },
          licenses: [
            {
              license_id: 'lic_1',
              key_hint: 'ZERU-****-ABCD',
              status: 'active',
              active_devices: 1,
              max_devices: 2,
            },
          ],
        });
      }
      if (url === '/api/v1/orders') {
        return jsonResponse({ orders: [] });
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['alipay', 'wechat'],
          wechat_login_enabled: true,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/account?bind_error=identity_already_bound']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('acc_001')).toBeInTheDocument();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(zh.errors.identity_already_bound);
    expect(screen.getByText(zh.account.subscription.statusLabels.grace)).toBeInTheDocument();
    expect(screen.getByText('ZERU-****-ABCD')).toBeInTheDocument();

    const unbindBtn = screen.getByRole('button', { name: zh.account.identities.unbind });
    expect(unbindBtn).toBeDisabled();
  });

  it('PricingPage opens checkout modal, prompts login for cloud subscription when unauthenticated, and handles QR checkout', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['wechat', 'alipay'],
        });
      }
      if (url === '/api/v1/orders') {
        return jsonResponse({
          order_id: 'ord_1',
          out_trade_no: 'ZR20261202001',
          provider: 'wechat',
          mode: 'qr',
          amount_minor: 9800,
          currency: 'CNY',
          qr_code: 'weixin://wxpay/bizpayurl?pr=test',
          expires_at: '2026-12-02T10:00:00Z',
          status_token: 'tok_1',
        });
      }
      if (url === '/api/v1/orders/ZR20261202001/status?token=tok_1') {
        return jsonResponse({
          order_id: 'ord_1',
          out_trade_no: 'ZR20261202001',
          provider: 'wechat',
          payment_status: 'paid',
          amount_minor: 9800,
          currency: 'CNY',
          created_at: '2026-12-02T09:50:00Z',
          paid_at: '2026-12-02T09:51:00Z',
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/pricing']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.pricing.privacyBanner.title)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/离线本地语义搜索/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/定时 AI 工作流（只建不改、结果入收件箱审阅）/)).toBeInTheDocument();
    expect(screen.getAllByText(/Agent 语义能力/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/24 小时冷静期全额退，超期按剩余整天折算退款/)).toBeInTheDocument();
    // 买断版与订阅版都要明说 AI 需自备第三方大模型 API
    expect(screen.getAllByText(zh.pricing.perpetualTier.aiApiHint).length).toBe(2);

    // Cloud subscription requires login when unauthenticated
    fireEvent.click(screen.getByRole('button', { name: zh.pricing.cloudTier.cta }));
    expect(screen.getByText(zh.pricing.checkout.loginRequiredTitle)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: zh.pricing.checkout.close }));

    // Perpetual license allows guest email purchase and renders QR code
    fireEvent.click(screen.getByRole('button', { name: zh.pricing.perpetualTier.cta }));
    fireEvent.change(screen.getByLabelText(zh.pricing.checkout.emailLabel), {
      target: { value: 'buyer@zhuriver.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.pricing.checkout.submitOrder }));

    await waitFor(() => {
      expect(screen.getByAltText('支付二维码')).toBeInTheDocument();
    });
    expect(screen.getByText('ZR20261202001')).toBeInTheDocument();

    // Wait for 2s poll to observe paid status
    await waitFor(
      () => {
        expect(screen.getByText(zh.pricing.checkout.paidTitle)).toBeInTheDocument();
      },
      { timeout: 3500 },
    );
  });

  it('DesktopAuthPage handles missing ticket and approves valid ticket when logged in', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/auth/desktop']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByText(zh.desktopAuth.missingTicketTitle)).toBeInTheDocument();
    unmount();

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: {
            id: 'acc_desktop',
            display_name: '桌面用户',
            primary_email: 'desk@zhuriver.com',
          },
          identities: [{ provider: 'email', display_label: 'desk@zhuriver.com' }],
          subscription: null,
          licenses: [],
        });
      }
      if (url === '/api/v1/auth/desktop/tickets/dlt_abc/approve' && init?.method === 'POST') {
        return jsonResponse({ success: true });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/auth/desktop?ticket=dlt_abc&device=WorkPC&platform=Windows']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('WorkPC')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: zh.desktopAuth.approveCta }));

    await waitFor(() => {
      expect(screen.getByText(zh.desktopAuth.successTitle)).toBeInTheDocument();
    });
  });

  it('AccountPage supports self-service prorated refund preview/submit and shows partially_refunded status', async () => {
    let refunded = false;
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: {
            id: 'acc_rf',
            display_name: '退款用户',
            primary_email: 'rf@zhuriver.com',
          },
          identities: [{ provider: 'email', display_label: 'rf@zhuriver.com' }],
          subscription: refunded
            ? {
                plan_code: 'cloud_monthly',
                status: 'frozen',
                quota_bytes: 1073741824,
                expires_at: '2026-12-03T00:00:00Z',
                grace_until: '2026-12-03T00:00:00Z',
              }
            : {
                plan_code: 'cloud_monthly',
                status: 'active',
                quota_bytes: 1073741824,
                expires_at: '2027-01-01T00:00:00Z',
                grace_until: '2027-01-08T00:00:00Z',
              },
          licenses: [],
        });
      }
      if (url === '/api/v1/orders') {
        return jsonResponse({
          orders: [
            {
              order_id: 'ord_rf_1',
              out_trade_no: 'ZRSUB001',
              provider: 'alipay',
              order_kind: 'cloud_subscription',
              plan_code: 'cloud_monthly',
              amount_minor: 1800,
              refunded_amount_minor: refunded ? 1683 : 0,
              currency: 'CNY',
              payment_status: refunded ? 'partially_refunded' : 'paid',
              can_self_refund: !refunded,
              created_at: '2026-12-01T00:00:00Z',
              paid_at: '2026-12-01T00:00:00Z',
            },
          ],
        });
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['alipay'],
          wechat_login_enabled: false,
        });
      }
      if (url === '/api/v1/orders/ZRSUB001/refund-preview') {
        return jsonResponse({
          out_trade_no: 'ZRSUB001',
          order_kind: 'cloud_subscription',
          plan_code: 'cloud_monthly',
          eligible: true,
          message: '已使用 2 / 31 天，按剩余 29 个整天折算退款',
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
          projected_subscription_status: 'frozen',
          projected_subscription_expires_at: '2026-12-03T00:00:00Z',
        });
      }
      if (url === '/api/v1/orders/ZRSUB001/refund' && init?.method === 'POST') {
        refunded = true;
        return jsonResponse({
          success: true,
          status: 'succeeded',
          payment_status: 'partially_refunded',
          refunded_amount_minor: 1683,
          refund: {
            id: 'ref_1',
            out_refund_no: 'ZRR001',
            refund_kind: 'prorated',
            amount_minor: 1683,
            currency: 'CNY',
            deduct_days: 29,
            status: 'succeeded',
            created_at: '2026-12-03T00:00:00Z',
          },
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('ZRSUB001')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: zh.account.orders.applyRefund }));

    await waitFor(() => {
      expect(screen.getByText(zh.account.refundModal.refundKindProrated)).toBeInTheDocument();
    });
    expect(screen.getByText('¥16.83')).toBeInTheDocument();
    expect(screen.getByText(`2 / 31 ${zh.account.refundModal.daysUnit}`)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(zh.account.refundModal.reasonLabel), {
      target: { value: '改用本地通道' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.account.refundModal.confirmCta }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(zh.account.orders.refundSuccessBanner);
    });
    await waitFor(() => {
      expect(
        screen.getByText(zh.account.orders.statusMap.partially_refunded),
      ).toBeInTheDocument();
    });
  });

  it('AccountPage RefundModal shows ineligible reason when backend rejects refund window', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_2', display_name: '买断用户', primary_email: 'p@zhuriver.com' },
          identities: [{ provider: 'email' }],
          subscription: null,
          licenses: [],
        });
      }
      if (url === '/api/v1/orders') {
        return jsonResponse({
          orders: [
            {
              order_id: 'ord_p_1',
              out_trade_no: 'ZRPEXP1',
              provider: 'wechat',
              order_kind: 'perpetual_license',
              plan_code: 'pro_perpetual',
              amount_minor: 9800,
              currency: 'CNY',
              payment_status: 'paid',
              can_self_refund: true,
              created_at: '2026-11-01T00:00:00Z',
              paid_at: '2026-11-01T00:00:00Z',
            },
          ],
        });
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['wechat'],
        });
      }
      if (url === '/api/v1/orders/ZRPEXP1/refund-preview') {
        return jsonResponse({
          out_trade_no: 'ZRPEXP1',
          order_kind: 'perpetual_license',
          eligible: false,
          reason_code: 'refund_window_expired',
          message: zh.errors.refund_window_expired,
          refund_kind: 'full',
          is_cooling_off: false,
          is_future_period: false,
          original_amount_minor: 9800,
          already_refunded_minor: 0,
          refund_amount_minor: 0,
          currency: 'CNY',
          total_days: 0,
          used_days: 0,
          refundable_days: 0,
          deduct_days: 0,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('ZRPEXP1')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: zh.account.orders.applyRefund }));

    await waitFor(() => {
      expect(screen.getByText(zh.account.refundModal.ineligibleTitle)).toBeInTheDocument();
    });
    expect(screen.getByText(zh.errors.refund_window_expired)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: zh.account.refundModal.confirmCta }),
    ).not.toBeInTheDocument();
  });

  it('PricingPage deep link ?plan=cloud_monthly opens checkout directly, keeps the plan through login, and consumes the param', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['alipay'],
          wechat_login_enabled: true,
          plans: [
            {
              plan_code: 'cloud_monthly',
              kind: 'cloud_subscription',
              title: '泽录云同步订阅（月付）',
              amount_minor: 1800,
              currency: 'CNY',
              period_days: 31,
              quota_bytes: 1073741824,
              max_sync_devices: 10,
            },
          ],
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/pricing?plan=cloud_monthly']}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>,
    );

    // 不用再点一次 CTA，直接就是「确认订单与支付」
    await waitFor(() => {
      expect(screen.getByText(zh.pricing.checkout.loginRequiredTitle)).toBeInTheDocument();
    });
    expect(screen.getByText('泽录云同步订阅（月付）')).toBeInTheDocument();

    // 未登录时去登录，登录完成后仍回到同一方案的订单弹窗
    const loginLink = screen.getByRole('link', { name: zh.pricing.checkout.goToLogin });
    expect(loginLink.getAttribute('href')).toContain(
      encodeURIComponent('/app/pricing?plan=cloud_monthly'),
    );

    // 深链参数只消费一次，地址栏回到干净的 /pricing
    expect(screen.getByTestId('location-probe').textContent).toBe('/pricing');
  });

  it('PricingPage deep link ?plan=pro_perpetual opens guest checkout with the email field', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'pro',
          currency: 'CNY',
          providers: ['alipay'],
          wechat_login_enabled: true,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/pricing?plan=pro_perpetual']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(zh.pricing.checkout.emailLabel)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: zh.pricing.checkout.submitOrder })).toBeEnabled();
    // 买断授权不强制登录：不得出现订阅专用的登录提示，而是明说无需登录
    expect(screen.queryByText(zh.pricing.checkout.loginRequiredTitle)).toBeNull();
    expect(screen.queryByRole('link', { name: zh.pricing.checkout.goToLogin })).toBeNull();
    expect(screen.getByText(zh.pricing.checkout.emailRequiredHint)).toBeInTheDocument();
    expect(zh.pricing.checkout.emailRequiredHint).toContain('无需登录');
  });
});
