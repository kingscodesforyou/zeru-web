import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { zh } from '../i18n/zh';

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

describe('AdminPage', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('requires WeChat login when an allowlisted admin logged in via email OTP', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_admin', display_name: 'AdminUser' },
          identities: [{ provider: 'email', display_label: 'admin@example.com' }],
          subscription: null,
          licenses: [],
          auth_method: 'email',
          is_admin_account: true,
          is_admin: false,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.admin.wechatRequiredTitle)).toBeInTheDocument();
    });
    const reloginLink = screen.getByRole('link', { name: zh.admin.wechatReloginCta });
    expect(reloginLink.getAttribute('href')).toContain('/api/v1/auth/wechat/start');
  });

  it('shows forbidden state for non-admin accounts', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_user', display_name: 'NormalUser' },
          identities: [{ provider: 'wechat', display_label: '微信用户' }],
          subscription: null,
          licenses: [],
          auth_method: 'wechat',
          is_admin_account: false,
          is_admin: false,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.admin.forbiddenTitle)).toBeInTheDocument();
    });
  });

  it('renders admin workbench for WeChat-authenticated admin and supports license/subscription/refund/system flows', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_admin', display_name: 'SuperAdmin' },
          identities: [{ provider: 'wechat', display_label: '管理员微信' }],
          subscription: null,
          licenses: [],
          auth_method: 'wechat',
          is_admin_account: true,
          is_admin: true,
        });
      }
      if (url === '/api/v1/admin/overview') {
        return jsonResponse({
          stats: {
            total_accounts: 12,
            active_subscriptions: 5,
            grace_subscriptions: 1,
            frozen_subscriptions: 2,
            active_licenses: 8,
            revoked_licenses: 1,
            refunded_licenses: 1,
            paid_orders: 10,
            gross_paid_minor: 98000,
            total_refunded_minor: 4900,
            net_revenue_minor: 93100,
            pending_refunds: 0,
            recent_audits: [
              {
                id: 'aud_1',
                license_id: 'lic_1',
                action: 'license_created',
                detail: 'manual',
                created_at: '2026-12-01T00:00:00Z',
              },
            ],
          },
        });
      }
      if (url === '/api/v1/admin/accounts/acc_target/credits' && method === 'GET') {
        return jsonResponse({
          success: true,
          account_id: 'acc_target',
          balance_units: 200,
          balance_credits: 20,
          bonus_units: 200,
          purchased_units: 0,
          lots: [],
          entries: [
            {
              id: 'cled_a1',
              account_id: 'acc_target',
              entry_kind: 'grant_bonus',
              delta_units: 200,
              balance_after_units: 200,
              reason: '订阅月赠积分',
              created_at: '2026-12-01T00:00:00Z',
            },
          ],
        });
      }
      if (url === '/api/v1/admin/accounts/acc_target/credits/adjust' && method === 'POST') {
        return jsonResponse({
          success: true,
          account_id: 'acc_target',
          balance_units: 350,
          lot: null,
        });
      }
      if (url.startsWith('/api/v1/admin/accounts')) {
        return jsonResponse({
          accounts: [
            {
              account: { id: 'acc_target', display_name: 'Alice', primary_email: 'a@test.com' },
              identities: [{ provider: 'wechat', display_label: 'wx_alice' }],
              subscription: null,
              license_count: 1,
              order_count: 1,
            },
          ],
        });
      }
      if (url === '/api/v1/admin/subscriptions/grant' && method === 'POST') {
        return jsonResponse({
          subscription: {
            plan_code: 'cloud_yearly',
            status: 'active',
            quota_bytes: 1073741824,
            expires_at: '2027-01-01T00:00:00Z',
            grace_until: '2027-01-08T00:00:00Z',
          },
        });
      }
      if (url === '/api/v1/admin/licenses' && method === 'POST') {
        return jsonResponse({
          license_key: 'ZERU-ONCE-TEST-KEY1',
          license: {
            id: 'lic_new',
            key_hint: 'ZERU-ONCE...KEY1',
            email: 'vip@test.com',
            product_id: 'zeru',
            edition: 'pro',
            license_type: 'perpetual',
            status: 'active',
            active_devices: 0,
            max_devices: 3,
            licensed_major_version: 1,
            features: ['pro'],
            purchased_at: '2026-12-01T00:00:00Z',
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          },
        });
      }
      if (url.startsWith('/api/v1/admin/licenses')) {
        return jsonResponse({ licenses: [] });
      }
      if (url.startsWith('/api/v1/admin/orders/') && url.includes('/refund-preview')) {
        return jsonResponse({
          out_trade_no: 'ORD_100',
          order_kind: 'perpetual_license',
          eligible: true,
          message: 'eligible',
          refund_kind: 'full',
          is_cooling_off: false,
          is_future_period: false,
          original_amount_minor: 4900,
          already_refunded_minor: 0,
          refund_amount_minor: 4900,
          currency: 'CNY',
          total_days: 0,
          used_days: 0,
          refundable_days: 0,
          deduct_days: 0,
          provider_supports_refund: true,
        });
      }
      if (url === '/api/v1/admin/orders/ORD_100/refund' && method === 'POST') {
        return jsonResponse({
          status: 'succeeded',
          payment_status: 'refunded',
          refunded_amount_minor: 4900,
          refund: {
            id: 'ref_1',
            out_refund_no: 'RF_100',
            refund_kind: 'full',
            amount_minor: 4900,
            currency: 'CNY',
            deduct_days: 0,
            status: 'succeeded',
            created_at: '2026-12-01T00:00:00Z',
          },
        });
      }
      if (url.startsWith('/api/v1/admin/orders')) {
        return jsonResponse({
          orders: [
            {
              order_id: 'ord_1',
              out_trade_no: 'ORD_100',
              provider: 'alipay',
              email: 'buyer@test.com',
              order_kind: 'perpetual_license',
              plan_code: 'pro_perpetual',
              amount_minor: 4900,
              refunded_amount_minor: 0,
              currency: 'CNY',
              payment_status: 'paid',
              created_at: '2026-11-01T00:00:00Z',
              paid_at: '2026-11-01T00:00:00Z',
            },
            {
              order_id: 'ord_2',
              out_trade_no: 'ORD_CRED',
              provider: 'wechat',
              email: 'alice@test.com',
              account_id: 'acc_1',
              order_kind: 'credit_pack',
              plan_code: 'credit_pack',
              credit_units: 500,
              amount_minor: 500,
              refunded_amount_minor: 0,
              currency: 'CNY',
              payment_status: 'paid',
              created_at: '2026-12-01T00:00:00Z',
              paid_at: '2026-12-01T00:00:00Z',
            },
          ],
        });
      }
      if (url.startsWith('/api/v1/admin/refunds')) {
        return jsonResponse({ refunds: [] });
      }
      if (url === '/api/v1/admin/system') {
        return jsonResponse({
          system: {
            active_key_id: 'key-2026',
            public_keys: [{ key_id: 'key-2026', public_key: 'ed25519:pub' }],
            checkout_providers: ['alipay', 'wechat'],
            wechat_login_enabled: true,
            grace_days: 7,
            data_retention_days: 90,
            default_max_devices: 3,
            plans: [],
            admin_allowlist_counts: { wechat_unionids: 1, account_ids: 0, emails: 0 },
          },
        });
      }
      if (url === '/api/v1/admin/system/test-email' && method === 'POST') {
        return jsonResponse({ success: true });
      }
      return jsonResponse({}, 404);
    });
    globalThis.fetch = fetchMock;

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    // Overview KPIs
    await waitFor(() => {
      expect(screen.getByText('¥931')).toBeInTheDocument();
    });
    expect(screen.getByText('license_created')).toBeInTheDocument();

    // Accounts tab + credits modal + subscription grant
    fireEvent.click(screen.getByRole('tab', { name: zh.admin.tabs.accounts }));
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: zh.admin.accounts.creditsBtn }));
    await waitFor(() => {
      expect(screen.getByText('订阅月赠积分')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(zh.admin.accounts.adjustCreditsLabel), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText(zh.admin.accounts.adjustReasonLabel), {
      target: { value: '活动补偿' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.admin.accounts.adjustSubmit }));
    await waitFor(() => {
      expect(screen.getByText(zh.admin.accounts.adjustSuccess)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: zh.account.refundModal.close }));

    fireEvent.click(screen.getByRole('button', { name: zh.admin.accounts.quickGrant }));
    fireEvent.click(screen.getByRole('button', { name: zh.admin.accounts.grantBtn }));
    await waitFor(() => {
      expect(screen.getByText(zh.admin.accounts.grantSuccess)).toBeInTheDocument();
    });

    // Licenses tab + create key once
    fireEvent.click(screen.getByRole('tab', { name: zh.admin.tabs.licenses }));
    fireEvent.change(screen.getByPlaceholderText(zh.admin.licenses.emailPlaceholder), {
      target: { value: 'vip@test.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.admin.licenses.createBtn }));
    await waitFor(() => {
      expect(screen.getByText('ZERU-ONCE-TEST-KEY1')).toBeInTheDocument();
    });

    // Orders tab + credit_pack label + force refund preview/submit
    fireEvent.click(screen.getByRole('tab', { name: zh.admin.tabs.orders }));
    await waitFor(() => {
      expect(screen.getByText('ORD_100')).toBeInTheDocument();
    });
    expect(screen.getByText('ORD_CRED')).toBeInTheDocument();
    expect(screen.getByText('50 积分')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: zh.admin.orders.refundBtn })[0]);
    await waitFor(() => {
      expect(screen.getByText(zh.admin.orders.modalTitle)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText(zh.admin.orders.forceLabel));
    fireEvent.click(screen.getByRole('button', { name: zh.admin.orders.confirmRefund }));
    await waitFor(() => {
      expect(screen.getByText(zh.admin.orders.refundSuccess)).toBeInTheDocument();
    });

    // System tab + test email
    fireEvent.click(screen.getByRole('tab', { name: zh.admin.tabs.system }));
    await waitFor(() => {
      expect(screen.getByText('ed25519:pub')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText(zh.admin.system.testEmailPlaceholder), {
      target: { value: 'ops@test.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.admin.system.sendTestBtn }));
    await waitFor(() => {
      expect(screen.getByText(zh.admin.system.testEmailSent)).toBeInTheDocument();
    });
  });
});
