import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ApiError,
  createOrder,
  getOrderStatus,
  type AccountProfile,
  type CheckoutPlan,
  type CreateOrderResponse,
  type OrderStatusResponse,
} from '../api';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/format';

interface CheckoutModalProps {
  plan: CheckoutPlan;
  providers: string[];
  account: AccountProfile | null;
  onClose: () => void;
  onOrderPaid?: () => void;
}

export function CheckoutModal({
  plan,
  providers,
  account,
  onClose,
  onOrderPaid,
}: CheckoutModalProps) {
  const { t } = useI18n();
  const isSubscription = plan.kind === 'cloud_subscription';
  const isCreditPack = plan.kind === 'credit_pack';
  const requiresLogin = (isSubscription || isCreditPack) && !account;

  const [selectedProvider, setSelectedProvider] = useState<string>(providers[0] ?? '');
  const [email, setEmail] = useState<string>(account?.primary_email ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [order, setOrder] = useState<CreateOrderResponse | null>(null);
  const [orderStatus, setOrderStatus] = useState<OrderStatusResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProvider && providers.length > 0) {
      setSelectedProvider(providers[0]);
    }
  }, [providers, selectedProvider]);

  // Generate QR code image whenever order.qr_code changes
  useEffect(() => {
    let active = true;
    const qrText = order?.qr_code;
    if (!qrText) {
      setQrDataUrl(null);
      return;
    }
    Promise.resolve(QRCode.toDataURL(qrText, { width: 220, margin: 2 }))
      .then((url) => {
        if (active && typeof url === 'string') setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [order?.qr_code]);

  // Poll order status every 2 seconds while pending
  useEffect(() => {
    if (!order) return;
    if (
      orderStatus?.payment_status === 'paid' ||
      orderStatus?.payment_status === 'refunded' ||
      orderStatus?.payment_status === 'expired'
    ) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const statusRes = await getOrderStatus(order.out_trade_no, order.status_token);
        if (cancelled) return;
        setOrderStatus(statusRes);
        if (statusRes.payment_status === 'paid') {
          onOrderPaid?.();
        }
      } catch {
        // Keep polling gracefully on transient error
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [order, orderStatus?.payment_status, onOrderPaid]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedProvider) {
      setErrorMsg(t.errors.unsupported_provider);
      return;
    }
    const trimmedEmail = email.trim();
    if (!isSubscription && !isCreditPack && !account && (!trimmedEmail || !trimmedEmail.includes('@'))) {
      setErrorMsg(t.errors.invalid_email);
      return;
    }
    if (trimmedEmail && !trimmedEmail.includes('@')) {
      setErrorMsg(t.errors.invalid_email);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const created = await createOrder({
        provider: selectedProvider,
        plan_code: plan.plan_code,
        credits: isCreditPack ? plan.credits : undefined,
        email: !isCreditPack && trimmedEmail ? trimmedEmail : undefined,
        return_url: `${window.location.origin}/app/account`,
      });
      setOrder(created);
      setOrderStatus({
        order_id: created.order_id,
        out_trade_no: created.out_trade_no,
        provider: created.provider,
        payment_status: 'pending',
        amount_minor: created.amount_minor,
        currency: created.currency,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setSubmitting(false);
    }
  }

  const paymentStatus = orderStatus?.payment_status ?? 'pending';
  const showQr = Boolean(order?.qr_code);
  const showRedirect = Boolean(order?.pay_url) && order?.mode === 'redirect';
  const providerLabels = t.pricing.checkout.providers as Record<string, string>;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
      <div className="modal-panel">
        <div className="modal-head">
          <h2 id="checkout-title">{t.pricing.checkout.title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {t.pricing.checkout.close}
          </button>
        </div>

        <div className="kv-list" style={{ marginTop: 0 }}>
          <div className="kv-item">
            <span className="kv-label">{t.pricing.checkout.selectedPlan}</span>
            <span className="kv-value">{plan.title}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">{t.pricing.checkout.amountLabel}</span>
            <span className="kv-value" style={{ fontSize: 18 }}>
              {formatMoney(order?.amount_minor ?? plan.amount_minor, order?.currency ?? plan.currency)}
            </span>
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

        {requiresLogin ? (
          <div className="alert alert-warn" style={{ flexDirection: 'column', marginBottom: 0 }}>
            <div>
              <strong>{t.pricing.checkout.loginRequiredTitle}</strong>
              <p style={{ marginTop: 4 }}>
                {isCreditPack
                  ? t.pricing.checkout.loginRequiredCreditsDesc
                  : t.pricing.checkout.loginRequiredDesc}
              </p>
            </div>
            <Link
              className="btn btn-primary btn-block"
              to={`/login?next=${encodeURIComponent(
                isCreditPack
                  ? `/app/pricing?plan=credit_pack&credits=${plan.credits ?? 100}`
                  : `/app/pricing?plan=${plan.plan_code}`,
              )}`}
            >
              {t.pricing.checkout.goToLogin}
            </Link>
          </div>
        ) : !order ? (
          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="field">
              <label>{t.pricing.checkout.providerLabel}</label>
              {providers.length === 0 ? (
                <p className="field-hint" style={{ color: 'var(--warn-ink)' }}>
                  {t.pricing.checkout.noProviders}
                </p>
              ) : (
                <div className="provider-grid">
                  {providers.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`provider-btn${selectedProvider === p ? ' selected' : ''}`}
                      onClick={() => setSelectedProvider(p)}
                    >
                      {providerLabels[p] ?? p}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isSubscription && !isCreditPack && (
              <div className="field">
                <label htmlFor="checkout-email">{t.pricing.checkout.emailLabel}</label>
                <input
                  id="checkout-email"
                  className="input"
                  type="email"
                  placeholder={t.login.emailPlaceholder}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required={!account}
                />
                <span className="field-hint">
                  {account
                    ? t.pricing.checkout.emailOptionalHint
                    : t.pricing.checkout.emailRequiredHint}
                </span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting || providers.length === 0}
            >
              {submitting ? t.pricing.checkout.creatingOrder : t.pricing.checkout.submitOrder}
            </button>
          </form>
        ) : paymentStatus === 'paid' ? (
          <div className="form-stack">
            <div className="alert alert-success" style={{ flexDirection: 'column', marginBottom: 0 }}>
              <strong>{t.pricing.checkout.paidTitle}</strong>
              <p style={{ marginTop: 4 }}>
                {isSubscription
                  ? t.pricing.checkout.paidCloudDesc
                  : isCreditPack
                    ? t.pricing.checkout.paidCreditPackDesc
                    : t.pricing.checkout.paidPerpetualDesc}
              </p>
            </div>
            <div className="kv-item">
              <span className="kv-label">{t.pricing.checkout.orderNoLabel}</span>
              <span className="kv-value mono">{order.out_trade_no}</span>
            </div>
            {account ? (
              <Link to="/account" className="btn btn-primary btn-block" onClick={onClose}>
                {t.pricing.checkout.goAccount}
              </Link>
            ) : (
              <button type="button" className="btn btn-primary btn-block" onClick={onClose}>
                {t.pricing.checkout.continueBrowsing}
              </button>
            )}
          </div>
        ) : paymentStatus === 'refunded' ? (
          <div className="alert alert-warn" style={{ marginBottom: 0 }}>
            <span>{t.pricing.checkout.refundedNotice}</span>
          </div>
        ) : paymentStatus === 'expired' ? (
          <div className="alert alert-error" style={{ marginBottom: 0 }}>
            <span>{t.pricing.checkout.expiredNotice}</span>
          </div>
        ) : (
          <div className="form-stack">
            <div className="kv-item">
              <span className="kv-label">{t.pricing.checkout.orderNoLabel}</span>
              <span className="kv-value mono">{order.out_trade_no}</span>
            </div>

            {showQr && (
              <div className="qr-box">
                <p className="card-desc">{t.pricing.checkout.qrHint}</p>
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={t.pricing.checkout.qrAlt} />
                ) : (
                  <p className="mono">{order.qr_code}</p>
                )}
              </div>
            )}

            {(showRedirect || (!showQr && order.pay_url)) && order.pay_url && (
              <>
                <p className="card-desc">{t.pricing.checkout.redirectHint}</p>
                <a
                  className="btn btn-primary btn-block"
                  href={order.pay_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.pricing.checkout.openPayUrl}
                </a>
              </>
            )}

            <p className="field-hint" style={{ textAlign: 'center' }}>
              {t.pricing.checkout.pollingStatus}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
