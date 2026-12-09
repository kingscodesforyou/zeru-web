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
  type CheckoutConfigResponse,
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
import { useI18n } from '../i18n';
import type { ZhDictionary } from '../i18n/zh';
import { BUILD_IS_GLOBAL } from '../siteConfig';
import { commandPath } from '../utils/commandLink';
import { formatBytes, formatCreditsUnits, formatDateTime, formatMoney } from '../utils/format';

function subscriptionStatusBadge(
  status: string | null | undefined,
  labels: ZhDictionary['account']['subscription']['statusLabels'],
) {
  switch (status) {
    case 'active':
      return { label: labels.active, cls: 'badge-success' };
    case 'grace':
      return { label: labels.grace, cls: 'badge-warn' };
    case 'frozen':
      return { label: labels.frozen, cls: 'badge-danger' };
    case 'canceled':
      return { label: labels.canceled, cls: 'badge-neutral' };
    default:
      return { label: labels.none, cls: 'badge-neutral' };
  }
}

export function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale, t, site } = useI18n();

  const bindErrorParam = searchParams.get('bind_error');

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AccountMeResponse | null>(null);
  const [orders, setOrders] = useState<OrderHistoryItem[]>([]);
  const [checkoutConfig, setCheckoutConfig] = useState<CheckoutConfigResponse | null>(null);
  const [creditsBalance, setCreditsBalance] = useState<CreditsBalanceResponse | null>(null);
  const [creditsLedger, setCreditsLedger] = useState<CreditLedgerEntry[]>([]);
  const [notifyTargets, setNotifyTargets] = useState<NotifyTargetsResponse | null>(null);
  const [notifyDeliveries, setNotifyDeliveries] = useState<NotifyDeliveryItem[]>([]);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [wechatEnabled, setWechatEnabled] = useState(site.wechatEnabled);

  const [alert, setAlert] = useState<{ kind: 'error' | 'success'; text: string } | null>(
    bindErrorParam
      ? { kind: 'error', text: mapErrorCodeToMessage(bindErrorParam, null, locale) }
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
          text: err instanceof ApiError ? err.message : t.errors.unknown,
        });
        setLoading(false);
        return;
      }

      setMe(meData.value);
      if (ordersRes.status === 'fulfilled') {
        setOrders(ordersRes.value);
      }
      if (cfgRes.status === 'fulfilled') {
        setCheckoutConfig(cfgRes.value);
        if (cfgRes.value.wechat_login_enabled === false || cfgRes.value.edition === 'global') {
          setWechatEnabled(false);
        }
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
  }, [navigate, t.errors.unknown]);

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
      setAlert({ kind: 'error', text: t.errors.invalid_email });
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
        text: err instanceof ApiError ? err.message : t.errors.unknown,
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
      setAlert({ kind: 'error', text: t.errors.invalid_email });
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setAlert({ kind: 'error', text: t.errors.otp_invalid_or_expired });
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
      setAlert({ kind: 'success', text: t.account.identities.bindSuccess });
      await loadAccount();
    } catch (err) {
      setAlert({
        kind: 'error',
        text: err instanceof ApiError ? err.message : t.errors.unknown,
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
      setAlert({ kind: 'success', text: t.account.identities.unbindSuccess });
      await loadAccount();
    } catch (err) {
      setAlert({
        kind: 'error',
        text: err instanceof ApiError ? err.message : t.errors.unknown,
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
          ? t.account.orders.refundProcessingBanner
          : t.account.orders.refundSuccessBanner,
    });
    await loadAccount();
  }

  const account = me?.account ?? null;
  const identities = me?.identities ?? [];
  const wechatIdentity = identities.find((i) => i.provider === 'wechat');
  const emailIdentity = identities.find((i) => i.provider === 'email');
  const canUnbind = identities.length > 1;
  const sub = me?.subscription ?? null;
  const subBadge = subscriptionStatusBadge(sub?.status, t.account.subscription.statusLabels);
  const subIsTrial = Boolean(sub && (sub.plan_code === 'cloud_trial' || sub.is_trial));
  const subTrialExpired = subIsTrial && sub?.status === 'frozen';
  const licenses = me?.licenses ?? [];
  const hasTrialLicense = licenses.some((lic) => lic.license_type === 'trial');
  const trialAvailable = checkoutConfig?.trial_enabled !== false;
  const showProTrialEntry =
    trialAvailable && licenses.length === 0 && me?.trial_summary?.pro_eligible !== false;
  const showSubTrialEntry =
    trialAvailable && !sub && me?.trial_summary?.subscription_eligible !== false;

  const showWechatIdentityRow =
    !BUILD_IS_GLOBAL &&
    ((site.wechatEnabled && checkoutConfig?.edition !== 'global') || Boolean(wechatIdentity));
  const enabledNotifyChannels =
    notifyTargets?.enabled_notify_channels ?? checkoutConfig?.enabled_notify_channels;
  const smsEnabled = !BUILD_IS_GLOBAL
    ? enabledNotifyChannels
      ? enabledNotifyChannels.includes('sms')
      : site.smsEnabled
    : false;

  const quotaTotal = sub?.quota_bytes ?? me?.cloud_quota?.quota_bytes ?? 0;
  const quotaUsed = sub?.used_bytes ?? me?.cloud_quota?.used_bytes ?? 0;
  const quotaPercent =
    quotaTotal > 0 ? Math.min(100, Math.round((quotaUsed / quotaTotal) * 100)) : 0;

  const providerLabels = t.pricing.checkout.providers as Record<string, string>;
  const orderStatusMap = t.account.orders.statusMap as Record<string, string>;

  return (
    <PortalLayout
      account={account}
      isAdmin={Boolean(me?.is_admin)}
      onLoggedOut={() => setMe(null)}
    >
      <div className="wrap">
        <div className="page-head">
          <p className="kicker">{t.account.kicker}</p>
          <h1>{t.account.title}</h1>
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
              aria-label={t.common.closeAlert}
              onClick={dismissAlert}
            >
              ×
            </button>
          </div>
        )}

        {loading ? (
          <div className="card">
            <p className="card-desc">{t.account.loading}</p>
          </div>
        ) : account ? (
          <div className="account-grid">
            <div className="account-top-grid">
              {/* 1. Profile */}
              <section className="card" aria-label={t.account.profile.title}>
                <div className="profile-row">
                  <div className="avatar-circle">
                    {account.avatar_url ? (
                      <img src={account.avatar_url} alt={account.display_name} />
                    ) : (
                      (account.display_name || t.brand.avatarFallback).slice(0, 1)
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <h2 className="card-title">
                      {account.display_name || t.account.profile.defaultName}
                    </h2>
                    <p className="card-desc">{t.account.profile.title}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
                    {t.account.signOut}
                  </button>
                </div>

                <div className="kv-list">
                  <div className="kv-item">
                    <span className="kv-label">{t.account.profile.accountId}</span>
                    <span className="kv-value mono">{account.id}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t.account.profile.primaryEmail}</span>
                    <span className="kv-value">
                      {account.primary_email || t.account.profile.noEmail}
                    </span>
                  </div>
                </div>
              </section>

              {/* 2. Sign-in methods */}
              <section className="card" aria-label={t.account.identities.title}>
                <h2 className="card-title">{t.account.identities.title}</h2>
                <p className="card-desc" style={{ marginBottom: 14 }}>
                  {showWechatIdentityRow
                    ? t.account.identities.subtitle
                    : t.account.identities.subtitleEmailOnly}
                </p>

                <div className="form-stack">
                  {showWechatIdentityRow && (
                    <div className="identity-row">
                      <div>
                        <strong>{t.account.identities.wechat}</strong>
                        <div className="field-hint">
                          {wechatIdentity
                            ? `${t.account.identities.bound}${
                                wechatIdentity.display_label
                                  ? ` · ${wechatIdentity.display_label}`
                                  : ''
                              }`
                            : t.account.identities.unbound}
                        </div>
                      </div>
                      {wechatIdentity ? (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          disabled={!canUnbind || unbindingProvider === 'wechat'}
                          title={!canUnbind ? t.account.identities.lastIdentityTip : undefined}
                          onClick={() => handleUnbind('wechat')}
                        >
                          {unbindingProvider === 'wechat'
                            ? t.account.identities.unbinding
                            : t.account.identities.unbind}
                        </button>
                      ) : wechatEnabled ? (
                        <a
                          className="btn btn-ghost btn-sm"
                          href={wechatLoginUrl('/app/account', 'bind')}
                        >
                          {t.account.identities.bindWechat}
                        </a>
                      ) : (
                        <button type="button" className="btn btn-ghost btn-sm" disabled>
                          {t.account.identities.wechatUnavailable}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Email identity */}
                  <div className="identity-row">
                    <div>
                      <strong>{t.account.identities.email}</strong>
                      <div className="field-hint">
                        {emailIdentity
                          ? emailIdentity.display_label ||
                            account.primary_email ||
                            t.account.identities.bound
                          : t.account.identities.unbound}
                      </div>
                    </div>
                    {emailIdentity ? (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        disabled={!canUnbind || unbindingProvider === 'email'}
                        title={!canUnbind ? t.account.identities.lastIdentityTip : undefined}
                        onClick={() => handleUnbind('email')}
                      >
                        {unbindingProvider === 'email'
                          ? t.account.identities.unbinding
                          : t.account.identities.unbind}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setShowBindEmail((v) => !v)}
                      >
                        {t.account.identities.bindEmail}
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
                          {t.account.identities.bindEmailTitle}
                        </strong>
                        <p className="field-hint" style={{ marginTop: 4 }}>
                          {t.account.identities.bindEmailHint}
                        </p>
                      </div>
                      <div className="input-row">
                        <input
                          className="input"
                          type="email"
                          placeholder={t.login.emailPlaceholder}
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
                            ? t.login.sendingOtp
                            : bindCooldown > 0
                              ? t.login.resendAfter(bindCooldown)
                              : t.account.identities.sendCode}
                        </button>
                      </div>
                      <div className="input-row">
                        <input
                          className="input mono"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder={t.login.otpPlaceholder}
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
                          {t.account.identities.confirmBind}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setShowBindEmail(false)}
                        >
                          {t.account.identities.cancel}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>
            </div>

            {/* 3. Cloud Subscription */}
            <section className="card" aria-label={t.account.subscription.title}>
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
                    {t.account.subscription.title}
                  </h2>
                  <span className={`badge ${subBadge.cls}`}>{subBadge.label}</span>
                  {subIsTrial && (
                    <span className={`badge ${subTrialExpired ? 'badge-danger' : 'badge-warn'}`}>
                      {subTrialExpired
                        ? t.account.subscription.trialExpiredBadge
                        : t.account.subscription.trialBadge}
                    </span>
                  )}
                </div>
                <Link to="/pricing" className="btn btn-primary btn-sm">
                  {subIsTrial
                    ? t.account.subscription.upgradeCta
                    : sub
                      ? t.account.subscription.renewCta
                      : t.account.subscription.subscribeCta}
                </Link>
              </div>

              {sub ? (
                <div className="form-stack">
                  <div className="kv-list" style={{ marginTop: 0 }}>
                    <div className="kv-item">
                      <span className="kv-label">{t.account.subscription.planLabel}</span>
                      <span className="kv-value">{sub.plan_title || sub.plan_code}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">
                        {subIsTrial
                          ? t.account.subscription.trialExpiresAt
                          : t.account.subscription.expiresAt}
                      </span>
                      <span className="kv-value">{formatDateTime(sub.expires_at, locale)}</span>
                    </div>
                    {!subIsTrial && (
                      <div className="kv-item">
                        <span className="kv-label">{t.account.subscription.graceUntil}</span>
                        <span className="kv-value">{formatDateTime(sub.grace_until, locale)}</span>
                      </div>
                    )}
                    <div className="kv-item">
                      <span className="kv-label">{t.account.subscription.quotaLabel}</span>
                      <span className="kv-value">
                        {me?.cloud_quota?.used_bytes !== undefined || sub.used_bytes !== undefined
                          ? `${formatBytes(quotaUsed)} / ${formatBytes(quotaTotal)}`
                          : formatBytes(quotaTotal)}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{t.account.subscription.devicesLabel}</span>
                      <span className="kv-value">
                        {sub.max_sync_devices ?? me?.cloud_quota?.max_sync_devices ?? 10}{' '}
                        {t.account.subscription.devicesUnit}
                      </span>
                    </div>
                  </div>
                  {quotaTotal > 0 && (
                    <div className="quota-bar" aria-label={t.account.subscription.quotaProgressAria}>
                      <div className="quota-fill" style={{ width: `${quotaPercent}%` }} />
                    </div>
                  )}
                  {subIsTrial && (
                    <>
                      <p className="field-hint" style={{ marginTop: 0 }}>
                        {t.account.subscription.trialUpgradeHint}
                      </p>
                      <p className="field-hint" style={{ marginTop: 0 }}>
                        {t.account.subscription.trialFrozenHint}
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <p className="card-desc">{t.account.subscription.noneDesc}</p>
              )}

              <p className="field-hint" style={{ marginTop: 12 }}>
                {t.account.subscription.policyNote}
              </p>

              {(showProTrialEntry || showSubTrialEntry) && (
                <div className="stack-gap-sm" style={{ marginTop: 14 }}>
                  <p className="field-hint" style={{ margin: 0 }}>
                    {t.account.trialEntry.hint}
                  </p>
                  <div className="row-actions">
                    {showProTrialEntry && (
                      <Link
                        to={commandPath('@command:trial?type=pro')}
                        className="btn btn-ghost btn-sm"
                      >
                        {t.account.trialEntry.proCta}
                      </Link>
                    )}
                    {showSubTrialEntry && (
                      <Link
                        to={commandPath('@command:trial?type=subscription')}
                        className="btn btn-ghost btn-sm"
                      >
                        {t.account.trialEntry.subscriptionCta}
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* 4. Zeru Credits */}
            <CreditsSection
              balance={creditsBalance}
              ledger={creditsLedger}
              loading={creditsLoading}
              smsEnabled={smsEnabled}
              onRefresh={() => void refreshCredits()}
            />

            {/* 5. Reminder channels */}
            <NotifyTargetsSection
              data={notifyTargets}
              deliveries={notifyDeliveries}
              enabledChannels={enabledNotifyChannels}
              onChanged={loadAccount}
              onAlert={setAlert}
            />

            {/* 6. Perpetual Licenses */}
            <section className="card" aria-label={t.account.licenses.title}>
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
                  {t.account.licenses.title}
                </h2>
                <Link to="/pricing" className="btn btn-ghost btn-sm">
                  {t.account.licenses.buyMore}
                </Link>
              </div>

              {licenses.length === 0 ? (
                <p className="card-desc">{t.account.licenses.empty}</p>
              ) : (
                <div className="license-list">
                  {licenses.map((lic) => {
                    const isTrialLicense = lic.license_type === 'trial';
                    const isTrialExpired = Boolean(
                      isTrialLicense &&
                        lic.expires_at &&
                        new Date(lic.expires_at).getTime() <= Date.now(),
                    );
                    const badgeCls =
                      lic.status === 'active'
                        ? isTrialExpired
                          ? 'badge-danger'
                          : 'badge-success'
                        : 'badge-danger';
                    const statusLabel =
                      lic.status === 'active'
                        ? isTrialLicense
                          ? isTrialExpired
                            ? t.account.licenses.statusExpired
                            : t.account.licenses.statusTrialActive
                          : t.account.licenses.statusActive
                        : lic.status === 'refunded'
                          ? t.account.licenses.statusRefunded
                          : t.account.licenses.statusRevoked;
                    return (
                      <div key={lic.license_id} className="license-item">
                        <div>
                          <div className="mono" style={{ fontWeight: 700 }}>
                            {lic.key_hint || lic.license_id}
                          </div>
                          <div className="field-hint">
                            {t.account.licenses.devices}: {lic.active_devices} / {lic.max_devices}
                          </div>
                          {isTrialLicense && lic.expires_at && (
                            <div className="field-hint">
                              {t.account.licenses.trialExpiresAt}:{' '}
                              {formatDateTime(lic.expires_at, locale)}
                            </div>
                          )}
                        </div>
                        <div className="row-actions" style={{ alignItems: 'center' }}>
                          {isTrialLicense && (
                            <span className="badge badge-warn">{t.account.licenses.trialBadge}</span>
                          )}
                          <span className={`badge ${badgeCls}`}>{statusLabel}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {hasTrialLicense && (
                <p className="field-hint" style={{ marginTop: 8 }}>
                  {t.account.licenses.trialNote}
                </p>
              )}

              <p className="field-hint" style={{ marginTop: 12 }}>
                {t.account.licenses.activateTip}
              </p>
            </section>

            {/* 7. Order History */}
            <section className="card" aria-label={t.account.orders.title}>
              <h2 className="card-title" style={{ marginBottom: 12 }}>
                {t.account.orders.title}
              </h2>
              {orders.length === 0 ? (
                <p className="card-desc">{t.account.orders.empty}</p>
              ) : (
                <div className="table-wrap">
                  <table className="orders-table">
                    <thead>
                      <tr>
                        <th>{t.account.orders.orderNo}</th>
                        <th>{t.account.orders.plan}</th>
                        <th>{t.account.orders.provider}</th>
                        <th>{t.account.orders.amount}</th>
                        <th>{t.account.orders.status}</th>
                        <th>{t.account.orders.time}</th>
                        <th>{t.account.orders.action}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((ord) => (
                        <tr key={ord.order_id || ord.out_trade_no}>
                          <td className="mono">{ord.out_trade_no}</td>
                          <td>
                            {ord.order_kind === 'credit_pack'
                              ? `${t.account.orders.creditPackTitle}${
                                  ord.credit_units
                                    ? ` (${formatCreditsUnits(ord.credit_units)} ${t.account.credits.unitCredits})`
                                    : ''
                                }`
                              : ord.plan_title || ord.plan_code || ord.order_kind || 'Zeru Pro'}
                          </td>
                          <td>{providerLabels[ord.provider] ?? ord.provider}</td>
                          <td>
                            <div>{formatMoney(ord.amount_minor, ord.currency)}</div>
                            {(ord.refunded_amount_minor ?? 0) > 0 && (
                              <div className="field-hint" style={{ fontSize: 11.5 }}>
                                {t.account.orders.refundedAmountPrefix}{' '}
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
                              {orderStatusMap[ord.payment_status] ?? ord.payment_status}
                            </span>
                          </td>
                          <td>{formatDateTime(ord.paid_at || ord.created_at, locale)}</td>
                          <td>
                            {ord.can_self_refund ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setRefundingOrder(ord)}
                              >
                                {t.account.orders.applyRefund}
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
