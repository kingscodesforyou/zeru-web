import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  getAdminOrderRefundPreview,
  getAdminOrders,
  getAdminRefunds,
  submitAdminOrderRefund,
  type AdminOrderRow,
  type AdminRefundLedgerItem,
  type AdminRefundPreviewResponse,
} from '../../adminApi';
import { ApiError } from '../../api';
import { useI18n } from '../../i18n';
import { formatCreditsUnits, formatDateTime, formatMoney } from '../../utils/format';

interface AdminOrdersTabProps {
  onChanged?: () => void;
}

export function AdminOrdersTab({ onChanged }: AdminOrdersTabProps) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [refunds, setRefunds] = useState<AdminRefundLedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOrder, setModalOrder] = useState<AdminOrderRow | null>(null);
  const [preview, setPreview] = useState<AdminRefundPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const [skipGateway, setSkipGateway] = useState(false);
  const [amountMinorInput, setAmountMinorInput] = useState('');
  const [deductDaysInput, setDeductDaysInput] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (q: string, status: string) => {
      setLoading(true);
      setError(null);
      try {
        const [orderList, refundList] = await Promise.all([
          getAdminOrders(q.trim() || undefined, status || undefined),
          getAdminRefunds(30),
        ]);
        setOrders(orderList);
        setRefunds(refundList);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        setLoading(false);
      }
    },
    [t.errors.unknown],
  );

  useEffect(() => {
    void loadData('', '');
  }, [loadData]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadData(query, statusFilter);
  };

  const fetchPreview = useCallback(
    async (
      outTradeNo: string,
      opts: { force: boolean; amountMinor?: number; deductDays?: number },
    ) => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await getAdminOrderRefundPreview(outTradeNo, {
          force: opts.force,
          amount_minor: opts.amountMinor,
          deduct_days: opts.deductDays,
        });
        setPreview(res);
      } catch (err) {
        setPreviewError(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        setPreviewLoading(false);
      }
    },
    [t.errors.unknown],
  );

  const openRefundModal = (order: AdminOrderRow) => {
    setModalOrder(order);
    setPreview(null);
    setPreviewError(null);
    setForce(false);
    setSkipGateway(false);
    setAmountMinorInput('');
    setDeductDaysInput('');
    setReason('');
    void fetchPreview(order.out_trade_no, { force: false });
  };

  const parseOptionalInt = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = Number.parseInt(trimmed, 10);
    return Number.isFinite(n) ? n : undefined;
  };

  const handleRecalculate = () => {
    if (!modalOrder) return;
    void fetchPreview(modalOrder.out_trade_no, {
      force,
      amountMinor: parseOptionalInt(amountMinorInput),
      deductDays: parseOptionalInt(deductDaysInput),
    });
  };

  const handleConfirmRefund = async () => {
    if (!modalOrder) return;
    setSubmitting(true);
    setPreviewError(null);
    setNotice(null);
    try {
      const res = await submitAdminOrderRefund(modalOrder.out_trade_no, {
        reason: reason.trim() || undefined,
        force,
        skip_gateway: skipGateway,
        amount_minor: parseOptionalInt(amountMinorInput),
        deduct_days: parseOptionalInt(deductDaysInput),
      });
      setNotice(
        res.status === 'processing'
          ? t.admin.orders.refundProcessing
          : t.admin.orders.refundSuccess,
      );
      setModalOrder(null);
      await loadData(query, statusFilter);
      onChanged?.();
    } catch (err) {
      setPreviewError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSubmitting(false);
    }
  };

  const statusMap = t.account.orders.statusMap as Record<string, string>;

  return (
    <div className="stack-gap">
      <div className="card">
        <form onSubmit={handleSearch} className="admin-toolbar">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.admin.orders.searchPlaceholder}
            aria-label={t.admin.orders.searchPlaceholder}
          />
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">{t.admin.orders.statusAll}</option>
            <option value="paid">paid</option>
            <option value="partially_refunded">partially_refunded</option>
            <option value="refunding">refunding</option>
            <option value="refunded">refunded</option>
            <option value="pending">pending</option>
            <option value="expired">expired</option>
          </select>
          <button type="submit" className="btn btn-secondary" disabled={loading}>
            {t.admin.accounts.searchBtn}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        {loading ? (
          <p className="muted">{t.common.loadingDots}</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>{t.account.orders.orderNo}</th>
                  <th>{t.account.orders.plan}</th>
                  <th>{t.login.emailLabel}</th>
                  <th>{t.account.orders.amount}</th>
                  <th>{t.account.orders.status}</th>
                  <th>{t.account.orders.time}</th>
                  <th>{t.account.orders.action}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const canAdminRefund =
                    order.payment_status === 'paid' ||
                    order.payment_status === 'partially_refunded';
                  return (
                    <tr key={order.order_id}>
                      <td>
                        <div>
                          <code>{order.out_trade_no}</code>
                        </div>
                        <div className="muted">{order.provider}</div>
                      </td>
                      <td>
                        <div>
                          {order.order_kind === 'credit_pack'
                            ? t.admin.orders.creditPackTitle
                            : order.plan_code || order.order_kind}
                        </div>
                        <div className="muted">
                          {order.order_kind === 'credit_pack' && order.credit_units
                            ? `${formatCreditsUnits(order.credit_units)} ${t.account.credits.unitCredits}`
                            : order.order_kind}
                        </div>
                      </td>
                      <td>
                        <div>{order.email}</div>
                        {order.account_id && <div className="muted">{order.account_id}</div>}
                      </td>
                      <td>
                        <div>{formatMoney(order.amount_minor, order.currency)}</div>
                        {order.refunded_amount_minor > 0 && (
                          <div className="muted">
                            {t.account.orders.refundedAmountPrefix}{' '}
                            {formatMoney(order.refunded_amount_minor, order.currency)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-info">
                          {statusMap[order.payment_status] || order.payment_status}
                        </span>
                      </td>
                      <td>{formatDateTime(order.paid_at || order.created_at, locale)}</td>
                      <td>
                        {canAdminRefund ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => openRefundModal(order)}
                          >
                            {t.admin.orders.refundBtn}
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">{t.admin.orders.refundLedgerTitle}</h2>
        <div className="orders-table-wrap">
          <table className="orders-table">
            <thead>
              <tr>
                <th>{t.account.orders.orderNo}</th>
                <th>{t.account.orders.amount}</th>
                <th>{t.account.orders.status}</th>
                <th>{t.admin.orders.reasonLabel}</th>
                <th>{t.account.orders.time}</th>
              </tr>
            </thead>
            <tbody>
              {refunds.map((rf) => (
                <tr key={rf.id}>
                  <td>
                    <code>{rf.out_refund_no}</code>
                    <div className="muted">
                      {rf.provider} · {rf.initiated_by}
                    </div>
                  </td>
                  <td>
                    {formatMoney(rf.amount_minor, rf.currency)} ({rf.refund_kind})
                  </td>
                  <td>
                    <span className="badge badge-neutral">{rf.status}</span>
                  </td>
                  <td>{rf.reason || '—'}</td>
                  <td>{formatDateTime(rf.completed_at || rf.created_at, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOrder && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="modal-head">
              <h3>{t.admin.orders.modalTitle}</h3>
              <button
                type="button"
                className="modal-close"
                aria-label={t.account.refundModal.close}
                onClick={() => setModalOrder(null)}
              >
                ×
              </button>
            </div>

            {previewLoading ? (
              <p className="muted">{t.account.refundModal.loading}</p>
            ) : (
              <div className="stack-gap-sm">
                <div className="kv-list">
                  <div className="kv-row">
                    <span>{t.account.refundModal.orderNoLabel}</span>
                    <code>{modalOrder.out_trade_no}</code>
                  </div>
                  {preview && (
                    <>
                      <div className="kv-row">
                        <span>{t.account.refundModal.originalAmountLabel}</span>
                        <strong>
                          {formatMoney(preview.original_amount_minor, preview.currency)}
                        </strong>
                      </div>
                      <div className="kv-row">
                        <span>{t.account.refundModal.refundAmountLabel}</span>
                        <strong>
                          {formatMoney(preview.refund_amount_minor, preview.currency)} (
                          {preview.refund_kind})
                        </strong>
                      </div>
                      {(preview.consumed_credit_units ?? 0) > 0 && (
                        <div className="kv-row">
                          <span>{t.account.refundModal.consumedCreditsLabel}</span>
                          <span>
                            {t.account.refundModal.formatConsumedCredits(
                              formatCreditsUnits(preview.consumed_credit_units),
                              t.account.credits.unitCredits,
                              formatMoney(preview.consumed_credit_units ?? 0, preview.currency),
                            )}
                          </span>
                        </div>
                      )}
                      {modalOrder.order_kind === 'credit_pack' ? (
                        modalOrder.credit_units ? (
                          <div className="kv-row">
                            <span>{t.admin.orders.creditPackTitle}</span>
                            <span>
                              {formatCreditsUnits(modalOrder.credit_units)}{' '}
                              {t.account.credits.unitCredits}
                            </span>
                          </div>
                        ) : null
                      ) : (
                        <div className="kv-row">
                          <span>{t.account.refundModal.refundableDaysLabel}</span>
                          <span>
                            {preview.refundable_days} / {preview.deduct_days}{' '}
                            {t.account.refundModal.daysUnit}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {preview && !preview.eligible && (
                  <div className="alert alert-warning">{preview.message}</div>
                )}

                <label className="kv-row">
                  <input
                    type="checkbox"
                    checked={force}
                    onChange={(e) => setForce(e.target.checked)}
                  />
                  <span>{t.admin.orders.forceLabel}</span>
                </label>
                <label className="kv-row">
                  <input
                    type="checkbox"
                    checked={skipGateway}
                    onChange={(e) => setSkipGateway(e.target.checked)}
                  />
                  <span>{t.admin.orders.skipGatewayLabel}</span>
                </label>

                <div className="admin-form-grid">
                  <div className="field">
                    <label htmlFor="admin-refund-amount">{t.admin.orders.amountMinorLabel}</label>
                    <input
                      id="admin-refund-amount"
                      className="input"
                      type="number"
                      min={1}
                      value={amountMinorInput}
                      onChange={(e) => setAmountMinorInput(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="admin-refund-days">{t.admin.orders.deductDaysLabel}</label>
                    <input
                      id="admin-refund-days"
                      className="input"
                      type="number"
                      min={0}
                      value={deductDaysInput}
                      onChange={(e) => setDeductDaysInput(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="admin-refund-reason">{t.admin.orders.reasonLabel}</label>
                  <input
                    id="admin-refund-reason"
                    className="input"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t.admin.orders.reasonPlaceholder}
                  />
                </div>

                {previewError && <div className="alert alert-error">{previewError}</div>}

                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={previewLoading}
                    onClick={handleRecalculate}
                  >
                    {t.admin.orders.recalculateBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={submitting || (preview ? !preview.eligible && !force : false)}
                    onClick={() => void handleConfirmRefund()}
                  >
                    {submitting ? t.account.refundModal.submitting : t.admin.orders.confirmRefund}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
