import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  claimProTrial,
  claimSubscriptionTrial,
  getAccountMe,
  getTrialEligibility,
  mapErrorCodeToMessage,
  requestProTrialOtp,
  type AccountMeResponse,
  type ProTrialClaimResponse,
  type SubscriptionInfo,
  type TrialEligibilityResponse,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useI18n } from '../i18n';
import { commandPath } from '../utils/commandLink';
import { formatDateTime } from '../utils/format';

type TrialType = 'pro' | 'subscription';

export function TrialPage() {
  const [searchParams] = useSearchParams();
  const { locale, t } = useI18n();

  const typeParam = searchParams.get('type');
  const initialTab: TrialType = typeParam === 'subscription' ? 'subscription' : 'pro';
  const deviceTicket = searchParams.get('device_ticket')?.trim() ?? '';

  const [tab, setTab] = useState<TrialType>(initialTab);

  useEffect(() => {
    setTab(typeParam === 'subscription' ? 'subscription' : 'pro');
  }, [typeParam]);

  const [loading, setLoading] = useState(true);
  const [eligibility, setEligibility] = useState<TrialEligibilityResponse | null>(null);
  const [eligibilityError, setEligibilityError] = useState(false);
  const [me, setMe] = useState<AccountMeResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pro 90 天试用
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [claimingPro, setClaimingPro] = useState(false);
  const [proResult, setProResult] = useState<ProTrialClaimResponse | null>(null);
  const [copied, setCopied] = useState(false);

  // 云同步订阅 30 天试用
  const [claimingSub, setClaimingSub] = useState(false);
  const [subResult, setSubResult] = useState<SubscriptionInfo | null>(null);

  // Turnstile（仅在服务端下发 site key 时启用）
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNonce, setTurnstileNonce] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setEligibilityError(false);
    const [eligRes, meRes] = await Promise.allSettled([
      getTrialEligibility(deviceTicket || undefined),
      getAccountMe(),
    ]);

    if (eligRes.status === 'fulfilled') {
      setEligibility(eligRes.value);
    } else {
      const err = eligRes.reason;
      setEligibility(null);
      setEligibilityError(true);
      setErrorMsg(
        err instanceof ApiError ? err.message : t.errors.network_error || t.errors.unknown,
      );
    }

    // 401 视为未登录，不跳转（浏览器直访场景仍需展示邮箱领码入口）
    if (meRes.status === 'fulfilled' && meRes.value.account?.id) {
      setMe(meRes.value);
      setEmail((prev) => prev || meRes.value.account.primary_email || '');
    } else {
      setMe(null);
    }

    setLoading(false);
  }, [deviceTicket, t.errors.network_error, t.errors.unknown]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function resetTurnstile() {
    setTurnstileToken('');
    setTurnstileNonce((prev) => prev + 1);
  }

  const loggedIn = Boolean(me?.account?.id);
  const siteKey = eligibility?.turnstile_site_key ?? null;
  const boundEmail = eligibility?.pro.bound_email ?? me?.account.primary_email ?? '';
  const canSkipOtp = loggedIn && Boolean(boundEmail);
  const activeDeviceTicket = tab === initialTab ? deviceTicket : '';
  const proEligible = eligibility ? eligibility.pro.eligible : false;
  const subEligible = eligibility ? eligibility.subscription.eligible : false;
  const currentSub = me?.subscription ?? null;
  const subAlreadyTrial = Boolean(
    currentSub &&
      (currentSub.plan_code === 'cloud_trial' || currentSub.is_trial) &&
      currentSub.status === 'active',
  );

  const subTicketForLogin = initialTab === 'subscription' ? deviceTicket : '';
  const nextTrialPath = `/app/trial?type=subscription${
    subTicketForLogin ? `&device_ticket=${encodeURIComponent(subTicketForLogin)}` : ''
  }`;
  const loginHref = commandPath(
    `@command:login?next=${encodeURIComponent(nextTrialPath)}`,
  );
  const pricingProHref = commandPath('@command:pricing?plan=pro_perpetual');
  const pricingCloudHref = commandPath('@command:pricing?plan=cloud_yearly');

  async function handleSendOtp() {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg(t.errors.invalid_email);
      return;
    }
    if (siteKey && !turnstileToken) {
      setErrorMsg(t.errors.trial_turnstile_required);
      return;
    }
    setErrorMsg(null);
    setSendingOtp(true);
    try {
      await requestProTrialOtp(trimmed, siteKey ? turnstileToken : undefined);
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSendingOtp(false);
      resetTurnstile();
    }
  }

  async function handleClaimPro() {
    const trimmed = email.trim();
    if (!canSkipOtp) {
      if (!trimmed || !trimmed.includes('@')) {
        setErrorMsg(t.errors.invalid_email);
        return;
      }
      if (!/^\d{6}$/.test(otp.trim())) {
        setErrorMsg(t.errors.otp_invalid_or_expired);
        return;
      }
    }
    if (siteKey && !turnstileToken) {
      setErrorMsg(t.errors.trial_turnstile_required);
      return;
    }

    setErrorMsg(null);
    setClaimingPro(true);
    try {
      const res = await claimProTrial({
        email: canSkipOtp ? boundEmail : trimmed,
        ...(canSkipOtp ? {} : { otp: otp.trim() }),
        ...(activeDeviceTicket ? { device_ticket: activeDeviceTicket } : {}),
        ...(siteKey ? { turnstile_token: turnstileToken } : {}),
      });
      setProResult(res);
      setCopied(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setClaimingPro(false);
      resetTurnstile();
    }
  }

  async function handleClaimSubscription() {
    if (!loggedIn) return;
    if (siteKey && !turnstileToken) {
      setErrorMsg(t.errors.trial_turnstile_required);
      return;
    }
    setErrorMsg(null);
    setClaimingSub(true);
    try {
      const res = await claimSubscriptionTrial({
        ...(activeDeviceTicket ? { device_ticket: activeDeviceTicket } : {}),
        ...(siteKey ? { turnstile_token: turnstileToken } : {}),
      });
      setSubResult(res.subscription);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setClaimingSub(false);
      resetTurnstile();
    }
  }

  async function handleCopyKey() {
    if (!proResult?.license_key) return;
    try {
      await navigator.clipboard?.writeText(proResult.license_key);
      setCopied(true);
    } catch {
      setCopied(false);
      setErrorMsg(t.trial.copyFailed);
    }
  }

  function renderTurnstile() {
    if (!siteKey) return null;
    return (
      <div className="form-stack" style={{ gap: 6 }}>
        <TurnstileWidget
          siteKey={siteKey}
          onVerify={(token) => setTurnstileToken(token)}
          onExpire={() => setTurnstileToken('')}
          resetNonce={turnstileNonce}
        />
        <span className="field-hint">{t.trial.turnstileHint}</span>
      </div>
    );
  }

  function renderProTab() {
    if (proResult) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <div className="alert alert-success" style={{ marginBottom: 0 }}>
              <strong>{t.trial.pro.successTitle}</strong>
            </div>

            <div className="trial-key-box">
              <span className="field-hint">{t.trial.pro.keyLabel}</span>
              <code className="trial-key-value">{proResult.license_key}</code>
              <button type="button" className="btn btn-primary" onClick={handleCopyKey}>
                {copied ? t.trial.pro.copiedKey : t.trial.pro.copyKey}
              </button>
            </div>

            <div className="kv-list">
              <div className="kv-item">
                <span className="kv-label">{t.trial.pro.expiresAt}</span>
                <span className="kv-value">{formatDateTime(proResult.expires_at, locale)}</span>
              </div>
            </div>

            {proResult.emailed && (
              <p className="field-hint">{t.trial.pro.emailedNotice}</p>
            )}

            <p className="field-hint">{t.trial.pro.activateGuide}</p>
            {activeDeviceTicket && <p className="field-hint">{t.trial.pro.deviceTicketNote}</p>}

            <div className="row-actions">
              <Link to="/account" className="btn btn-ghost">
                {t.trial.pro.toAccount}
              </Link>
              <Link to={pricingProHref} className="btn btn-ghost">
                {t.trial.pro.toPricing}
              </Link>
            </div>
          </div>
        </div>
      );
    }

    if (eligibilityError) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <p className="card-desc">{t.trial.eligibilityError}</p>
            <button type="button" className="btn btn-primary" onClick={() => void loadData()}>
              {t.trial.eligibilityRetry}
            </button>
          </div>
        </div>
      );
    }

    if (!proEligible) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <h2 className="card-title">{t.trial.pro.ineligibleTitle}</h2>
            <p className="card-desc">
              {eligibility?.pro.reason
                ? mapErrorCodeToMessage(
                    eligibility.pro.reason,
                    t.trial.pro.ineligibleDesc,
                    locale,
                  )
                : t.trial.pro.ineligibleDesc}
            </p>
            <Link to={pricingProHref} className="btn btn-primary">
              {t.trial.pro.goPricing}
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="card">
        <div className="stack-gap-sm">
          <div>
            <h2 className="card-title">{t.trial.pro.title}</h2>
            <p className="card-desc">{t.trial.pro.desc}</p>
          </div>

          <ul className="trial-benefits">
            {t.trial.pro.benefits.map((item) => (
              <li key={item}>
                <span className="dot-check">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {deviceTicket && <p className="field-hint">{t.trial.pro.deviceTicketNote}</p>}

          {canSkipOtp ? (
            <div className="stack-gap-sm">
              <div className="alert alert-info" style={{ marginBottom: 0 }}>
                <span>{t.trial.pro.loggedInHint(boundEmail)}</span>
              </div>
              {renderTurnstile()}
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={claimingPro}
                onClick={handleClaimPro}
              >
                {claimingPro ? t.trial.pro.claiming : t.trial.pro.claimCta}
              </button>
            </div>
          ) : (
            <div className="form-stack">
              {loggedIn && !boundEmail && (
                <p className="field-hint">{t.trial.pro.boundEmailMissing}</p>
              )}

              <div className="field">
                <label htmlFor="trial-pro-email">{t.trial.pro.emailLabel}</label>
                <div className="input-row">
                  <input
                    id="trial-pro-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    placeholder={t.trial.pro.emailPlaceholder}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={sendingOtp || cooldown > 0}
                    onClick={handleSendOtp}
                  >
                    {sendingOtp
                      ? t.trial.pro.sendingOtp
                      : cooldown > 0
                        ? t.trial.pro.resendAfter(cooldown)
                        : t.trial.pro.sendOtp}
                  </button>
                </div>
              </div>

              {otpSent && (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <span>{t.trial.pro.otpSentNotice}</span>
                </div>
              )}

              <div className="field">
                <label htmlFor="trial-pro-otp">{t.trial.pro.otpLabel}</label>
                <input
                  id="trial-pro-otp"
                  className="input mono"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  placeholder={t.trial.pro.otpPlaceholder}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>

              {renderTurnstile()}

              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={claimingPro}
                onClick={handleClaimPro}
              >
                {claimingPro ? t.trial.pro.claiming : t.trial.pro.claimCta}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderSubscriptionTab() {
    if (subResult) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <div className="alert alert-success" style={{ marginBottom: 0 }}>
              <strong>{t.trial.subscription.successTitle}</strong>
            </div>
            <div className="kv-list">
              <div className="kv-item">
                <span className="kv-label">{t.trial.subscription.expiresAt}</span>
                <span className="kv-value">
                  {formatDateTime(subResult.expires_at, locale)}
                </span>
              </div>
            </div>
            <p className="field-hint">{t.trial.subscription.downloadHint}</p>
            {deviceTicket && <p className="field-hint">{t.trial.subscription.deviceTicketNote}</p>}
            <div className="row-actions">
              <Link to="/account" className="btn btn-primary">
                {t.trial.subscription.toAccount}
              </Link>
              <Link to={pricingCloudHref} className="btn btn-ghost">
                {t.trial.subscription.goPricing}
              </Link>
            </div>
          </div>
        </div>
      );
    }

    if (!loggedIn) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <h2 className="card-title">{t.trial.subscription.loginRequiredTitle}</h2>
            <p className="card-desc">{t.trial.subscription.loginRequiredDesc}</p>
            <Link to={loginHref} className="btn btn-primary">
              {t.trial.subscription.loginCta}
            </Link>
          </div>
        </div>
      );
    }

    if (subAlreadyTrial && currentSub) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="card-title" style={{ marginBottom: 0 }}>
                {t.trial.subscription.title}
              </h2>
              <span className="badge badge-success">{t.account.subscription.trialBadge}</span>
            </div>
            <div className="kv-list">
              <div className="kv-item">
                <span className="kv-label">{t.account.subscription.trialExpiresAt}</span>
                <span className="kv-value">{formatDateTime(currentSub.expires_at, locale)}</span>
              </div>
            </div>
            <p className="field-hint">{t.account.subscription.trialUpgradeHint}</p>
            <Link to="/account" className="btn btn-ghost">
              {t.trial.subscription.toAccount}
            </Link>
          </div>
        </div>
      );
    }

    if (eligibilityError) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <p className="card-desc">{t.trial.eligibilityError}</p>
            <button type="button" className="btn btn-primary" onClick={() => void loadData()}>
              {t.trial.eligibilityRetry}
            </button>
          </div>
        </div>
      );
    }

    if (!subEligible) {
      return (
        <div className="card">
          <div className="stack-gap-sm">
            <h2 className="card-title">{t.trial.subscription.ineligibleTitle}</h2>
            <p className="card-desc">
              {eligibility?.subscription.reason
                ? mapErrorCodeToMessage(
                    eligibility.subscription.reason,
                    t.trial.subscription.ineligibleDesc,
                    locale,
                  )
                : t.trial.subscription.ineligibleDesc}
            </p>
            <div className="row-actions">
              <Link to="/account" className="btn btn-ghost">
                {t.trial.subscription.goAccount}
              </Link>
              <Link to={pricingCloudHref} className="btn btn-primary">
                {t.trial.subscription.goPricing}
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="card">
        <div className="stack-gap-sm">
          <div>
            <h2 className="card-title">{t.trial.subscription.title}</h2>
            <p className="card-desc">{t.trial.subscription.desc}</p>
          </div>

          <div>
            <strong style={{ fontSize: 13.5 }}>{t.trial.subscription.benefitsTitle}</strong>
            <ul className="trial-benefits">
              {t.trial.subscription.benefits.map((item) => (
                <li key={item}>
                  <span className="dot-check">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <strong style={{ fontSize: 13.5 }}>{t.trial.subscription.excludedTitle}</strong>
            <ul className="trial-benefits trial-benefits-muted">
              {t.trial.subscription.excluded.map((item) => (
                <li key={item}>
                  <span className="dot-cross">—</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="field-hint">{t.trial.subscription.expiryNote}</p>
          {activeDeviceTicket && <p className="field-hint">{t.trial.subscription.deviceTicketNote}</p>}

          {renderTurnstile()}

          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={claimingSub}
            onClick={handleClaimSubscription}
          >
            {claimingSub ? t.trial.subscription.claiming : t.trial.subscription.claimCta}
          </button>
        </div>
      </div>
    );
  }

  return (
    <PortalLayout account={me?.account ?? null}>
      <div className="wrap-narrow">
        <div className="page-head center">
          <p className="kicker">{t.trial.kicker}</p>
          <h1>{t.trial.title}</h1>
          <p className="page-sub">{t.trial.subtitle}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div
            className="billing-switch"
            role="tablist"
            aria-label={t.trial.tabsAria}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pro'}
              className={tab === 'pro' ? 'active' : undefined}
              onClick={() => {
                setTab('pro');
                resetTurnstile();
              }}
            >
              {t.trial.tabs.pro}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'subscription'}
              className={tab === 'subscription' ? 'active' : undefined}
              onClick={() => {
                setTab('subscription');
                resetTurnstile();
              }}
            >
              {t.trial.tabs.subscription}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card">
            <p className="card-desc" style={{ textAlign: 'center', padding: '16px 0' }}>
              {t.trial.loading}
            </p>
          </div>
        ) : (
          <div className="stack-gap">
            {errorMsg && (
              <div className="alert alert-error" role="alert">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  className="alert-close"
                  aria-label={t.common.closeAlert}
                  onClick={() => setErrorMsg(null)}
                >
                  ×
                </button>
              </div>
            )}
            {tab === 'pro' ? renderProTab() : renderSubscriptionTab()}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}

export default TrialPage;
