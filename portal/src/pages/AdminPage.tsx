import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getAdminAuditLogs,
  getAdminOverview,
  getAdminSystemInfo,
  sendAdminTestEmail,
  type AdminAuditLog,
  type AdminOverviewStats,
  type AdminSystemInfo,
} from '../adminApi';
import {
  ApiError,
  getAccountMe,
  wechatLoginUrl,
  type AccountMeResponse,
} from '../api';
import { PortalLayout } from '../components/PortalLayout';
import { AdminAccountsTab } from '../components/admin/AdminAccountsTab';
import { AdminLicensesTab } from '../components/admin/AdminLicensesTab';
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab';
import { useI18n } from '../i18n';
import { BUILD_IS_GLOBAL } from '../siteConfig';
import { formatDateTime, formatMoney } from '../utils/format';

type AdminTabId = 'overview' | 'accounts' | 'licenses' | 'orders' | 'audits' | 'system';

const TABS: AdminTabId[] = [
  'overview',
  'accounts',
  'licenses',
  'orders',
  'audits',
  'system',
];

export function AdminPage() {
  const navigate = useNavigate();
  const { locale, t, site } = useI18n();
  const [me, setMe] = useState<AccountMeResponse | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [audits, setAudits] = useState<AdminAuditLog[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditsLoading, setAuditsLoading] = useState(false);
  const [auditsError, setAuditsError] = useState<string | null>(null);

  const [systemInfo, setSystemInfo] = useState<AdminSystemInfo | null>(null);
  const [systemLoading, setSystemLoading] = useState(false);
  const [systemError, setSystemError] = useState<string | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailNotice, setTestEmailNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const stats = await getAdminOverview();
      setOverview(stats);
    } catch (err) {
      setOverviewError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setOverviewLoading(false);
    }
  }, [t.errors.unknown]);

  const loadAudits = useCallback(
    async (q: string, action: string) => {
      setAuditsLoading(true);
      setAuditsError(null);
      try {
        const list = await getAdminAuditLogs(q.trim() || undefined, action.trim() || undefined);
        setAudits(list);
      } catch (err) {
        setAuditsError(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        setAuditsLoading(false);
      }
    },
    [t.errors.unknown],
  );

  const loadSystem = useCallback(async () => {
    setSystemLoading(true);
    setSystemError(null);
    try {
      const info = await getAdminSystemInfo();
      setSystemInfo(info);
    } catch (err) {
      setSystemError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSystemLoading(false);
    }
  }, [t.errors.unknown]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoadingAuth(true);
      setAuthError(null);
      try {
        const res = await getAccountMe();
        if (!active) return;
        setMe(res);
        if (res.is_admin) {
          void loadOverview();
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          navigate(`/login?next=${encodeURIComponent('/app/admin')}`, { replace: true });
          return;
        }
        setAuthError(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        if (active) setLoadingAuth(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadOverview, navigate, t.errors.unknown]);

  const handleSelectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    if (tab === 'overview') {
      void loadOverview();
    } else if (tab === 'audits') {
      void loadAudits(auditQuery, auditAction);
    } else if (tab === 'system') {
      void loadSystem();
    }
  };

  const handleAuditFilter = (e: FormEvent) => {
    e.preventDefault();
    void loadAudits(auditQuery, auditAction);
  };

  const handleSendTestEmail = async (e: FormEvent) => {
    e.preventDefault();
    const target = testEmailTo.trim();
    if (!target) return;
    setTestEmailSending(true);
    setSystemError(null);
    setTestEmailNotice(null);
    try {
      await sendAdminTestEmail(target);
      setTestEmailNotice(t.admin.system.testEmailSent);
      setTestEmailTo('');
    } catch (err) {
      setSystemError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setTestEmailSending(false);
    }
  };

  if (loadingAuth) {
    return (
      <PortalLayout account={me?.account} isAdmin={Boolean(me?.is_admin)}>
        <div className="wrap">
          <div className="card">
            <p className="muted">{t.admin.loading}</p>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (authError) {
    return (
      <PortalLayout account={me?.account} isAdmin={Boolean(me?.is_admin)}>
        <div className="wrap">
          <div className="alert alert-error">{authError}</div>
        </div>
      </PortalLayout>
    );
  }

  if (me && me.is_admin_account && !me.is_admin) {
    const canUseWechat = !BUILD_IS_GLOBAL && site.wechatEnabled;
    return (
      <PortalLayout account={me.account} isAdmin={false} onLoggedOut={() => setMe(null)}>
        <div className="wrap">
          <div className="card">
            <p className="kicker">{t.admin.kicker}</p>
            <h1>{canUseWechat ? t.admin.wechatRequiredTitle : t.admin.forbiddenTitle}</h1>
            <p className="page-sub">
              {canUseWechat ? t.admin.wechatRequiredDesc : t.admin.emailOtpAdminNotice}
            </p>
            <div className="row-actions">
              {canUseWechat && (
                <a className="btn btn-primary" href={wechatLoginUrl('/app/admin', 'login')}>
                  {t.admin.wechatReloginCta}
                </a>
              )}
              <Link className="btn btn-secondary" to="/account">
                {t.admin.backAccount}
              </Link>
            </div>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (!me?.is_admin) {
    return (
      <PortalLayout account={me?.account} isAdmin={false} onLoggedOut={() => setMe(null)}>
        <div className="wrap">
          <div className="card">
            <p className="kicker">{t.admin.kicker}</p>
            <h1>{t.admin.forbiddenTitle}</h1>
            <p className="page-sub">{t.admin.forbiddenDesc}</p>
            <Link className="btn btn-secondary" to="/account">
              {t.admin.backAccount}
            </Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      account={me.account}
      isAdmin
      onLoggedOut={() => {
        setMe(null);
        navigate('/login');
      }}
    >
      <div className="wrap">
        <div className="page-head">
          <p className="kicker">{t.admin.kicker}</p>
          <h1>{t.admin.title}</h1>
          <p className="page-sub">{t.admin.subtitle}</p>
        </div>

        <div className="admin-tabs" role="tablist" aria-label={t.admin.title}>
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`admin-tab${activeTab === tab ? ' active' : ''}`}
              onClick={() => handleSelectTab(tab)}
            >
              {t.admin.tabs[tab]}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="stack-gap">
            {overviewError && <div className="alert alert-error">{overviewError}</div>}
            <div className="card">
              <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
                <h2 className="card-title" style={{ margin: 0 }}>
                  {t.admin.tabs.overview}
                </h2>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={overviewLoading}
                  onClick={() => void loadOverview()}
                >
                  {t.admin.overview.refresh}
                </button>
              </div>
              {overviewLoading && !overview ? (
                <p className="muted">{t.common.loadingDots}</p>
              ) : overview ? (
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div className="kpi-label">{t.admin.overview.accounts}</div>
                    <div className="kpi-value">{overview.total_accounts}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">{t.admin.overview.subsActive}</div>
                    <div className="kpi-value">{overview.active_subscriptions}</div>
                    <div className="kpi-sub">
                      {t.admin.overview.subsGraceFrozen}: {overview.grace_subscriptions} /{' '}
                      {overview.frozen_subscriptions}
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">{t.admin.overview.licensesActive}</div>
                    <div className="kpi-value">{overview.active_licenses}</div>
                    <div className="kpi-sub">
                      {t.admin.overview.revokedLabel} {overview.revoked_licenses} ·{' '}
                      {t.admin.overview.refundedLabel} {overview.refunded_licenses}
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">{t.admin.overview.netRevenue}</div>
                    <div className="kpi-value">
                      {formatMoney(overview.net_revenue_minor, site.currency)}
                    </div>
                    <div className="kpi-sub">
                      {t.admin.overview.grossPaid}{' '}
                      {formatMoney(overview.gross_paid_minor, site.currency)} ·{' '}
                      {t.admin.overview.refundedTotal}{' '}
                      {formatMoney(overview.total_refunded_minor, site.currency)}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {overview && (
              <div className="card">
                <h2 className="card-title">{t.admin.overview.recentAuditsTitle}</h2>
                <div className="orders-table-wrap">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>{t.admin.overview.colAction}</th>
                        <th>{t.admin.overview.colDetail}</th>
                        <th>{t.account.orders.time}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.recent_audits.map((log) => (
                        <tr key={log.id}>
                          <td>
                            <code>{log.action}</code>
                          </td>
                          <td>{log.detail || log.license_id || '—'}</td>
                          <td>{formatDateTime(log.created_at, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'accounts' && <AdminAccountsTab onChanged={() => void loadOverview()} />}

        {activeTab === 'licenses' && <AdminLicensesTab onChanged={() => void loadOverview()} />}

        {activeTab === 'orders' && <AdminOrdersTab onChanged={() => void loadOverview()} />}

        {activeTab === 'audits' && (
          <div className="card">
            <form onSubmit={handleAuditFilter} className="admin-toolbar">
              <input
                className="input"
                value={auditAction}
                onChange={(e) => setAuditAction(e.target.value)}
                placeholder={t.admin.audits.actionPlaceholder}
              />
              <input
                className="input"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder={t.admin.audits.queryPlaceholder}
              />
              <button type="submit" className="btn btn-secondary" disabled={auditsLoading}>
                {t.admin.audits.filterBtn}
              </button>
            </form>
            {auditsError && <div className="alert alert-error">{auditsError}</div>}
            {auditsLoading ? (
              <p className="muted">{t.common.loadingDots}</p>
            ) : (
              <div className="orders-table-wrap">
                <table className="orders-table">
                  <thead>
                    <tr>
                      <th>{t.admin.audits.colAction}</th>
                      <th>{t.admin.audits.colLicense}</th>
                      <th>{t.admin.audits.colDetail}</th>
                      <th>{t.account.orders.time}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audits.map((log) => (
                      <tr key={log.id}>
                        <td>
                          <code>{log.action}</code>
                        </td>
                        <td>{log.license_id ? <code>{log.license_id}</code> : '—'}</td>
                        <td>{log.detail || '—'}</td>
                        <td>{formatDateTime(log.created_at, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'system' && (
          <div className="stack-gap">
            {systemError && <div className="alert alert-error">{systemError}</div>}
            {testEmailNotice && <div className="alert alert-success">{testEmailNotice}</div>}

            {systemLoading && !systemInfo ? (
              <div className="card">
                <p className="muted">{t.common.loadingDots}</p>
              </div>
            ) : systemInfo ? (
              <>
                <div className="card">
                  <h2 className="card-title">{t.admin.system.signingTitle}</h2>
                  <div className="kv-list">
                    <div className="kv-row">
                      <span>{t.admin.system.activeKey}</span>
                      <code>{systemInfo.active_key_id}</code>
                    </div>
                    {systemInfo.public_keys.map((pk) => (
                      <div key={pk.key_id} className="kv-row">
                        <code>{pk.key_id}</code>
                        <code className="muted">{pk.public_key}</code>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <h2 className="card-title">{t.admin.system.providersTitle}</h2>
                  <div className="kv-list">
                    <div className="kv-row">
                      <span>{t.admin.system.checkoutProviders}</span>
                      <span>
                        {systemInfo.checkout_providers.length > 0
                          ? systemInfo.checkout_providers.join(', ')
                          : '—'}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span>{t.admin.system.wechatLogin}</span>
                      <span>
                        {systemInfo.wechat_login_enabled
                          ? t.admin.system.enabledLabel
                          : t.admin.system.disabledLabel}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span>{t.admin.system.allowlistCounts}</span>
                      <span>
                        WeChat {systemInfo.admin_allowlist_counts.wechat_unionids} · Account{' '}
                        {systemInfo.admin_allowlist_counts.account_ids} · Email{' '}
                        {systemInfo.admin_allowlist_counts.emails}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            <div className="card">
              <h2 className="card-title">{t.admin.system.testEmailTitle}</h2>
              <form onSubmit={handleSendTestEmail} className="admin-toolbar">
                <input
                  className="input"
                  type="email"
                  required
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder={t.admin.system.testEmailPlaceholder}
                />
                <button type="submit" className="btn btn-primary" disabled={testEmailSending}>
                  {t.admin.system.sendTestBtn}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
