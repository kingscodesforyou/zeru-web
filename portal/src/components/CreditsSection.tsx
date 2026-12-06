import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CreditLedgerEntry, CreditsBalanceResponse } from '../api';
import { useI18n } from '../i18n';
import { formatCreditsUnits, formatDateTime } from '../utils/format';

interface CreditsSectionProps {
  balance: CreditsBalanceResponse | null;
  ledger: CreditLedgerEntry[];
  loading?: boolean;
  smsEnabled?: boolean;
  onRefresh: () => void;
}

export function CreditsSection({
  balance,
  ledger,
  loading = false,
  smsEnabled,
  onRefresh,
}: CreditsSectionProps) {
  const [tab, setTab] = useState<'ledger' | 'lots'>('ledger');
  const { locale, t, site } = useI18n();
  const c = t.account.credits;
  const lots = balance?.lots ?? [];
  const effectiveSmsEnabled = smsEnabled ?? site.smsEnabled;
  const ledgerKindsMap = c.ledgerKinds as Record<string, string>;
  const lotSourcesMap = c.lotSources as Record<string, string>;

  return (
    <section className="card" aria-label={c.title}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 className="card-title" style={{ marginBottom: 0 }}>
              {c.title}
            </h2>
            {balance?.low_balance && (
              <span className="badge badge-warn">{c.lowBalanceBadge}</span>
            )}
          </div>
          <p className="card-desc" style={{ marginTop: 4 }}>
            {effectiveSmsEnabled ? c.subtitle : c.subtitleEmailOnly}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={loading}
            onClick={onRefresh}
          >
            {c.refreshCta}
          </button>
          <Link to="/pricing#credits" className="btn btn-primary btn-sm">
            {c.topUpCta}
          </Link>
        </div>
      </div>

      {balance ? (
        <>
          <div className="credits-summary-grid">
            <div className="credits-stat-card">
              <div className="credits-stat-label">{c.totalLabel}</div>
              <div className="credits-stat-value">
                {formatCreditsUnits(balance.balance_units)}{' '}
                <span className="credits-stat-unit">{c.unitCredits}</span>
              </div>
            </div>

            <div className="credits-stat-card">
              <div className="credits-stat-label">{c.bonusLabel}</div>
              <div className="credits-stat-value">
                {formatCreditsUnits(balance.bonus_units)}{' '}
                <span className="credits-stat-unit">{c.unitCredits}</span>
              </div>
              <div className="field-hint">
                {balance.bonus_expires_at
                  ? `${c.expiresPrefix}: ${formatDateTime(balance.bonus_expires_at, locale)}`
                  : c.noActiveLot}
              </div>
            </div>

            <div className="credits-stat-card">
              <div className="credits-stat-label">{c.purchasedLabel}</div>
              <div className="credits-stat-value">
                {formatCreditsUnits(balance.purchased_units)}{' '}
                <span className="credits-stat-unit">{c.unitCredits}</span>
              </div>
              <div className="field-hint">
                {balance.purchased_expires_at
                  ? `${c.earliestExpiresPrefix}: ${formatDateTime(balance.purchased_expires_at, locale)}`
                  : c.noActiveLot}
              </div>
            </div>
          </div>

          {balance.low_balance && (
            <div className="alert alert-warn" style={{ marginTop: 12, marginBottom: 0 }}>
              <span>{c.lowBalanceHint}</span>
            </div>
          )}

          <div className="credits-subtabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ledger'}
              className={`admin-tab${tab === 'ledger' ? ' active' : ''}`}
              onClick={() => setTab('ledger')}
            >
              {c.ledgerTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'lots'}
              className={`admin-tab${tab === 'lots' ? ' active' : ''}`}
              onClick={() => setTab('lots')}
            >
              {c.lotsTab} ({lots.length})
            </button>
          </div>

          {tab === 'ledger' ? (
            ledger.length === 0 ? (
              <p className="card-desc">{c.emptyLedger}</p>
            ) : (
              <div className="table-wrap">
                <table className="orders-table">
                  <thead>
                    <tr>
                      <th>{c.colTime}</th>
                      <th>{c.colKind}</th>
                      <th>{c.colReason}</th>
                      <th>{c.colDelta}</th>
                      <th>{c.colBalance}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatDateTime(entry.created_at, locale)}</td>
                        <td>
                          <span className="badge badge-neutral">
                            {ledgerKindsMap[entry.entry_kind] ?? entry.entry_kind}
                          </span>
                        </td>
                        <td>{entry.reason}</td>
                        <td
                          className={
                            entry.delta_units >= 0 ? 'ledger-delta-pos' : 'ledger-delta-neg'
                          }
                        >
                          {entry.delta_units >= 0 ? '+' : ''}
                          {formatCreditsUnits(entry.delta_units)} {c.unitCredits}
                        </td>
                        <td>
                          {formatCreditsUnits(entry.balance_after_units)} {c.unitCredits}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : lots.length === 0 ? (
            <p className="card-desc">{c.emptyLots}</p>
          ) : (
            <div className="table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>{c.colSource}</th>
                    <th>{c.colRemainingInitial}</th>
                    <th>{c.colExpires}</th>
                    <th>{c.colNote}</th>
                  </tr>
                </thead>
                <tbody>
                  {lots.map((lot) => (
                    <tr key={lot.id}>
                      <td>
                        <span className="badge badge-neutral">
                          {lotSourcesMap[lot.source] ?? lot.source}
                        </span>
                      </td>
                      <td>
                        {formatCreditsUnits(lot.remaining_units)} /{' '}
                        {formatCreditsUnits(lot.initial_units)} {c.unitCredits}
                      </td>
                      <td>{formatDateTime(lot.expires_at, locale)}</td>
                      <td>{lot.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <p className="card-desc">{loading ? t.account.loading : c.emptyLots}</p>
      )}
    </section>
  );
}
