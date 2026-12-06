import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  confirmBindEmailOtp,
  getAccountMe,
  getCheckoutConfig,
  getCreditsBalance,
  getCreditsLedger,
  getNotifyDeliveries,
  getNotifyTargets,
  getOrders,
  logout,
  mapErrorCodeToMessage,
  requestBindEmailOtp,
  unbindIdentity,
  wechatLoginUrl,
  type AccountMeResponse,
  type CreditLedgerEntry,
  type CreditsBalanceResponse,
  type NotifyDeliveryItem,
  type NotifyTargetsResponse,
  type OrderHistoryItem,
  type SubmitRefundResponse,
} from '../api';
import { CreditsSection } from '../components/CreditsSection';
import { NotifyTargetsSection } from '../components/NotifyTargetsSection';
import { PortalLayout } from '../components/PortalLayout';
import { RefundModal } from '../components/RefundModal';
import { zh } from '../i18n/zh';
import { formatBytes, formatCreditsUnits, formatDateTime, formatMoney } from '../utils/format';

function subscriptionStatusBadge(status?: string | null) {
  switch (status) {
    case 'active':
      return { label: zh.account.subscription.statusLabels.active, cls: 'badge-success' };
    case 'grace':
      return { label: zh.account.subscription.statusLabels.grace, cls: 'badge-warn' };
    case 'frozen':
      return { label: zh.account.subscription.statusLabels.frozen, cls: 'badge-danger' };
    case 'canceled':
      return { label: zh.account.subscription.statusLabels.canceled, cls: 'badge-neutral' };
    default:
      return { label: zh.account.subscription.statusLabels.none, cls: 'badge-neutral' };
  }
}

export function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const bindErrorParam = searchParams.get('bind_error');

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AccountMeResponse | null>(null);
  const [orders, setOrders] = useState<OrderHistoryItem[]>([]);
  const [creditsBalance, setCreditsBalance] = useState<CreditsBalanceResponse | null>(null);
  const [creditsLedger, setCreditsLedger] = useState<CreditLedgerEntry[]>([]);
  const [notifyTargets, setNotifyTargets] = useState<NotifyTargetsResponse | null>(null);
  const [notifyDeliveries, setNotifyDeliveries] = useState<NotifyDeliveryItem[]>([]);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [wechatEnabled, setWechatEnabled] = useState(true);

  const [alert, setAlert] = useState<{ kind: 'error' | 'success'; text: string } | null>(
    bindErrorParam
      ? { kind: 'error', text: mapErrorCodeToMessage(bindErrorParam) }
      : null,
  );

  // Bind email inline flow
  const [showBindEmail, setShowBindEmail] = useState(false);
  const [bindEmail, setBindEmail] = useState('');
  const [bindCode, setBindCode] = useState('');
  const [bindCooldown, setBindCooldown] = useState(0);
  const [sendingBindOtp, setSendingBindOtp] = useState(false);
  const [confirmingBind, setConfirmingBind] = useState(false);
  const [unbindingProvider, setUnbindingProvider] = useState<string | null>(null);
  const [refundingOrder, setRefundingOrder] = useState<OrderHistoryItem | null>(null);

  const loadAccount = useCallback(async () => {
    try {
      const [meData, ordersRes, cfgRes, balRes, ledgerRes, targetsRes, deliveriesRes] =
        await Promise.allSettled([
          getAccountMe(),
          getOrders(),
          getCheckoutConfig(),
          getCreditsBalance(),
          getCreditsLedger(20, 0),
          getNotifyTargets(),
          getNotifyDeliveries(20),
        ]);

      if (meData.status === 'rejected') {
        const err = meData.reason;
        if (err instanceof ApiError && err.status === 401) {
          navigate(`/login?next=${encodeURIComponent('/app/account')}`, { replace: true });
          return;
        }
        setAlert({
          kind: 'error',
          text: err instanceof ApiError ? err.message : zh.errors.unknown,
        });
        setLoading(false);
        return;
      }

      setMe(meData.value);
      if (ordersRes.status === 'fulfilled') {
        setOrders(ordersRes.value);
      }
      if (cfgRes.status === 'fulfilled' && cfgRes.value.wechat_login_enabled === false) {
        setWechatEnabled(false);
      }
      if (balRes.status === 'fulfilled') {
        setCreditsBalance(balRes.value);
      }
      if (ledgerRes.status === 'fulfilled') {
        setCreditsLedger(ledgerRes.value);
      }
      if (targetsRes.status === 'fulfilled') {
        setNotifyTargets(targetsRes.value);
      }
      if (deliveriesRes.status === 'fulfilled') {
        setNotifyDeliveries(deliveriesRes.value);
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  const refreshCredits = useCallback(async () => {
    setCreditsLoading(true);
    try {
      const [balRes, ledgerRes] = await Promise.allSettled([
        getCreditsBalance(),
        getCreditsLedger(20, 0),
      ]);
      if (balRes.status === 'fulfilled') setCreditsBalance(balRes.value);
      if (ledgerRes.status === 'fulfilled') setCreditsLedger(ledgerRes.value);
    } finally {
      setCreditsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    if (bindCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setBindCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bindCooldown]);

  function dismissAlert() {
    setAlert(null);
    if (bindErrorParam) {
      const next = new URLSearchParams(searchParams);
      next.delete('bind_error');
      setSearchParams(next, { replace: true });
    }
  }

  async function handleSignOut() {
    try {
      await logout();
    } catch {
      // Ignore transient error
    }
    navigate('/login', { replace: true });
  }

  async function handleSendBindOtp() {
    const trimmed = bindEmail.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setAlert({ kind: 'error', text: zh.errors.invalid_email });
      return;
    }
    setAlert(null);
    setSendingBindOtp(true);
    try {
      await requestBindEmailOtp(trimmed);
      setBindCooldown(60);
    } catch (err) {
      setAlert({
        kind: 'error',
        text: err instanceof ApiError ? err.message : zh.errors.unknown,
      });
    } finally {
      setSendingBindOtp(false);
    }
  }

  async function handleConfirmBindEmail(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = bindEmail.trim();
    const trimmedCode = bindCode.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAlert({ kind: 'error', text: zh.errors.invalid_email });
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setAlert({ kind: 'error', text: zh.errors.otp_invalid_or_expired });
      return;
    }
    setAlert(null);
    setConfirmingBind(true);
    try {
      await confirmBindEmailOtp(trimmedEmail, trimmedCode);
      setShowBindEmail(false);
      setBindEmail('');
      setBindCode('');
      setBindCooldown(0);
      setAlert({ kind: 'success', text: zh.account.identities.bindSuccess });
      await loadAccount();
    } catch (err) {
      setAlert({
        kind: 'error',
        text: err instanceof ApiError ? err.message : zh.errors.unknown,
      });
    } finally {
      setConfirmingBind(false);
    }
  }

  async function handleUnbind(provider: string) {
    setAlert(null);
    setUnbindingProvider(provider);
    try {
      await unbindIdentity(provider);
      setAlert({ kind: 'success', text: zh.account.identities.unbindSuccess });
      await loadAccount();
    } catch (err) {
      setAlert({
        kind: 'error',
        text: err instanceof ApiError ? err.message : zh.errors.unknown,
      });
    } finally {
      setUnbindingProvider(null);
    }
  }

  async function handleRefundCompleted(result: SubmitRefundResponse) {
    setRefundingOrder(null);
    setAlert({
      kind: 'success',
      text:
        result.status === 'processing'
          ? zh.account.orders.refundProcessingBanner
          : zh.account.orders.refundSuccessBanner,
    });
    await loadAccount();
  }

  const account = me?.account ?? null;
  const identities = me?.identities ?? [];
  const wechatIdentity = identities.find((i) => i.provider === 'wechat');
  const emailIdentity = identities.find((i) => i.provider === 'email');
  const canUnbind = identities.length > 1;
  const sub = me?.subscription ?? null;
  const subBadge = subscriptionStatusBadge(sub?.status);
  const licenses = me?.licenses ?? [];

  const quotaTotal = sub?.quota_bytes ?? me?.cloud_quota?.quota_bytes ?? 0;
  const quotaUsed = sub?.used_bytes ?? me?.cloud_quota?.used_bytes ?? 0;
  const quotaPercent =
    quotaTotal > 0 ? Math.min(100, Math.round((quotaUsed / quotaTotal) * 100)) : 0;

  return (
    <PortalLayout
      account={account}
      isAdmin={Boolean(me?.is_admin)}
      onLoggedOut={() => setMe(null)}
    >
      <div className="wrap">
        <div className="page-head">
          <p className="kicker">{zh.account.kicker}</p>
          <h1>{zh.account.title}</h1>
        </div>

        {alert && (
          <div
            className={`alert ${alert.kind === 'error' ? 'alert-error' : 'alert-success'}`}
            role="alert"
          >
            <span>{alert.text}</span>
            <button
              type="button"
              className="alert-close"
              aria-label="关闭提示"
              onClick={dismissAlert}
            >
              ×
            </button>
          </div>
        )}

        {loading ? (
          <div className="card">
            <p className="card-desc">{zh.account.loading}</p>
          </div>
        ) : account ? (
          <div className="account-grid">
            <div className="account-top-grid">
              {/* 1. 账号资料 */}
              <section className="card" aria-label={zh.account.profile.title}>
                <div className="profile-row">
                  <div className="avatar-circle">
                    {account.avatar_url ? (
                      <img src={account.avatar_url} alt={account.display_name} />
                    ) : (
                      (account.display_name || '泽').slice(0, 1)
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <h2 className="card-title">
                      {account.display_name || zh.account.profile.defaultName}
                    </h2>
                    <p className="card-desc">{zh.account.profile.title}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
                    {zh.account.signOut}
                  </button>
                </div>

                <div className="kv-list">
                  <div className="kv-item">
                    <span className="kv-label">{zh.account.profile.accountId}</span>
                    <span className="kv-value mono">{account.id}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{zh.account.profile.primaryEmail}</span>
                    <span className="kv-value">
                      {account.primary_email || zh.account.profile.noEmail}
                    </span>
                  </div>
                </div>
              </section>

              {/* 2. 登录方式与绑定 */}
              <section className="card" aria-label={zh.account.identities.title}>
                <h2 className="card-title">{zh.account.identities.title}</h2>
                <p className="card-desc" style={{ marginBottom: 14 }}>
                  {zh.account.identities.subtitle}
                </p>

                <div className="form-stack">
                  {/* 微信身份 */}
                  <div className="identity-row">
                    <div>
                      <strong>{zh.account.identities.wechat}</strong>
                      <div className="field-hint">
                        {wechatIdentity
                          ? `${zh.account.identities.bound}${
                              wechatIdentity.display_label
                                ? ` · ${wechatIdentity.display_label}`
                                : ''
                            }`
                          : zh.account.identities.unbound}
                      </div>
                    </div>
                    {wechatIdentity ? (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        disabled={!canUnbind || unbindingProvider === 'wechat'}
                        title={!canUnbind ? zh.account.identities.lastIdentityTip : undefined}
                        onClick={() => handleUnbind('wechat')}
                      >
                        {unbindingProvider === 'wechat'
                          ? zh.account.identities.unbinding
                          : zh.account.identities.unbind}
                      </button>
                    ) : wechatEnabled ? (
                      <a
                        className="btn btn-ghost btn-sm"
                        href={wechatLoginUrl('/app/account', 'bind')}
                      >
                        {zh.account.identities.bindWechat}
                      </a>
                    ) : (
                      <button type="button" className="btn btn-ghost btn-sm" disabled>
                        {zh.account.identities.wechatUnavailable}
                      </button>
                    )}
                  </div>

                  {/* 邮箱身份 */}
                  <div className="identity-row">
                    <div>
                      <strong>{zh.account.identities.email}</strong>
                      <div className="field-hint">
                        {emailIdentity
                          ? emailIdentity.display_label || account.primary_email || zh.account.identities.bound
                          : zh.account.identities.unbound}
                      </div>
                    </div>
                    {emailIdentity ? (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        disabled={!canUnbind || unbindingProvider === 'email'}
                        title={!canUnbind ? zh.account.identities.lastIdentityTip : undefined}
                        onClick={() => handleUnbind('email')}
                      >
                        {unbindingProvider === 'email'
                          ? zh.account.identities.unbinding
                          : zh.account.identities.unbind}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setShowBindEmail((v) => !v)}
                      >
                        {zh.account.identities.bindEmail}
                      </button>
                    )}
                  </div>

                  {!emailIdentity && showBindEmail && (
                    <form
                      className="form-stack"
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        border: '1px solid var(--line)',
                        background: 'var(--paper)',
                      }}
                      onSubmit={handleConfirmBindEmail}
                    >
                      <div>
                        <strong style={{ fontSize: 14 }}>
                          {zh.account.identities.bindEmailTitle}
                        </strong>
                        <p className="field-hint" style={{ marginTop: 4 }}>
                          {zh.account.identities.bindEmailHint}
                        </p>
                      </div>
                      <div className="input-row">
                        <input
                          className="input"
                          type="email"
                          placeholder={zh.login.emailPlaceholder}
                          value={bindEmail}
                          onChange={(e) => setBindEmail(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={sendingBindOtp || bindCooldown > 0}
                          onClick={handleSendBindOtp}
                        >
                          {sendingBindOtp
                            ? zh.login.sendingOtp
                            : bindCooldown > 0
                              ? zh.login.resendAfter(bindCooldown)
                              : zh.account.identities.sendCode}
                        </button>
                      </div>
                      <div className="input-row">
                        <input
                          className="input mono"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder={zh.login.otpPlaceholder}
                          value={bindCode}
                          onChange={(e) =>
                            setBindCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          required
                        />
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={confirmingBind}
                        >
                          {zh.account.identities.confirmBind}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setShowBindEmail(false)}
                        >
                          {zh.account.identities.cancel}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>
            </div>

            {/* 3. 云同步订阅 */}
            <section className="card" aria-label={zh.account.subscription.title}>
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 className="card-title" style={{ marginBottom: 0 }}>
                    {zh.account.subscription.title}
                  </h2>
                  <span className={`badge ${subBadge.cls}`}>{subBadge.label}</span>
                </div>
                <Link to="/pricing" className="btn btn-primary btn-sm">
                  {sub
                    ? zh.account.subscription.renewCta
                    : zh.account.subscription.subscribeCta}
                </Link>
              </div>

              {sub ? (
                <div className="form-stack">
                  <div className="kv-list" style={{ marginTop: 0 }}>
                    <div className="kv-item">
                      <span className="kv-label">{zh.account.subscription.planLabel}</span>
                      <span className="kv-value">{sub.plan_title || sub.plan_code}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{zh.account.subscription.expiresAt}</span>
                      <span className="kv-value">{formatDateTime(sub.expires_at)}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{zh.account.subscription.graceUntil}</span>
                      <span className="kv-value">{formatDateTime(sub.grace_until)}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{zh.account.subscription.quotaLabel}</span>
                      <span className="kv-value">
                        {me?.cloud_quota?.used_bytes !== undefined || sub.used_bytes !== undefined
                          ? `${formatBytes(quotaUsed)} / ${formatBytes(quotaTotal)}`
                          : formatBytes(quotaTotal)}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{zh.account.subscription.devicesLabel}</span>
                      <span className="kv-value">
                        {sub.max_sync_devices ?? me?.cloud_quota?.max_sync_devices ?? 10}{' '}
                        {zh.account.subscription.devicesUnit}
                      </span>
                    </div>
                  </div>
                  {quotaTotal > 0 && (
                    <div className="quota-bar" aria-label="云端空间使用进度">
                      <div className="quota-fill" style={{ width: `${quotaPercent}%` }} />
                    </div>
                  )}
                </div>
              ) : (
                <p className="card-desc">{zh.account.subscription.noneDesc}</p>
              )}

              <p className="field-hint" style={{ marginTop: 12 }}>
                {zh.account.subscription.policyNote}
              </p>
            </section>

            {/* 4. 泽录积分 */}
            <CreditsSection
              balance={creditsBalance}
              ledger={creditsLedger}
              loading={creditsLoading}
              onRefresh={() => void refreshCredits()}
            />

            {/* 5. 提醒目标与投递回执 */}
            <NotifyTargetsSection
              data={notifyTargets}
              deliveries={notifyDeliveries}
              onChanged={loadAccount}
              onAlert={setAlert}
            />

            {/* 6. 我的买断授权 */}
            <section className="card" aria-label={zh.account.licenses.title}>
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
                <h2 className="card-title" style={{ marginBottom: 0 }}>
                  {zh.account.licenses.title}
                </h2>
                <Link to="/pricing" className="btn btn-ghost btn-sm">
                  {zh.account.licenses.buyMore}
                </Link>
              </div>

              {licenses.length === 0 ? (
                <p className="card-desc">{zh.account.licenses.empty}</p>
              ) : (
                <div className="license-list">
                  {licenses.map((lic) => (
                    <div key={lic.license_id} className="license-item">
                      <div>
                        <div className="mono" style={{ fontWeight: 700 }}>
                          {lic.key_hint || lic.license_id}
                        </div>
                        <div className="field-hint">
                          {zh.account.licenses.devices}：{lic.active_devices} / {lic.max_devices}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          lic.status === 'active' ? 'badge-success' : 'badge-danger'
                        }`}
                      >
                        {lic.status === 'active'
                          ? zh.account.licenses.statusActive
                          : lic.status === 'refunded'
                            ? zh.account.licenses.statusRefunded
                            : zh.account.licenses.statusRevoked}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <p className="field-hint" style={{ marginTop: 12 }}>
                {zh.account.licenses.activateTip}
              </p>
            </section>

            {/* 5. 历史订单 */}
            <section className="card" aria-label={zh.account.orders.title}>
              <h2 className="card-title" style={{ marginBottom: 12 }}>
                {zh.account.orders.title}
              </h2>
              {orders.length === 0 ? (
                <p className="card-desc">{zh.account.orders.empty}</p>
              ) : (
                <div className="table-wrap">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>{zh.account.orders.orderNo}</th>
                        <th>{zh.account.orders.plan}</th>
                        <th>{zh.account.orders.provider}</th>
                        <th>{zh.account.orders.amount}</th>
                        <th>{zh.account.orders.status}</th>
                        <th>{zh.account.orders.time}</th>
                        <th>{zh.account.orders.action}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((ord) => (
                        <tr key={ord.order_id || ord.out_trade_no}>
                          <td className="mono">{ord.out_trade_no}</td>
                          <td>
                            {ord.order_kind === 'credit_pack'
                              ? `${zh.admin.orders.creditPackTitle}${
                                  ord.credit_units
                                    ? `（${formatCreditsUnits(ord.credit_units)} ${zh.account.credits.unitCredits}）`
                                    : ''
                                }`
                              : ord.plan_title || ord.plan_code || ord.order_kind || 'Zeru Pro'}
                          </td>
                          <td>{zh.pricing.checkout.providers[ord.provider] ?? ord.provider}</td>
                          <td>
                            <div>{formatMoney(ord.amount_minor, ord.currency)}</div>
                            {(ord.refunded_amount_minor ?? 0) > 0 && (
                              <div className="field-hint" style={{ fontSize: 11.5 }}>
                                {zh.account.orders.refundedAmountPrefix}{' '}
                                {formatMoney(ord.refunded_amount_minor ?? 0, ord.currency)}
                              </div>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                ord.payment_status === 'paid'
                                  ? 'badge-success'
                                  : ord.payment_status === 'refunded' ||
                                      ord.payment_status === 'partially_refunded' ||
                                      ord.payment_status === 'refunding'
                                    ? 'badge-warn'
                                    : 'badge-neutral'
                              }`}
                            >
                              {zh.account.orders.statusMap[ord.payment_status] ??
                                ord.payment_status}
                            </span>
                          </td>
                          <td>{formatDateTime(ord.paid_at || ord.created_at)}</td>
                          <td>
                            {ord.can_self_refund ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setRefundingOrder(ord)}
                              >
                                {zh.account.orders.applyRefund}
                              </button>
                            ) : (
                              <span className="field-hint">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </div>

      {refundingOrder && (
        <RefundModal
          order={refundingOrder}
          onClose={() => setRefundingOrder(null)}
          onCompleted={(result) => {
            void handleRefundCompleted(result);
          }}
        />
      )}
    </PortalLayout>
  );
}
