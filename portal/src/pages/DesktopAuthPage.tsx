import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  approveDesktopTicket,
  getAccountMe,
  type AccountProfile,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { useI18n } from '../i18n';
import { BUILD_IS_GLOBAL } from '../siteConfig';

export function DesktopAuthPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, site } = useI18n();

  const ticketId = searchParams.get('ticket')?.trim() ?? '';
  const deviceName = searchParams.get('device')?.trim() || t.desktopAuth.unknownDevice;
  const platform = searchParams.get('platform')?.trim() || t.desktopAuth.unknownPlatform;

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [approving, setApproving] = useState(false);
  const [approved, setApproved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isGlobalEdition = BUILD_IS_GLOBAL || site.edition === 'global';
  const editionBadge = isGlobalEdition ? t.siteEdition.globalBadge : t.siteEdition.cnBadge;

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
  }, [ticketId, location.search, navigate, t.errors.unknown]);

  async function handleApprove() {
    if (!ticketId) return;
    setErrorMsg(null);
    setApproving(true);
    try {
      await approveDesktopTicket(ticketId);
      setApproved(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setApproving(false);
    }
  }

  return (
    <PortalLayout account={account} onLoggedOut={() => setAccount(null)}>
      <div className="wrap-narrow">
        <div className="page-head center">
          <div style={{ marginBottom: 10 }}>
            <span className="badge badge-accent">{editionBadge}</span>
          </div>
          <p className="kicker">{t.desktopAuth.kicker}</p>
          <h1>{t.desktopAuth.title}</h1>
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
              <div className="alert alert-success" style={{ flexDirection: 'column', marginBottom: 0 }}>
                <strong>{t.desktopAuth.successTitle}</strong>
                <p style={{ marginTop: 4 }}>{t.desktopAuth.successDesc}</p>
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
                    <div className="field-hint">
                      {account.primary_email || account.id}
                    </div>
                  </div>
                  <span className="badge badge-success">{t.account.identities.bound}</span>
                </div>
              )}

              <div>
                <h2 className="card-title">{t.desktopAuth.deviceCardTitle}</h2>
                <div className="kv-list" style={{ marginTop: 8 }}>
                  <div className="kv-item">
                    <span className="kv-label">{t.desktopAuth.editionLabel}</span>
                    <span className="kv-value">
                      <span className="badge badge-accent">{editionBadge}</span>
                    </span>
                  </div>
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

              <p className="field-hint">{t.desktopAuth.warningNote}</p>

              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={approving}
                onClick={handleApprove}
              >
                {approving ? t.desktopAuth.approving : t.desktopAuth.approveCta}
              </button>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
