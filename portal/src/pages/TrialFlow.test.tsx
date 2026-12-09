import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { AdminLicensesTab } from '../components/admin/AdminLicensesTab';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { zh } from '../i18n/zh';

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
}

function installFetchMock(handler: (call: FetchCall) => Promise<Response> | null) {
  const calls: FetchCall[] = [];
  globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const call: FetchCall = {
      url: String(url),
      method: (init?.method ?? 'GET').toUpperCase(),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return handler(call) ?? jsonResponse({}, 404);
  }) as unknown as typeof fetch;
  return calls;
}

const TRIAL_ELIGIBLE = {
  turnstile_site_key: null,
  pro: { eligible: true },
  subscription: { eligible: true, logged_in: false },
};

describe('Trial flow (/app/trial)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
    document
      .querySelectorAll('script[data-zeru-turnstile]')
      .forEach((node) => node.remove());
  });

  it('Pro tab shows ineligibility reason and points to the perpetual plan when the device ticket is used', async () => {
    installFetchMock((call) => {
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse({
          turnstile_site_key: null,
          pro: { eligible: false, reason: 'trial_device_used' },
          subscription: { eligible: false, logged_in: false, reason: 'trial_account_used' },
        });
      }
      if (call.url === '/api/v1/account/me') return jsonResponse({ error: 'unauthorized' }, 401);
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/trial?type=pro&device_ticket=dtk_used']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.trial.pro.ineligibleTitle)).toBeInTheDocument();
    });

    expect(screen.getByText(zh.errors.trial_device_used)).toBeInTheDocument();
    const pricingLink = screen.getByRole('link', { name: zh.trial.pro.goPricing });
    expect(pricingLink).toHaveAttribute('href', '/pricing?plan=pro_perpetual');
    // 没有 site key 时绝不注入 Turnstile 外链脚本
    expect(document.querySelector('script[data-zeru-turnstile]')).toBeNull();
  });

  it('Pro tab sends the OTP to the email and claims a ZERU activation key with the device ticket', async () => {
    const calls = installFetchMock((call) => {
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse(TRIAL_ELIGIBLE);
      }
      if (call.url === '/api/v1/account/me') return jsonResponse({ error: 'unauthorized' }, 401);
      if (call.url === '/api/v1/trials/pro/request-otp') {
        return jsonResponse({ success: true, expires_in_secs: 600 });
      }
      if (call.url === '/api/v1/trials/pro/claim') {
        return jsonResponse({
          success: true,
          license_key: 'ZERU-TRIAL-90D-KEY',
          key_hint: 'ZERU-****-90D',
          expires_at: '2027-03-09T00:00:00Z',
          emailed: true,
        });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/trial?type=pro&device_ticket=dtk_live']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(zh.trial.pro.emailLabel)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(zh.trial.pro.emailLabel), {
      target: { value: 'trial@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.trial.pro.sendOtp }));

    await waitFor(() => {
      expect(screen.getByText(zh.trial.pro.otpSentNotice)).toBeInTheDocument();
    });

    const otpCall = calls.find((call) => call.url === '/api/v1/trials/pro/request-otp');
    expect(otpCall?.method).toBe('POST');
    expect(otpCall?.body).toMatchObject({ email: 'trial@example.com' });
    expect(otpCall?.body).not.toHaveProperty('turnstile_token');

    fireEvent.change(screen.getByLabelText(zh.trial.pro.otpLabel), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.trial.pro.claimCta }));

    await waitFor(() => {
      expect(screen.getByText('ZERU-TRIAL-90D-KEY')).toBeInTheDocument();
    });

    const claimCall = calls.find((call) => call.url === '/api/v1/trials/pro/claim');
    expect(claimCall?.method).toBe('POST');
    expect(claimCall?.body).toMatchObject({
      email: 'trial@example.com',
      otp: '123456',
      device_ticket: 'dtk_live',
    });
    expect(screen.getByText(zh.trial.pro.activateGuide)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: zh.trial.pro.toAccount })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('Subscription tab asks an unauthenticated visitor to sign in while preserving type and device_ticket', async () => {
    installFetchMock((call) => {
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse({
          turnstile_site_key: null,
          pro: { eligible: true },
          subscription: { eligible: false, logged_in: false, reason: 'trial_account_used' },
        });
      }
      if (call.url === '/api/v1/account/me') return jsonResponse({ error: 'unauthorized' }, 401);
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/trial?type=subscription&device_ticket=dtk_sub']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.trial.subscription.loginRequiredTitle)).toBeInTheDocument();
    });

    const loginLink = screen.getByRole('link', { name: zh.trial.subscription.loginCta });
    const href = loginLink.getAttribute('href') ?? '';
    expect(href.startsWith('/login?next=')).toBe(true);
    expect(href).toContain(
      encodeURIComponent('/app/trial?type=subscription&device_ticket=dtk_sub'),
    );
  });

  it('Subscription tab claims the 30-day trial for a signed-in account and shows the end date', async () => {
    const calls = installFetchMock((call) => {
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse({
          turnstile_site_key: null,
          pro: { eligible: true },
          subscription: { eligible: true, logged_in: true },
        });
      }
      if (call.url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_trial', display_name: 'Trial User', primary_email: 'u@example.com' },
          identities: [],
          subscription: null,
          licenses: [],
        });
      }
      if (call.url === '/api/v1/trials/subscription/claim') {
        return jsonResponse({
          success: true,
          subscription: {
            plan_code: 'cloud_trial',
            status: 'active',
            is_trial: true,
            quota_bytes: 5368709120,
            expires_at: '2027-01-08T00:00:00Z',
            grace_until: '2027-01-08T00:00:00Z',
          },
        });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/trial?type=subscription&device_ticket=dtk_sub2']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: zh.trial.subscription.claimCta }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText(zh.trial.subscription.excluded[0])).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: zh.trial.subscription.claimCta }));

    await waitFor(() => {
      expect(screen.getByText(zh.trial.subscription.successTitle)).toBeInTheDocument();
    });

    const claimCall = calls.find((call) => call.url === '/api/v1/trials/subscription/claim');
    expect(claimCall?.body).toMatchObject({ device_ticket: 'dtk_sub2' });
  });
});

describe('TurnstileWidget', () => {
  afterEach(() => {
    document
      .querySelectorAll('script[data-zeru-turnstile]')
      .forEach((node) => node.remove());
  });

  it('renders nothing and never requests the Cloudflare script when the site key is empty', () => {
    const { container } = render(
      <TurnstileWidget siteKey={null} onVerify={() => {}} onExpire={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(document.querySelector('script[data-zeru-turnstile]')).toBeNull();
    expect(document.head.innerHTML).not.toContain('challenges.cloudflare.com');
  });

  it('injects the explicit-render script exactly once when a site key is provided', async () => {
    const { container } = render(
      <TurnstileWidget siteKey="0x4AAAA-test" onVerify={() => {}} onExpire={() => {}} />,
    );

    expect(container.querySelector('.turnstile-holder')).not.toBeNull();
    const scripts = document.querySelectorAll('script[data-zeru-turnstile]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute('src')).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    );
  });
});

describe('DesktopAuthPage trial intent', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('switches the primary action to the 30-day cloud trial and posts claim_subscription_trial', async () => {
    const calls = installFetchMock((call) => {
      if (call.url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_001', display_name: '泽录测试', primary_email: 'u@example.com' },
          identities: [],
          subscription: null,
          licenses: [],
        });
      }
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse({
          turnstile_site_key: null,
          pro: { eligible: true },
          subscription: { eligible: true, logged_in: true },
        });
      }
      if (call.url === '/api/v1/auth/desktop/tickets/dlt_abc/approve') {
        return jsonResponse({ success: true });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/auth/desktop?ticket=dlt_abc&intent=subscription_trial']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.desktopAuth.trialIntentTitle)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: zh.desktopAuth.trialIntentApproveCta }),
    );

    await waitFor(() => {
      expect(screen.getByText(zh.desktopAuth.trialSuccessTitle)).toBeInTheDocument();
    });

    const approveCall = calls.find(
      (call) => call.url === '/api/v1/auth/desktop/tickets/dlt_abc/approve',
    );
    expect(approveCall?.method).toBe('POST');
    expect(approveCall?.body).toMatchObject({ claim_subscription_trial: true });
  });

  it('keeps the plain approval path when the account is not trial-eligible', async () => {
    installFetchMock((call) => {
      if (call.url === '/api/v1/account/me') {
        return jsonResponse({
          account: { id: 'acc_002', display_name: '泽录测试', primary_email: null },
          identities: [],
          subscription: null,
          licenses: [],
        });
      }
      if (call.url.startsWith('/api/v1/trials/eligibility')) {
        return jsonResponse({
          turnstile_site_key: null,
          pro: { eligible: false },
          subscription: { eligible: false, logged_in: true, reason: 'trial_account_used' },
        });
      }
      if (call.url === '/api/v1/auth/desktop/tickets/dlt_xyz/approve') {
        return jsonResponse({ success: true });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={['/auth/desktop?ticket=dlt_xyz&intent=subscription_trial']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(zh.errors.trial_account_used)).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: zh.desktopAuth.approveCta }),
    ).toBeInTheDocument();
  });
});

describe('AdminLicensesTab trial rendering', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it('renders trial badges with expiry, source IP and device hash, and filters by license_type', async () => {
    const calls = installFetchMock((call) => {
      if (call.url.startsWith('/api/v1/admin/licenses')) {
        return jsonResponse({
          licenses: [
            {
              id: 'lic_trial_1',
              key_hint: 'ZERU-****-TRIA',
              email: 'trial@example.com',
              product_id: 'zeru',
              edition: 'pro',
              license_type: 'trial',
              status: 'active',
              active_devices: 1,
              max_devices: 1,
              licensed_major_version: 1,
              features: ['ai.assistant'],
              purchased_at: '2026-12-09T02:00:00Z',
              created_at: '2026-12-09T02:00:00Z',
              updated_at: '2026-12-09T02:00:00Z',
              expires_at: '2027-03-09T02:00:00Z',
              source_ip: '203.0.113.7',
              os_id_hmac_prefix: 'a1b2c3d4e5f6',
            },
          ],
        });
      }
      return null;
    });

    render(
      <MemoryRouter>
        <AdminLicensesTab />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('lic_trial_1')).toBeInTheDocument();
    });

    expect(screen.getAllByText(zh.admin.licenses.trialBadge).length).toBeGreaterThan(0);
    expect(screen.getByText('203.0.113.7', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('a1b2c3d4e5f6', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/2027/, { exact: false })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(zh.admin.licenses.typeFilterLabel), {
      target: { value: 'trial' },
    });
    fireEvent.click(screen.getByRole('button', { name: zh.admin.accounts.searchBtn }));

    await waitFor(() => {
      const filtered = calls.filter((call) => call.url.startsWith('/api/v1/admin/licenses'));
      expect(filtered[filtered.length - 1]?.url).toContain('license_type=trial');
    });
  });
});
