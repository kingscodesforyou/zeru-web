import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  getAccountMe,
  getCheckoutConfig,
  getCreditsPricing,
  type AccountProfile,
  type CheckoutConfigResponse,
  type CheckoutPlan,
  type CreditsPricingResponse,
} from '../api';
import { CheckoutModal } from '../components/CheckoutModal';
import { PortalLayout } from '../components/PortalLayout';
import { zh } from '../i18n/zh';
import { formatBytes, formatMoney } from '../utils/format';

const FALLBACK_PLANS: Record<string, CheckoutPlan> = {
  pro_perpetual: {
    plan_code: 'pro_perpetual',
    kind: 'perpetual_license',
    title: zh.pricing.perpetualTier.name,
    amount_minor: 9800,
    currency: 'CNY',
    period_days: null,
  },
  cloud_monthly: {
    plan_code: 'cloud_monthly',
    kind: 'cloud_subscription',
    title: '泽录云同步订阅（月付）',
    amount_minor: 900,
    currency: 'CNY',
    period_days: 31,
    quota_bytes: 5368709120,
    max_sync_devices: 10,
  },
  cloud_yearly: {
    plan_code: 'cloud_yearly',
    kind: 'cloud_subscription',
    title: '泽录云同步订阅（年付）',
    amount_minor: 9000,
    currency: 'CNY',
    period_days: 366,
    quota_bytes: 5368709120,
    max_sync_devices: 10,
  },
};

const FALLBACK_CREDITS_PRICING: CreditsPricingResponse = {
  units_per_credit: 10,
  channels: {
    email: { units: 5, credits: 0.5 },
    sms: { units: 15, credits: 1.5 },
  },
  bonus_units_per_cycle: 200,
  price_minor: 10,
  price_minor_subscriber: 9,
  presets: [50, 100, 200, 500],
  min_credits: 10,
  max_credits: 10000,
  purchased_ttl_days: 365,
  low_balance_units: 30,
  subscriber_discount: false,
};

export function PricingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [isActiveSubscriber, setIsActiveSubscriber] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [config, setConfig] = useState<CheckoutConfigResponse | null>(null);
  const [creditsPricing, setCreditsPricing] = useState<CreditsPricingResponse>(
    FALLBACK_CREDITS_PRICING,
  );
  const [selectedCreditsInput, setSelectedCreditsInput] = useState<string>('100');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  // 只有等到配置与账号都落定（成功或失败）后才消费深链参数，避免先用兜底价再跳价。
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cfgRes, meRes, creditsRes] = await Promise.allSettled([
        getCheckoutConfig(),
        getAccountMe(),
        getCreditsPricing(),
      ]);
      if (cfgRes.status === 'fulfilled') {
        setConfig(cfgRes.value);
      }
      let activeSub = false;
      if (meRes.status === 'fulfilled') {
        setAccount(meRes.value.account);
        setIsAdmin(Boolean(meRes.value.is_admin));
        activeSub = meRes.value.subscription?.status === 'active';
      } else {
        setAccount(null);
        setIsAdmin(false);
      }
      if (creditsRes.status === 'fulfilled') {
        setCreditsPricing(creditsRes.value);
        activeSub = Boolean(creditsRes.value.subscriber_discount) || activeSub;
      }
      setIsActiveSubscriber(activeSub);
    } finally {
      setInitialLoadDone(true);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const plansByCode = useMemo(() => {
    const map: Record<string, CheckoutPlan> = { ...FALLBACK_PLANS };
    if (config?.amount_minor && config.amount_minor > 0) {
      map.pro_perpetual = {
        ...map.pro_perpetual,
        amount_minor: config.amount_minor,
        currency: config.currency || 'CNY',
      };
    }
    for (const p of config?.plans ?? []) {
      map[p.plan_code] = p;
    }
    return map;
  }, [config]);

  const perpetualPlan = plansByCode.pro_perpetual;
  const activeCloudPlan =
    billingCycle === 'monthly'
      ? plansByCode.cloud_monthly
      : plansByCode.cloud_yearly;

  const buildCreditPackPlan = useCallback(
    (credits: number): CheckoutPlan => {
      const unitMinor = isActiveSubscriber
        ? creditsPricing.price_minor_subscriber
        : creditsPricing.price_minor;
      return {
        plan_code: 'credit_pack',
        kind: 'credit_pack',
        title: `泽录积分充值（${credits} ${zh.pricing.credits.unitCredits}）`,
        amount_minor: credits * unitMinor,
        currency: 'CNY',
        period_days: null,
        credits,
      };
    },
    [creditsPricing.price_minor, creditsPricing.price_minor_subscriber, isActiveSubscriber],
  );

  // 官网首页与桌面端的「购买买断授权 / 开通云同步订阅 / 续费 / 充值积分」按钮会带上
  // ?plan=<plan_code>：直接弹出「确认订单与支付」，省掉在定价页上再点一次 CTA。
  // 参数消费后即从地址栏移除，关闭弹窗或刷新页面不会重复弹出。
  useEffect(() => {
    if (!initialLoadDone) return;
    const requestedPlanCode = (searchParams.get('plan') ?? '').trim();
    if (!requestedPlanCode) return;

    const requestedCreditsRaw = searchParams.get('credits');
    const next = new URLSearchParams(searchParams);
    next.delete('plan');
    next.delete('credits');
    setSearchParams(next, { replace: true });

    if (requestedPlanCode === 'credit_pack') {
      const parsed = requestedCreditsRaw ? Number(requestedCreditsRaw) : 100;
      const clamped =
        Number.isInteger(parsed) &&
        parsed >= creditsPricing.min_credits &&
        parsed <= creditsPricing.max_credits
          ? parsed
          : 100;
      setSelectedCreditsInput(String(clamped));
      setCheckoutPlan(buildCreditPackPlan(clamped));
      return;
    }

    const requestedPlan = plansByCode[requestedPlanCode];
    if (!requestedPlan) return;
    if (requestedPlan.kind === 'cloud_subscription') {
      setBillingCycle(requestedPlan.plan_code === 'cloud_monthly' ? 'monthly' : 'yearly');
    }
    setCheckoutPlan(requestedPlan);
  }, [
    buildCreditPackPlan,
    creditsPricing.max_credits,
    creditsPricing.min_credits,
    initialLoadDone,
    plansByCode,
    searchParams,
    setSearchParams,
  ]);

  const parsedCustomCredits = Number(selectedCreditsInput.trim());
  const isCustomCreditsValid =
    selectedCreditsInput.trim().length > 0 &&
    /^\d+$/.test(selectedCreditsInput.trim()) &&
    Number.isInteger(parsedCustomCredits) &&
    parsedCustomCredits >= creditsPricing.min_credits &&
    parsedCustomCredits <= creditsPricing.max_credits;
  const activeUnitMinor = isActiveSubscriber
    ? creditsPricing.price_minor_subscriber
    : creditsPricing.price_minor;
  const creditsPayableMinor = isCustomCreditsValid ? parsedCustomCredits * activeUnitMinor : 0;
  const creditsOriginalMinor = isCustomCreditsValid
    ? parsedCustomCredits * creditsPricing.price_minor
    : 0;

  const cloudQuotaText = activeCloudPlan.quota_bytes
    ? formatBytes(activeCloudPlan.quota_bytes)
    : '5 GB';
  const cloudDevicesText = activeCloudPlan.max_sync_devices ?? 10;

  return (
    <PortalLayout
      account={account}
      isAdmin={isAdmin}
      onLoggedOut={() => {
        setAccount(null);
        setIsAdmin(false);
      }}
    >
      <div className="wrap">
        <div className="page-head center">
          <p className="kicker">{zh.pricing.kicker}</p>
          <h1>{zh.pricing.title}</h1>
          <p className="page-sub">{zh.pricing.subtitle}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div className="billing-switch" role="group" aria-label="计费周期切换">
            <button
              type="button"
              className={billingCycle === 'monthly' ? 'active' : undefined}
              onClick={() => setBillingCycle('monthly')}
            >
              {zh.pricing.billingMonthly}
            </button>
            <button
              type="button"
              className={billingCycle === 'yearly' ? 'active' : undefined}
              onClick={() => setBillingCycle('yearly')}
            >
              {zh.pricing.billingYearly}
            </button>
          </div>
        </div>

        <div className="pricing-grid">
          {/* 1. 免费本地版 */}
          <article className="tier-card">
            <div>
              <span className="badge badge-neutral">{zh.pricing.freeTier.badge}</span>
            </div>
            <div>
              <h2 className="card-title">{zh.pricing.freeTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">{zh.pricing.freeTier.price}</span>
                <span className="tier-period">{zh.pricing.freeTier.period}</span>
              </div>
              <p className="card-desc">{zh.pricing.freeTier.desc}</p>
            </div>
            <ul className="tier-features">
              {zh.pricing.freeTier.features.map((feat) => (
                <li key={feat}>
                  <span className="dot-check">✓</span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <a className="btn btn-ghost btn-block" href="/#download">
              {zh.pricing.freeTier.cta}
            </a>
          </article>

          {/* 2. Zeru Pro 买断版 */}
          <article className="tier-card">
            <div>
              <span className="badge badge-accent">{zh.pricing.perpetualTier.badge}</span>
            </div>
            <div>
              <h2 className="card-title">{perpetualPlan.title || zh.pricing.perpetualTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">
                  {formatMoney(perpetualPlan.amount_minor, perpetualPlan.currency)}
                </span>
                <span className="tier-period">{zh.pricing.oneTime}</span>
              </div>
              <p className="card-desc">{zh.pricing.perpetualTier.desc}</p>
            </div>
            <ul className="tier-features">
              {zh.pricing.perpetualTier.features.map((feat) => (
                <li key={feat}>
                  <span className="dot-check">✓</span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <p className="tier-note">{zh.pricing.perpetualTier.aiApiHint}</p>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => setCheckoutPlan(perpetualPlan)}
            >
              {zh.pricing.perpetualTier.cta}
            </button>
          </article>

          {/* 3. 泽录云同步订阅 */}
          <article className="tier-card featured">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="badge badge-accent">{zh.pricing.cloudTier.badge}</span>
              {billingCycle === 'yearly' && (
                <span className="badge badge-success">{zh.pricing.cloudTier.yearlyBadge}</span>
              )}
            </div>
            <div>
              <h2 className="card-title">{zh.pricing.cloudTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">
                  {formatMoney(activeCloudPlan.amount_minor, activeCloudPlan.currency)}
                </span>
                <span className="tier-period">
                  {billingCycle === 'monthly' ? zh.pricing.perMonth : zh.pricing.perYear}
                </span>
              </div>
              <p className="card-desc">{zh.pricing.cloudTier.desc}</p>
            </div>
            <ul className="tier-features">
              <li>
                <span className="dot-check">✓</span>
                <span>官方托管多端实时云同步，告别繁琐配置</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>
                  {cloudQuotaText} 官方云端空间配额 · 最多 {cloudDevicesText} 台同步设备
                </span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>每月赠送 20 泽录积分（当期有效），单独购买积分享 9 折优惠</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>订阅期内完整包含全套 Pro AI 权益（接入在线大模型的 AI 助手、定时 AI 工作流与 Agent 语义能力，不影响已有买断授权）</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>24 小时冷静期全额退，超期按剩余整天折算退款；到期享 7 天宽限期，冻结态数据至少保留 90 天</span>
              </li>
            </ul>
            <p className="tier-note">{zh.pricing.cloudTier.aiApiHint}</p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => setCheckoutPlan(activeCloudPlan)}
            >
              {zh.pricing.cloudTier.cta}
            </button>
          </article>
        </div>

        {/* 泽录积分充值 */}
        <section id="credits" className="card credits-section" aria-label={zh.pricing.credits.title}>
          <div className="credits-head">
            <div>
              <p className="kicker">{zh.pricing.credits.kicker}</p>
              <h2 className="card-title">{zh.pricing.credits.title}</h2>
              <p className="card-desc">{zh.pricing.credits.subtitle}</p>
            </div>
            <div className="credits-rate-box">
              {isActiveSubscriber ? (
                <span className="badge badge-success">{zh.pricing.credits.subscriberDiscountBadge}</span>
              ) : (
                <span className="badge badge-neutral">{zh.pricing.credits.standardRateHint}</span>
              )}
              <p className="field-hint" style={{ marginTop: 6 }}>
                {zh.pricing.credits.channelCostSummary}
              </p>
            </div>
          </div>

          <div className="credits-body">
            <div>
              <p className="credits-label">{zh.pricing.credits.presetLabel}</p>
              <div className="credits-presets">
                {creditsPricing.presets.map((preset) => {
                  const selected = isCustomCreditsValid && parsedCustomCredits === preset;
                  const finalMinor = preset * activeUnitMinor;
                  const origMinor = preset * creditsPricing.price_minor;
                  return (
                    <button
                      key={preset}
                      type="button"
                      className={`preset-btn${selected ? ' selected' : ''}`}
                      onClick={() => setSelectedCreditsInput(String(preset))}
                    >
                      <span className="preset-credits">
                        {preset} {zh.pricing.credits.unitCredits}
                      </span>
                      <span className="preset-price">
                        <span>{formatMoney(finalMinor, 'CNY')}</span>
                        {isActiveSubscriber && finalMinor < origMinor && (
                          <span className="price-strike">{formatMoney(origMinor, 'CNY')}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="credits-custom-row">
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="custom-credits-input">{zh.pricing.credits.customLabel}</label>
                <input
                  id="custom-credits-input"
                  className="input mono"
                  type="number"
                  min={creditsPricing.min_credits}
                  max={creditsPricing.max_credits}
                  step={1}
                  placeholder={zh.pricing.credits.customPlaceholder}
                  value={selectedCreditsInput}
                  onChange={(e) => setSelectedCreditsInput(e.target.value)}
                />
                {!isCustomCreditsValid && (
                  <span className="field-hint" style={{ color: 'var(--danger-ink)' }}>
                    {zh.pricing.credits.customRangeError}
                  </span>
                )}
              </div>

              <div className="credits-checkout-summary">
                <div className="credits-total-price">
                  <span className="field-hint">{zh.pricing.checkout.amountLabel}</span>
                  <div className="credits-price-display">
                    <strong>
                      {isCustomCreditsValid ? formatMoney(creditsPayableMinor, 'CNY') : '—'}
                    </strong>
                    {isCustomCreditsValid &&
                      isActiveSubscriber &&
                      creditsPayableMinor < creditsOriginalMinor && (
                        <span className="price-strike">
                          {formatMoney(creditsOriginalMinor, 'CNY')}
                        </span>
                      )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!isCustomCreditsValid}
                  onClick={() => {
                    if (isCustomCreditsValid) {
                      setCheckoutPlan(buildCreditPackPlan(parsedCustomCredits));
                    }
                  }}
                >
                  {zh.pricing.credits.buyCta}
                </button>
              </div>
            </div>

            <p className="field-hint">
              {zh.pricing.credits.validityNote}
              {!account ? ` · ${zh.pricing.credits.loginRequiredHint}` : ''}
            </p>
          </div>
        </section>

        {/* 分层隐私保护说明 */}
        <section className="privacy-banner" aria-label={zh.pricing.privacyBanner.title}>
          <h3>{zh.pricing.privacyBanner.title}</h3>
          <p>{zh.pricing.privacyBanner.body}</p>
        </section>
      </div>

      {checkoutPlan && (
        <CheckoutModal
          plan={checkoutPlan}
          providers={config?.providers ?? []}
          account={account}
          onClose={() => setCheckoutPlan(null)}
          onOrderPaid={() => {
            void loadData();
          }}
        />
      )}
    </PortalLayout>
  );
}
