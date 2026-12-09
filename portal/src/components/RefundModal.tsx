import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  getOrderRefundPreview,
  submitOrderRefund,
  type OrderHistoryItem,
  type RefundPreviewResponse,
  type SubmitRefundResponse,
} from '../api';
import { useI18n } from '../i18n';
import { formatCreditsUnits, formatDateTime, formatMoney } from '../utils/format';

interface RefundModalProps {
  order: OrderHistoryItem;
  onClose: () => void;
  onCompleted: (result: SubmitRefundResponse) => void;
}

export function RefundModal({ order, onClose, onCompleted }: RefundModalProps) {
  const { locale, t, site } = useI18n();
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<RefundPreviewResponse | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    getOrderRefundPreview(order.out_trade_no)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [order.out_trade_no, t.errors.unknown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!preview?.eligible) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await submitOrderRefund(order.out_trade_no, reason);
      onCompleted(result);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSubmitting(false);
    }
  }

  const m = t.account.refundModal;
  const orderKind = preview?.order_kind ?? order.order_kind;
  const planTitle =
    orderKind === 'credit_pack'
      ? t.account.orders.creditPackTitle
      : order.plan_title || order.plan_code || order.order_kind || 'Zeru Pro';
  const isSubscription = orderKind === 'cloud_subscription';
  const isCreditPack = orderKind === 'credit_pack';
  const consumedCreditUnits = preview?.consumed_credit_units ?? 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="refund-title">
      <div className="modal-panel">
        <div className="modal-head">
          <h2 id="refund-title">{m.title}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={submitting}
          >
            {m.close}
          </button>
        </div>

        <div className="kv-list" style={{ marginTop: 0 }}>
          <div className="kv-item">
            <span className="kv-label">{m.orderNoLabel}</span>
            <span className="kv-value mono">{order.out_trade_no}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">{m.planLabel}</span>
            <span className="kv-value">{planTitle}</span>
          </div>
        </div>

        {errorMsg && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 0 }}>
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

        {loading ? (
          <p className="card-desc">{m.loading}</p>
        ) : preview ? (
          preview.eligible ? (
            <form className="form-stack" onSubmit={handleSubmit}>
              <div className="kv-list" style={{ marginTop: 0 }}>
                <div className="kv-item">
                  <span className="kv-label">{m.refundKindLabel}</span>
                  <span className="kv-value">
                    {preview.refund_kind === 'full' ? m.refundKindFull : m.refundKindProrated}
                    {preview.is_cooling_off && (
                      <span className="badge badge-success" style={{ marginLeft: 8 }}>
                        {site.edition === 'global' ? m.fullOrderTag : m.coolingOffTag}
                      </span>
                    )}
                    {!preview.is_cooling_off && preview.is_future_period && (
                      <span className="badge badge-accent" style={{ marginLeft: 8 }}>
                        {m.futurePeriodTag}
                      </span>
                    )}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">{m.originalAmountLabel}</span>
                  <span className="kv-value">
                    {formatMoney(preview.original_amount_minor, preview.currency)}
                  </span>
                </div>
                {preview.already_refunded_minor > 0 && (
                  <div className="kv-item">
                    <span className="kv-label">{m.alreadyRefundedLabel}</span>
                    <span className="kv-value">
                      {formatMoney(preview.already_refunded_minor, preview.currency)}
                    </span>
                  </div>
                )}
                <div className="kv-item">
                  <span className="kv-label">{m.refundAmountLabel}</span>
                  <span className="kv-value" style={{ fontSize: 18, color: 'var(--accent-ink)' }}>
                    {formatMoney(preview.refund_amount_minor, preview.currency)}
                  </span>
                </div>
                {isSubscription && consumedCreditUnits > 0 && (
                  <div className="kv-item">
                    <span className="kv-label">{m.consumedCreditsLabel}</span>
                    <span className="kv-value">
                      {m.formatConsumedCredits(
                        formatCreditsUnits(consumedCreditUnits),
                        t.account.credits.unitCredits,
                        formatMoney(consumedCreditUnits, preview.currency),
                      )}
                    </span>
                  </div>
                )}
                {isSubscription && preview.total_days > 0 && (
                  <>
                    <div className="kv-item">
                      <span className="kv-label">{m.usedDaysLabel}</span>
                      <span className="kv-value">
                        {preview.used_days} / {preview.total_days} {m.daysUnit}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{m.refundableDaysLabel}</span>
                      <span className="kv-value">
                        {preview.refundable_days} {m.daysUnit} / -{preview.deduct_days} {m.daysUnit}
                      </span>
                    </div>
                    {preview.projected_subscription_status === 'active' &&
                      preview.projected_subscription_expires_at && (
                        <div className="kv-item">
                          <span className="kv-label">{m.projectedExpiryLabel}</span>
                          <span className="kv-value">
                            {formatDateTime(preview.projected_subscription_expires_at, locale)}
                          </span>
                        </div>
                      )}
                  </>
                )}
              </div>

              <p className="field-hint">
                {isSubscription
                  ? preview.projected_subscription_status === 'frozen'
                    ? m.projectedFrozenNote
                    : preview.message
                  : isCreditPack
                    ? m.creditPackImpactNote
                    : m.perpetualImpactNote}
              </p>

              <div className="field">
                <label htmlFor="refund-reason">{m.reasonLabel}</label>
                <input
                  id="refund-reason"
                  className="input"
                  type="text"
                  maxLength={120}
                  placeholder={m.reasonPlaceholder}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={onClose}
                  disabled={submitting}
                >
                  {m.cancelCta}
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? m.submitting : m.confirmCta}
                </button>
              </div>
            </form>
          ) : (
            <div className="form-stack">
              <div className="alert alert-warn" style={{ flexDirection: 'column', marginBottom: 0 }}>
                <strong>{m.ineligibleTitle}</strong>
                <p style={{ marginTop: 4 }}>{preview.message}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
                {m.close}
              </button>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
