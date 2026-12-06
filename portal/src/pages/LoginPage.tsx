import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  getAccountMe,
  getCheckoutConfig,
  mapErrorCodeToMessage,
  requestEmailLoginOtp,
  safeNextPath,
  toRouterPath,
  verifyEmailLoginOtp,
  wechatLoginUrl,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { useI18n } from '../i18n';
import { BUILD_IS_GLOBAL } from '../siteConfig';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale, t, site } = useI18n();

  const rawNext = searchParams.get('next');
  const safeNext = safeNextPath(rawNext, '/app/account');
  const queryError = searchParams.get('error');

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [wechatEnabled, setWechatEnabled] = useState(site.wechatEnabled);
  const [configEdition, setConfigEdition] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    queryError ? mapErrorCodeToMessage(queryError, null, locale) : null,
  );

  useEffect(() => {
    let active = true;
    async function init() {
      const [meRes, cfgRes] = await Promise.allSettled([
        getAccountMe(),
        getCheckoutConfig(),
      ]);
      if (!active) return;

      if (cfgRes.status === 'fulfilled') {
        setConfigEdition(cfgRes.value.edition);
        if (cfgRes.value.wechat_login_enabled === false || cfgRes.value.edition === 'global') {
          setWechatEnabled(false);
        }
      }

      if (meRes.status === 'fulfilled' && meRes.value.account?.id) {
        navigate(toRouterPath(safeNext), { replace: true });
        return;
      }
      setCheckingAuth(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [navigate, safeNext]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleSendOtp() {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg(t.errors.invalid_email);
      return;
    }
    setErrorMsg(null);
    setSendingOtp(true);
    try {
      await requestEmailLoginOtp(trimmed);
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg(t.errors.invalid_email);
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setErrorMsg(t.errors.otp_invalid_or_expired);
      return;
    }

    setErrorMsg(null);
    setVerifying(true);
    try {
      await verifyEmailLoginOtp(trimmedEmail, trimmedCode);
      navigate(toRouterPath(safeNext), { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setVerifying(false);
    }
  }

  const isGlobalEdition = BUILD_IS_GLOBAL || site.edition === 'global' || configEdition === 'global';
  const showWechatSection = !BUILD_IS_GLOBAL && site.wechatEnabled && configEdition !== 'global';
  const editionBadge = isGlobalEdition ? t.siteEdition.globalBadge : t.siteEdition.cnBadge;
  const crossRegionNotice = isGlobalEdition
    ? t.siteEdition.crossRegionToCn
    : t.siteEdition.crossRegionToGlobal;
  const peerUrl = isGlobalEdition ? site.cnDomain : site.globalDomain;
  const peerLabel = isGlobalEdition ? t.siteEdition.goCnLabel : t.siteEdition.goGlobalLabel;

  return (
    <PortalLayout>
      <div className="wrap-narrow">
        <div className="page-head center">
          <div style={{ marginBottom: 10 }}>
            <span className="badge badge-accent">{editionBadge}</span>
          </div>
          <p className="kicker">{t.login.kicker}</p>
          <h1>{t.login.title}</h1>
          <p className="page-sub">
            {isGlobalEdition ? t.login.subtitleGlobal : t.login.subtitle}
          </p>
        </div>

        <div className="card login-card">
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

          {checkingAuth ? (
            <p className="card-desc" style={{ textAlign: 'center', padding: '16px 0' }}>
              {t.account.loading}
            </p>
          ) : (
            <>
              {showWechatSection ? (
                <>
                  <div className="wechat-box">
                    <div>
                      <h2 className="card-title">{t.login.wechatTitle}</h2>
                      <p className="card-desc">{t.login.wechatDesc}</p>
                    </div>
                    {wechatEnabled ? (
                      <a
                        className="btn btn-wechat btn-block"
                        href={wechatLoginUrl(safeNext, 'login')}
                      >
                        {t.login.wechatCta}
                      </a>
                    ) : (
                      <>
                        <button type="button" className="btn btn-wechat btn-block" disabled>
                          {t.login.wechatCta}
                        </button>
                        <p className="field-hint" style={{ color: 'var(--warn-ink)' }}>
                          {t.login.wechatDisabled}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="divider">{t.login.divider}</div>
                </>
              ) : (
                <h2 className="card-title" style={{ marginBottom: 0 }}>
                  {t.login.emailSectionTitle}
                </h2>
              )}

              <form className="form-stack" onSubmit={handleVerify}>
                <div className="field">
                  <label htmlFor="login-email">{t.login.emailLabel}</label>
                  <div className="input-row">
                    <input
                      id="login-email"
                      className="input"
                      type="email"
                      autoComplete="email"
                      placeholder={t.login.emailPlaceholder}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={sendingOtp || cooldown > 0}
                      onClick={handleSendOtp}
                    >
                      {sendingOtp
                        ? t.login.sendingOtp
                        : cooldown > 0
                          ? t.login.resendAfter(cooldown)
                          : t.login.sendOtp}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <div className="alert alert-info" style={{ marginBottom: 0 }}>
                    <span>{t.login.otpSentNotice}</span>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="login-otp">{t.login.otpLabel}</label>
                  <input
                    id="login-otp"
                    className="input mono"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    placeholder={t.login.otpPlaceholder}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-block"
                  disabled={verifying}
                >
                  {verifying ? t.login.verifying : t.login.verifyCta}
                </button>
              </form>

              <p className="field-hint" style={{ textAlign: 'center' }}>
                {t.login.privacyNote}{' '}
                <Link to="/pricing">{t.login.toPricing}</Link>
              </p>

              <div className="alert alert-info" style={{ marginBottom: 0, flexDirection: 'column', gap: 6 }}>
                <span>{crossRegionNotice}</span>
                <a href={peerUrl} rel="noopener" style={{ fontWeight: 600 }}>
                  {peerLabel} →
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
