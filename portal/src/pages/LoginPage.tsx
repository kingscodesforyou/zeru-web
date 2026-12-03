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
import { zh } from '../i18n/zh';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const rawNext = searchParams.get('next');
  const safeNext = safeNextPath(rawNext, '/app/account');
  const queryError = searchParams.get('error');

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [wechatEnabled, setWechatEnabled] = useState(true);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    queryError ? mapErrorCodeToMessage(queryError) : null,
  );

  useEffect(() => {
    let active = true;
    async function init() {
      const [meRes, cfgRes] = await Promise.allSettled([
        getAccountMe(),
        getCheckoutConfig(),
      ]);
      if (!active) return;

      if (cfgRes.status === 'fulfilled' && cfgRes.value.wechat_login_enabled === false) {
        setWechatEnabled(false);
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
      setErrorMsg(zh.errors.invalid_email);
      return;
    }
    setErrorMsg(null);
    setSendingOtp(true);
    try {
      await requestEmailLoginOtp(trimmed);
      setOtpSent(true);
      setCooldown(60);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg(zh.errors.invalid_email);
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setErrorMsg(zh.errors.otp_invalid_or_expired);
      return;
    }

    setErrorMsg(null);
    setVerifying(true);
    try {
      await verifyEmailLoginOtp(trimmedEmail, trimmedCode);
      navigate(toRouterPath(safeNext), { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <PortalLayout>
      <div className="wrap-narrow">
        <div className="page-head center">
          <p className="kicker">{zh.login.kicker}</p>
          <h1>{zh.login.title}</h1>
          <p className="page-sub">{zh.login.subtitle}</p>
        </div>

        <div className="card login-card">
          {errorMsg && (
            <div className="alert alert-error" role="alert">
              <span>{errorMsg}</span>
              <button
                type="button"
                className="alert-close"
                aria-label="关闭提示"
                onClick={() => setErrorMsg(null)}
              >
                ×
              </button>
            </div>
          )}

          {checkingAuth ? (
            <p className="card-desc" style={{ textAlign: 'center', padding: '16px 0' }}>
              {zh.account.loading}
            </p>
          ) : (
            <>
              <div className="wechat-box">
                <div>
                  <h2 className="card-title">{zh.login.wechatTitle}</h2>
                  <p className="card-desc">{zh.login.wechatDesc}</p>
                </div>
                {wechatEnabled ? (
                  <a
                    className="btn btn-wechat btn-block"
                    href={wechatLoginUrl(safeNext, 'login')}
                  >
                    {zh.login.wechatCta}
                  </a>
                ) : (
                  <>
                    <button type="button" className="btn btn-wechat btn-block" disabled>
                      {zh.login.wechatCta}
                    </button>
                    <p className="field-hint" style={{ color: 'var(--warn-ink)' }}>
                      {zh.login.wechatDisabled}
                    </p>
                  </>
                )}
              </div>

              <div className="divider">{zh.login.divider}</div>

              <form className="form-stack" onSubmit={handleVerify}>
                <div className="field">
                  <label htmlFor="login-email">{zh.login.emailLabel}</label>
                  <div className="input-row">
                    <input
                      id="login-email"
                      className="input"
                      type="email"
                      autoComplete="email"
                      placeholder={zh.login.emailPlaceholder}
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
                        ? zh.login.sendingOtp
                        : cooldown > 0
                          ? zh.login.resendAfter(cooldown)
                          : zh.login.sendOtp}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <div className="alert alert-info" style={{ marginBottom: 0 }}>
                    <span>{zh.login.otpSentNotice}</span>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="login-otp">{zh.login.otpLabel}</label>
                  <input
                    id="login-otp"
                    className="input mono"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    placeholder={zh.login.otpPlaceholder}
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
                  {verifying ? zh.login.verifying : zh.login.verifyCta}
                </button>
              </form>

              <p className="field-hint" style={{ textAlign: 'center' }}>
                {zh.login.privacyNote}{' '}
                <Link to="/pricing">{zh.login.toPricing}</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
