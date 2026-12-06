import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { PORTAL_LOCALE_STORAGE_KEY } from '../i18n';
import { en } from '../i18n/en';
import { zh } from '../i18n/zh';
import { setSiteConfigForTest } from '../siteConfig';

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

describe('Global edition & bilingual i18n', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = 'zh-CN';
    setSiteConfigForTest({
      edition: 'global',
      defaultLocale: 'en',
      siteDomain: 'https://zeru.cc',
      supportEmail: 'support@zeru.cc',
      cnDomain: 'https://zeru.zhuriver.com',
      globalDomain: 'https://zeru.cc',
      currency: 'USD',
      smsEnabled: false,
      wechatEnabled: false,
      minCredits: 100,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setSiteConfigForTest(null);
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('LoginPage hides WeChat login, defaults to English on Global, and supports toggling to Chinese', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'global',
          currency: 'USD',
          providers: ['creem'],
          wechat_login_enabled: false,
          enabled_notify_channels: ['email'],
          min_credit_purchase: 100,
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(en.login.title)).toBeInTheDocument();
    });
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByText(en.siteEdition.globalBadge)).toBeInTheDocument();
    expect(screen.getByText(en.siteEdition.crossRegionToCn)).toBeInTheDocument();
    expect(screen.queryByText(en.login.wechatCta)).not.toBeInTheDocument();
    expect(screen.queryByText(/粤ICP备/)).not.toBeInTheDocument();
    expect(screen.getByText('support@zeru.cc')).toBeInTheDocument();

    // Toggle header language to Chinese
    fireEvent.click(screen.getByRole('button', { name: en.common.langSwitchAria }));
    await waitFor(() => {
      expect(screen.getByText(zh.login.title)).toBeInTheDocument();
    });
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(window.localStorage.getItem(PORTAL_LOCALE_STORAGE_KEY)).toBe('zh-CN');
  });

  it('PricingPage renders USD plans, hides SMS credit cost, and enforces minCredits=100', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'global',
          currency: 'USD',
          providers: ['creem'],
          wechat_login_enabled: false,
          enabled_notify_channels: ['email'],
          min_credit_purchase: 100,
          plans: [
            {
              plan_code: 'pro_perpetual',
              kind: 'perpetual_license',
              title: 'Zeru Pro Perpetual',
              amount_minor: 3999,
              currency: 'USD',
              period_days: null,
            },
            {
              plan_code: 'cloud_monthly',
              kind: 'cloud_subscription',
              title: 'Zeru Cloud Subscription (Monthly)',
              amount_minor: 399,
              currency: 'USD',
              period_days: 31,
              quota_bytes: 5368709120,
              max_sync_devices: 10,
            },
            {
              plan_code: 'cloud_yearly',
              kind: 'cloud_subscription',
              title: 'Zeru Cloud Subscription (Yearly)',
              amount_minor: 2999,
              currency: 'USD',
              period_days: 366,
              quota_bytes: 5368709120,
              max_sync_devices: 10,
            },
          ],
        });
      }
      if (url === '/api/v1/credits/pricing') {
        return jsonResponse({
          success: true,
          units_per_credit: 10,
          channels: { email: { units: 5, credits: 0.5 }, sms: { units: 15, credits: 1.5 } },
          bonus_units_per_cycle: 200,
          price_minor: 5,
          price_minor_subscriber: 5,
          presets: [100, 200, 500, 1000],
          min_credits: 100,
          max_credits: 10000,
          purchased_ttl_days: 365,
          low_balance_units: 30,
          subscriber_discount: false,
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
      expect(screen.getByText('$39.99')).toBeInTheDocument();
      expect(screen.getByText(en.pricing.credits.channelCostEmailOnly)).toBeInTheDocument();
    });
    expect(screen.getByText('$29.99')).toBeInTheDocument();
    expect(screen.queryByText(/SMS/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/10% off/i)).not.toBeInTheDocument();

    // Entering below 100 triggers minCredits validation error
    const customInput = screen.getByLabelText(en.pricing.credits.customLabel);
    fireEvent.change(customInput, { target: { value: '50' } });
    expect(
      screen.getByText(en.pricing.credits.customRangeErrorDynamic(100, 10000)),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.pricing.credits.buyCta })).toBeDisabled();
  });

  it('AccountPage hides SMS target binding card and WeChat identity on Global', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: {
            id: 'acc_global_1',
            display_name: 'GlobalUser',
            primary_email: 'user@zeru.cc',
          },
          identities: [{ provider: 'email', display_label: 'user@zeru.cc' }],
          subscription: null,
          licenses: [],
        });
      }
      if (url === '/api/v1/orders') {
        return jsonResponse({ orders: [] });
      }
      if (url === '/api/v1/checkout/config') {
        return jsonResponse({
          product_id: 'zeru',
          product_title: 'Zeru Pro',
          edition: 'global',
          currency: 'USD',
          providers: ['creem'],
          wechat_login_enabled: false,
          enabled_notify_channels: ['email'],
        });
      }
      if (url === '/api/v1/credits/balance') {
        return jsonResponse({
          success: true,
          balance_units: 200,
          balance_credits: 20,
          bonus_units: 200,
          purchased_units: 0,
          low_balance: false,
          lots: [],
        });
      }
      if (url.startsWith('/api/v1/credits/ledger')) {
        return jsonResponse({ success: true, entries: [] });
      }
      if (url === '/api/v1/notify/targets') {
        return jsonResponse({
          success: true,
          primary_email: 'user@zeru.cc',
          targets: [],
          prefs: { allow_title: false },
          official_available: true,
          enabled_notify_channels: ['email'],
        });
      }
      if (url.startsWith('/api/v1/notify/deliveries')) {
        return jsonResponse({ success: true, deliveries: [] });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('acc_global_1')).toBeInTheDocument();
    });
    expect(screen.getByText(en.account.notify.emailTitle)).toBeInTheDocument();
    expect(screen.queryByText(en.account.notify.smsTitle)).not.toBeInTheDocument();
    expect(screen.queryByText(en.account.identities.wechat)).not.toBeInTheDocument();
  });

  it('DesktopAuthPage displays Zeru Global edition badge prominently', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/account/me') {
        return jsonResponse({
          account: {
            id: 'acc_g_desk',
            display_name: 'DeskUser',
            primary_email: 'desk@zeru.cc',
          },
          identities: [{ provider: 'email', display_label: 'desk@zeru.cc' }],
          subscription: null,
          licenses: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={['/auth/desktop?ticket=dlt_g1&device=MacBook&platform=macOS']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('MacBook')).toBeInTheDocument();
    });
    expect(screen.getAllByText(en.siteEdition.globalBadge).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: en.desktopAuth.approveCta })).toBeInTheDocument();
  });
});
