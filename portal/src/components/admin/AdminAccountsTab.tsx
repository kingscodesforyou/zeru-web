import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  getAdminAccounts,
  grantAdminSubscription,
  type AdminAccountRow,
} from '../../adminApi';
import { ApiError } from '../../api';
import { zh } from '../../i18n/zh';
import { formatDateTime } from '../../utils/format';

interface AdminAccountsTabProps {
  onChanged?: () => void;
}

export function AdminAccountsTab({ onChanged }: AdminAccountsTabProps) {
  const [query, setQuery] = useState('');
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [grantAccountId, setGrantAccountId] = useState('');
  const [grantPlan, setGrantPlan] = useState('cloud_yearly');
  const [grantDays, setGrantDays] = useState('30');
  const [granting, setGranting] = useState(false);

  const loadAccounts = useCallback(async (searchText: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await getAdminAccounts(searchText.trim() || undefined);
      setAccounts(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts('');
  }, [loadAccounts]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadAccounts(query);
  };

  const handleGrant = async (e: FormEvent) => {
    e.preventDefault();
    const accountId = grantAccountId.trim();
    const days = Number.parseInt(grantDays, 10);
    if (!accountId || !Number.isFinite(days) || days <= 0) {
      setError(zh.errors.invalid_input);
      return;
    }

    setGranting(true);
    setError(null);
    setNotice(null);
    try {
      await grantAdminSubscription(accountId, grantPlan, days);
      setNotice(zh.admin.accounts.grantSuccess);
      await loadAccounts(query);
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="stack-gap">
      <div className="card">
        <h2 className="card-title">{zh.admin.accounts.grantTitle}</h2>
        <form onSubmit={handleGrant} className="admin-form-grid">
          <div className="field">
            <label htmlFor="admin-grant-account-id">{zh.admin.accounts.accountIdLabel}</label>
            <input
              id="admin-grant-account-id"
              className="input"
              value={grantAccountId}
              onChange={(e) => setGrantAccountId(e.target.value)}
              placeholder="acc_..."
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-grant-plan">{zh.admin.accounts.planLabel}</label>
            <select
              id="admin-grant-plan"
              className="input"
              value={grantPlan}
              onChange={(e) => setGrantPlan(e.target.value)}
            >
              <option value="cloud_yearly">cloud_yearly</option>
              <option value="cloud_monthly">cloud_monthly</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="admin-grant-days">{zh.admin.accounts.daysLabel}</label>
            <input
              id="admin-grant-days"
              className="input"
              type="number"
              min={1}
              max={3650}
              value={grantDays}
              onChange={(e) => setGrantDays(e.target.value)}
              required
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={granting}>
              {granting ? zh.admin.accounts.granting : zh.admin.accounts.grantBtn}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <form onSubmit={handleSearch} className="admin-toolbar">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={zh.admin.accounts.searchPlaceholder}
            aria-label={zh.admin.accounts.searchPlaceholder}
          />
          <button type="submit" className="btn btn-secondary" disabled={loading}>
            {zh.admin.accounts.searchBtn}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        {loading ? (
          <p className="muted">...</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>{zh.admin.accounts.accountIdLabel}</th>
                  <th>{zh.admin.accounts.identitiesLabel}</th>
                  <th>{zh.admin.accounts.subLabel}</th>
                  <th>{zh.admin.accounts.statsLabel}</th>
                  <th>{zh.account.orders.action}</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((row) => (
                  <tr key={row.account.id}>
                    <td>
                      <div>
                        <code>{row.account.id}</code>
                      </div>
                      <div>{row.account.display_name || '—'}</div>
                      {row.account.primary_email && (
                        <div className="muted">{row.account.primary_email}</div>
                      )}
                    </td>
                    <td>
                      {row.identities.length === 0
                        ? '—'
                        : row.identities.map((idn, idx) => (
                            <div key={`${idn.provider}-${idx}`}>
                              <span className="badge badge-neutral">{idn.provider}</span>{' '}
                              <span>{idn.display_label || idn.provider_uid || '—'}</span>
                            </div>
                          ))}
                    </td>
                    <td>
                      {row.subscription ? (
                        <div>
                          <div>
                            <strong>{row.subscription.plan_code}</strong> ·{' '}
                            <span className="badge badge-info">{row.subscription.status}</span>
                          </div>
                          <div className="muted">{formatDateTime(row.subscription.expires_at)}</div>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {row.license_count} / {row.order_count}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setGrantAccountId(row.account.id);
                          setNotice(null);
                          setError(null);
                        }}
                      >
                        {zh.admin.accounts.quickGrant}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
