import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  approveDesktopTicket,
  getAccountMe,
  type AccountProfile,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { zh } from '../i18n/zh';

export function DesktopAuthPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const ticketId = searchParams.get('ticket')?.trim() ?? '';
  const deviceName = searchParams.get('device')?.trim() || zh.desktopAuth.unknownDevice;
  const platform = searchParams.get('platform')?.trim() || zh.desktopAuth.unknownPlatform;

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [approving, setApproving] = useState(false);
  const [approved, setApproved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
        setErrorMsg(err instanceof ApiError ? err.message : zh.errors.unknown);
      } finally {
        if (active) setLoading(false);
      }
    }
    void checkAuth();
    return () => {
      active = false;
    };
  }, [ticketId, location.search, navigate]);

  async function handleApprove() {
    if (!ticketId) return;
    setErrorMsg(null);
    setApproving(true);
    try {
      await approveDesktopTicket(ticketId);
      setApproved(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setApproving(false);
    }
  }

  return (
    <PortalLayout account={account} onLoggedOut={() => setAccount(null)}>
      <div className="wrap-narrow">
        <div className="page-head center">
          <p className="kicker">{zh.desktopAuth.kicker}</p>
          <h1>{zh.desktopAuth.title}</h1>
        </div>

        <div className="card login-card">
          {!ticketId ? (
            <div className="form-stack">
              <div className="alert alert-error" style={{ marginBottom: 0 }}>
                <div>
                  <strong>{zh.desktopAuth.missingTicketTitle}</strong>
                  <p style={{ marginTop: 4 }}>{zh.desktopAuth.missingTicketDesc}</p>
                </div>
              </div>
              <Link to="/account" className="btn btn-ghost btn-block">
                {zh.desktopAuth.backToAccount}
              </Link>
            </div>
          ) : loading ? (
            <p className="card-desc" style={{ textAlign: 'center', padding: '16px 0' }}>
              {zh.account.loading}
            </p>
          ) : approved ? (
            <div className="form-stack">
              <div className="alert alert-success" style={{ flexDirection: 'column', marginBottom: 0 }}>
                <strong>{zh.desktopAuth.successTitle}</strong>
                <p style={{ marginTop: 4 }}>{zh.desktopAuth.successDesc}</p>
              </div>
              <Link to="/account" className="btn btn-primary btn-block">
                {zh.desktopAuth.backToAccount}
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
                    <div className="field-hint">{zh.desktopAuth.loggedInAs}</div>
                    <strong>{account.display_name || zh.account.profile.defaultName}</strong>
                    <div className="field-hint">
                      {account.primary_email || account.id}
                    </div>
                  </div>
                  <span className="badge badge-success">{zh.account.identities.bound}</span>
                </div>
              )}

              <div>
                <h2 className="card-title">{zh.desktopAuth.deviceCardTitle}</h2>
                <div className="kv-list" style={{ marginTop: 8 }}>
                  <div className="kv-item">
                    <span className="kv-label">{zh.desktopAuth.deviceName}</span>
                    <span className="kv-value">{deviceName}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{zh.desktopAuth.platform}</span>
                    <span className="kv-value">{platform}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{zh.desktopAuth.ticketId}</span>
                    <span className="kv-value mono">{ticketId}</span>
                  </div>
                </div>
              </div>

              <p className="field-hint">{zh.desktopAuth.warningNote}</p>

              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={approving}
                onClick={handleApprove}
              >
                {approving ? zh.desktopAuth.approving : zh.desktopAuth.approveCta}
              </button>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
