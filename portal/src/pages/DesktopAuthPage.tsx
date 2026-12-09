import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  approveDesktopTicket,
  getAccountMe,
  getTrialEligibility,
  mapErrorCodeToMessage,
  type AccountProfile,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useI18n } from '../i18n';

interface TrialIntentState {
  eligible: boolean;
  reason?: string;
  siteKey: string | null;
}

export function DesktopAuthPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { locale, t } = useI18n();

  const ticketId = searchParams.get('ticket')?.trim() ?? '';
  const deviceName = searchParams.get('device')?.trim() || t.desktopAuth.unknownDevice;
  const platform = searchParams.get('platform')?.trim() || t.desktopAuth.unknownPlatform;
  /** 桌面端「登录并试用 1 个月」入口携带的意图标记 */
  const intent = searchParams.get('intent')?.trim() ?? '';
  const isTrialIntent = intent === 'subscription_trial';

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [approving, setApproving] = useState(false);
  const [approved, setApproved] = useState(false);
  const [claimedTrial, setClaimedTrial] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [trial, setTrial] = useState<TrialIntentState | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNonce, setTurnstileNonce] = useState(0);

  useEffect(() => {
    if (!ticketId) {
      setLoading(false);
      return;
    }

    let active = true;
    async function checkAuth() {
      try {
        const me = await getAccountMe();
        if (!active) return;
        setAccount(me.account);

        if (isTrialIntent) {
          try {
            const eligibility = await getTrialEligibility({ desktopTicket: ticketId });
            if (!active) return;
            setTrial({
              eligible: eligibility.subscription.eligible,
              reason: eligibility.subscription.reason,
              siteKey: eligibility.turnstile_site_key,
            });
          } catch {
            // 资格校验失败时不阻断普通授权：保留常规按钮
            if (active) setTrial(null);
          }
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          const nextPath = `/app/auth/desktop${location.search}`;
          navigate(`/login?next=${encodeURIComponent(nextPath)}`, { replace: true });
          return;
        }
        setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        if (active) setLoading(false);
      }
    }
    void checkAuth();
    return () => {
      active = false;
    };
  }, [isTrialIntent, ticketId, location.search, navigate, t.errors.unknown]);

  const siteKey = trial?.siteKey ?? null;
  const trialEligible = Boolean(trial?.eligible);
  const claimTrialOnApprove = isTrialIntent && trialEligible;

  async function handleApprove() {
    if (!ticketId) return;
    if (claimTrialOnApprove && siteKey && !turnstileToken) {
      setErrorMsg(t.errors.trial_turnstile_required);
      return;
    }
    setErrorMsg(null);
    setApproving(true);
    try {
      if (claimTrialOnApprove) {
        await approveDesktopTicket(ticketId, {
          claim_subscription_trial: true,
          turnstile_token: siteKey ? turnstileToken : undefined,
        });
        setClaimedTrial(true);
      } else {
        await approveDesktopTicket(ticketId);
      }
      setApproved(true);
    } catch (err) {
      if (
        claimTrialOnApprove &&
        err instanceof ApiError &&
        ['trial_device_used', 'trial_account_used', 'trial_already_owned', 'trial_disabled'].includes(
          err.code,
        )
      ) {
        // 试用审批被设备独占或资格条件拦截时，立即降级回普通桌面授权确认，避免用户卡死。
        setTrial({
          eligible: false,
          reason: err.code,
          siteKey: trial?.siteKey ?? null,
        });
        setErrorMsg(null);
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
      }
    } finally {
      setApproving(false);
      setTurnstileToken('');
      setTurnstileNonce((prev) => prev + 1);
    }
  }

  const ineligibleNotice =
    isTrialIntent && trial && !trial.eligible
      ? trial.reason
        ? mapErrorCodeToMessage(trial.reason, t.desktopAuth.trialIneligibleNotice, locale)
        : t.desktopAuth.trialIneligibleNotice
      : null;

  const approveLabel = claimTrialOnApprove
    ? approving
      ? t.desktopAuth.trialIntentApproving
      : t.desktopAuth.trialIntentApproveCta
    : approving
      ? t.desktopAuth.approving
      : t.desktopAuth.approveCta;

  return (
    <PortalLayout account={account} onLoggedOut={() => setAccount(null)}>
      <div className="wrap-narrow">
        <div className="page-head center">
          <p className="kicker">{t.desktopAuth.kicker}</p>
          <h1>{claimTrialOnApprove ? t.desktopAuth.trialIntentTitle : t.desktopAuth.title}</h1>
        </div>

        <div className="card login-card">
          {!ticketId ? (
            <div className="form-stack">
              <div className="alert alert-error" style={{ marginBottom: 0 }}>
                <div>
                  <strong>{t.desktopAuth.missingTicketTitle}</strong>
                  <p style={{ marginTop: 4 }}>{t.desktopAuth.missingTicketDesc}</p>
                </div>
              </div>
              <Link to="/account" className="btn btn-ghost btn-block">
                {t.desktopAuth.backToAccount}
              </Link>
            </div>
          ) : loading ? (
            <p className="card-desc" style={{ textAlign: 'center', padding: '16px 0' }}>
              {t.account.loading}
            </p>
          ) : approved ? (
            <div className="form-stack">
              <div
                className="alert alert-success"
                style={{ flexDirection: 'column', marginBottom: 0 }}
              >
                <strong>
                  {claimedTrial
                    ? t.desktopAuth.trialSuccessTitle
                    : t.desktopAuth.successTitle}
                </strong>
                <p style={{ marginTop: 4 }}>
                  {claimedTrial ? t.desktopAuth.trialSuccessDesc : t.desktopAuth.successDesc}
                </p>
              </div>
              <Link to="/account" className="btn btn-primary btn-block">
                {t.desktopAuth.backToAccount}
              </Link>
            </div>
          ) : (
            <div className="form-stack">
              {errorMsg && (
                <div className="alert alert-error" role="alert" style={{ marginBottom: 0 }}>
                  <span>{errorMsg}</span>
                </div>
              )}

              {account && (
                <div className="identity-row">
                  <div>
                    <div className="field-hint">{t.desktopAuth.loggedInAs}</div>
                    <strong>{account.display_name || t.account.profile.defaultName}</strong>
                    <div className="field-hint">{account.primary_email || account.id}</div>
                  </div>
                  <span className="badge badge-success">{t.account.identities.bound}</span>
                </div>
              )}

              <div>
                <h2 className="card-title">{t.desktopAuth.deviceCardTitle}</h2>
                <div className="kv-list" style={{ marginTop: 8 }}>
                  <div className="kv-item">
                    <span className="kv-label">{t.desktopAuth.deviceName}</span>
                    <span className="kv-value">{deviceName}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t.desktopAuth.platform}</span>
                    <span className="kv-value">{platform}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t.desktopAuth.ticketId}</span>
                    <span className="kv-value mono">{ticketId}</span>
                  </div>
                </div>
              </div>

              {claimTrialOnApprove && (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <span>{t.desktopAuth.trialIntentHint}</span>
                </div>
              )}

              {ineligibleNotice && (
                <div className="alert alert-warn" style={{ marginBottom: 0 }}>
                  <span>{ineligibleNotice}</span>
                </div>
              )}

              <p className="field-hint">{t.desktopAuth.warningNote}</p>

              {claimTrialOnApprove && siteKey && (
                <div className="form-stack" style={{ gap: 6 }}>
                  <TurnstileWidget
                    siteKey={siteKey}
                    onVerify={(token) => setTurnstileToken(token)}
                    onExpire={() => setTurnstileToken('')}
                    resetNonce={turnstileNonce}
                  />
                  <span className="field-hint">{t.desktopAuth.turnstileHint}</span>
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={approving}
                onClick={handleApprove}
              >
                {approveLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
