import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  getAccountMe,
  getCheckoutConfig,
  type AccountProfile,
  type CheckoutConfigResponse,
  type CheckoutPlan,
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
    amount_minor: 1800,
    currency: 'CNY',
    period_days: 31,
    quota_bytes: 5368709120,
    max_sync_devices: 10,
  },
  cloud_yearly: {
    plan_code: 'cloud_yearly',
    kind: 'cloud_subscription',
    title: '泽录云同步订阅（年付）',
    amount_minor: 16800,
    currency: 'CNY',
    period_days: 366,
    quota_bytes: 5368709120,
    max_sync_devices: 10,
  },
};

export function PricingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [config, setConfig] = useState<CheckoutConfigResponse | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  // 只有等到配置与账号都落定（成功或失败）后才消费深链参数，避免先用兜底价再跳价。
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cfgRes, meRes] = await Promise.allSettled([
        getCheckoutConfig(),
        getAccountMe(),
      ]);
      if (cfgRes.status === 'fulfilled') {
        setConfig(cfgRes.value);
      }
      if (meRes.status === 'fulfilled') {
        setAccount(meRes.value.account);
        setIsAdmin(Boolean(meRes.value.is_admin));
      } else {
        setAccount(null);
        setIsAdmin(false);
      }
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

  // 官网首页与桌面端的「购买买断授权 / 开通云同步订阅 / 续费」按钮会带上
  // ?plan=<plan_code>：直接弹出「确认订单与支付」，省掉在定价页上再点一次 CTA。
  // 参数消费后即从地址栏移除，关闭弹窗或刷新页面不会重复弹出。
  useEffect(() => {
    if (!initialLoadDone) return;
    const requestedPlanCode = (searchParams.get('plan') ?? '').trim();
    if (!requestedPlanCode) return;

    const next = new URLSearchParams(searchParams);
    next.delete('plan');
    setSearchParams(next, { replace: true });

    const requestedPlan = plansByCode[requestedPlanCode];
    if (!requestedPlan) return;
    if (requestedPlan.kind === 'cloud_subscription') {
      setBillingCycle(requestedPlan.plan_code === 'cloud_monthly' ? 'monthly' : 'yearly');
    }
    setCheckoutPlan(requestedPlan);
  }, [initialLoadDone, plansByCode, searchParams, setSearchParams]);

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
