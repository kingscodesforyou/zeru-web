import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  adjustAdminAccountCredits,
  getAdminAccountCredits,
  getAdminAccounts,
  grantAdminSubscription,
  type AdminAccountCreditsResponse,
  type AdminAccountRow,
} from '../../adminApi';
import { ApiError } from '../../api';
import { zh } from '../../i18n/zh';
import { formatCreditsUnits, formatDateTime } from '../../utils/format';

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

  const [creditsModalRow, setCreditsModalRow] = useState<AdminAccountRow | null>(null);
  const [creditsData, setCreditsData] = useState<AdminAccountCreditsResponse | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [creditsError, setCreditsError] = useState<string | null>(null);
  const [creditsNotice, setCreditsNotice] = useState<string | null>(null);
  const [adjustCreditsInput, setAdjustCreditsInput] = useState('');
  const [adjustExpiresDays, setAdjustExpiresDays] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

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

  const openCreditsModal = async (row: AdminAccountRow) => {
    setCreditsModalRow(row);
    setCreditsData(null);
    setCreditsError(null);
    setCreditsNotice(null);
    setAdjustCreditsInput('');
    setAdjustExpiresDays('');
    setAdjustReason('');
    setCreditsLoading(true);
    try {
      const res = await getAdminAccountCredits(row.account.id);
      setCreditsData(res);
    } catch (err) {
      setCreditsError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setCreditsLoading(false);
    }
  };

  const handleAdjustCredits = async (e: FormEvent) => {
    e.preventDefault();
    if (!creditsModalRow) return;
    const parsedCredits = Number(adjustCreditsInput.trim());
    const units = Math.round(parsedCredits * 10);
    if (!Number.isFinite(parsedCredits) || units === 0 || Math.abs(units) > 100_000) {
      setCreditsError(zh.errors.invalid_input);
      return;
    }
    const reason = adjustReason.trim();
    if (!reason) {
      setCreditsError(zh.errors.invalid_input);
      return;
    }
    let expiresDays: number | undefined;
    if (units > 0 && adjustExpiresDays.trim()) {
      const d = Number.parseInt(adjustExpiresDays.trim(), 10);
      if (!Number.isFinite(d) || d <= 0) {
        setCreditsError(zh.errors.invalid_input);
        return;
      }
      expiresDays = d;
    }

    setAdjustSubmitting(true);
    setCreditsError(null);
    setCreditsNotice(null);
    try {
      await adjustAdminAccountCredits(creditsModalRow.account.id, {
        units,
        reason,
        expiresDays,
      });
      const updated = await getAdminAccountCredits(creditsModalRow.account.id);
      setCreditsData(updated);
      setCreditsNotice(zh.admin.accounts.adjustSuccess);
      setAdjustCreditsInput('');
      setAdjustExpiresDays('');
      setAdjustReason('');
      onChanged?.();
    } catch (err) {
      setCreditsError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setAdjustSubmitting(false);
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
                      <div className="row-actions">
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
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void openCreditsModal(row)}
                        >
                          {zh.admin.accounts.creditsBtn}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creditsModalRow && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal modal-wide">
            <div className="modal-head">
              <h3>{zh.admin.accounts.creditsModalTitle}</h3>
              <button
                type="button"
                className="modal-close"
                aria-label={zh.account.refundModal.close}
                onClick={() => setCreditsModalRow(null)}
              >
                ×
              </button>
            </div>

            <div className="kv-item" style={{ paddingTop: 0 }}>
              <span className="kv-label">{zh.admin.accounts.accountIdLabel}</span>
              <code className="kv-value">{creditsModalRow.account.id}</code>
            </div>

            {creditsError && <div className="alert alert-error">{creditsError}</div>}
            {creditsNotice && <div className="alert alert-success">{creditsNotice}</div>}

            {creditsLoading ? (
              <p className="muted">...</p>
            ) : creditsData ? (
              <div className="stack-gap-sm">
                <div className="credits-summary-grid">
                  <div className="credits-stat-card">
                    <div className="credits-stat-label">{zh.account.credits.totalLabel}</div>
                    <div className="credits-stat-value">
                      {formatCreditsUnits(creditsData.balance_units)}{' '}
                      <span className="credits-stat-unit">{zh.account.credits.unitCredits}</span>
                    </div>
                  </div>
                  <div className="credits-stat-card">
                    <div className="credits-stat-label">{zh.account.credits.bonusLabel}</div>
                    <div className="credits-stat-value">
                      {formatCreditsUnits(creditsData.bonus_units)}{' '}
                      <span className="credits-stat-unit">{zh.account.credits.unitCredits}</span>
                    </div>
                  </div>
                  <div className="credits-stat-card">
                    <div className="credits-stat-label">{zh.account.credits.purchasedLabel}</div>
                    <div className="credits-stat-value">
                      {formatCreditsUnits(creditsData.purchased_units)}{' '}
                      <span className="credits-stat-unit">{zh.account.credits.unitCredits}</span>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleAdjustCredits} className="admin-subpanel stack-gap-sm">
                  <strong>{zh.admin.accounts.adjustTitle}</strong>
                  <div className="admin-form-grid">
                    <div className="field">
                      <label htmlFor="admin-adjust-credits">
                        {zh.admin.accounts.adjustCreditsLabel}
                      </label>
                      <input
                        id="admin-adjust-credits"
                        className="input mono"
                        type="number"
                        step="0.1"
                        value={adjustCreditsInput}
                        onChange={(e) => setAdjustCreditsInput(e.target.value)}
                        required
                      />
                      <span className="field-hint">{zh.admin.accounts.adjustCreditsHint}</span>
                    </div>
                    <div className="field">
                      <label htmlFor="admin-adjust-expires">
                        {zh.admin.accounts.adjustExpiresLabel}
                      </label>
                      <input
                        id="admin-adjust-expires"
                        className="input"
                        type="number"
                        min={1}
                        max={3650}
                        value={adjustExpiresDays}
                        onChange={(e) => setAdjustExpiresDays(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="admin-adjust-reason">
                      {zh.admin.accounts.adjustReasonLabel}
                    </label>
                    <input
                      id="admin-adjust-reason"
                      className="input"
                      maxLength={200}
                      placeholder={zh.admin.accounts.adjustReasonPlaceholder}
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={adjustSubmitting}
                    >
                      {adjustSubmitting
                        ? zh.admin.accounts.adjustSubmitting
                        : zh.admin.accounts.adjustSubmit}
                    </button>
                  </div>
                </form>

                <div>
                  <strong style={{ fontSize: 13.5 }}>{zh.admin.accounts.lotsTitle}</strong>
                  {(creditsData.lots ?? []).length === 0 ? (
                    <p className="field-hint">{zh.account.credits.emptyLots}</p>
                  ) : (
                    <div className="orders-table-wrap" style={{ marginTop: 6 }}>
                      <table className="orders-table">
                        <thead>
                          <tr>
                            <th>来源</th>
                            <th>剩余 / 初始</th>
                            <th>到期时间</th>
                            <th>备注</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(creditsData.lots ?? []).map((lot) => (
                            <tr key={lot.id}>
                              <td>
                                {zh.account.credits.lotSources[lot.source] ?? lot.source}
                              </td>
                              <td>
                                {formatCreditsUnits(lot.remaining_units)} /{' '}
                                {formatCreditsUnits(lot.initial_units)}
                              </td>
                              <td>{formatDateTime(lot.expires_at)}</td>
                              <td>{lot.note || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <strong style={{ fontSize: 13.5 }}>{zh.admin.accounts.ledgerTitle}</strong>
                  {(creditsData.entries ?? []).length === 0 ? (
                    <p className="field-hint">{zh.account.credits.emptyLedger}</p>
                  ) : (
                    <div className="orders-table-wrap" style={{ marginTop: 6 }}>
                      <table className="orders-table">
                        <thead>
                          <tr>
                            <th>时间</th>
                            <th>类型</th>
                            <th>变动</th>
                            <th>结余</th>
                            <th>说明</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(creditsData.entries ?? []).map((entry) => (
                            <tr key={entry.id}>
                              <td>{formatDateTime(entry.created_at)}</td>
                              <td>
                                {zh.account.credits.ledgerKinds[entry.entry_kind] ??
                                  entry.entry_kind}
                              </td>
                              <td
                                className={
                                  entry.delta_units >= 0
                                    ? 'ledger-delta-pos'
                                    : 'ledger-delta-neg'
                                }
                              >
                                {entry.delta_units >= 0 ? '+' : ''}
                                {formatCreditsUnits(entry.delta_units)}
                              </td>
                              <td>{formatCreditsUnits(entry.balance_after_units)}</td>
                              <td>{entry.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
