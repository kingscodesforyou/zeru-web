import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { useI18n } from '../i18n';
import type { ZhDictionary } from '../i18n/zh';
import { BUILD_IS_GLOBAL, type SiteConfig } from '../siteConfig';
import { commandPath } from '../utils/commandLink';
import { formatBytes, formatMoney } from '../utils/format';

function buildFallbackPlans(
  isGlobal: boolean,
  currency: string,
  t: ZhDictionary,
): Record<string, CheckoutPlan> {
  return {
    pro_perpetual: {
      plan_code: 'pro_perpetual',
      kind: 'perpetual_license',
      title: t.pricing.perpetualTier.name,
      amount_minor: isGlobal ? 3999 : 9800,
      currency,
      period_days: null,
    },
    cloud_monthly: {
      plan_code: 'cloud_monthly',
      kind: 'cloud_subscription',
      title: t.pricing.cloudTier.monthlyPlanTitle,
      amount_minor: isGlobal ? 399 : 900,
      currency,
      period_days: 31,
      quota_bytes: 5368709120,
      max_sync_devices: 10,
    },
    cloud_yearly: {
      plan_code: 'cloud_yearly',
      kind: 'cloud_subscription',
      title: t.pricing.cloudTier.yearlyPlanTitle,
      amount_minor: isGlobal ? 2999 : 9000,
      currency,
      period_days: 366,
      quota_bytes: 5368709120,
      max_sync_devices: 10,
    },
  };
}

function buildFallbackCreditsPricing(isGlobal: boolean, site: SiteConfig): CreditsPricingResponse {
  if (isGlobal) {
    return {
      units_per_credit: 10,
      channels: {
        email: { units: 5, credits: 0.5 },
        sms: { units: 15, credits: 1.5 },
      },
      bonus_units_per_cycle: 200,
      price_minor: 5,
      price_minor_subscriber: 5,
      presets: [100, 200, 500, 1000],
      min_credits: site.minCredits || 100,
      max_credits: 10000,
      purchased_ttl_days: 365,
      low_balance_units: 30,
      subscriber_discount: false,
    };
  }
  return {
    units_per_credit: 10,
    channels: {
      email: { units: 5, credits: 0.5 },
      sms: { units: 15, credits: 1.5 },
    },
    bonus_units_per_cycle: 200,
    price_minor: 10,
    price_minor_subscriber: 9,
    presets: [50, 100, 200, 500],
    min_credits: site.minCredits || 10,
    max_credits: 10000,
    purchased_ttl_days: 365,
    low_balance_units: 30,
    subscriber_discount: false,
  };
}

export function PricingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { locale, t, site } = useI18n();
  const isDefaultGlobal = BUILD_IS_GLOBAL || site.edition === 'global';

  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [isActiveSubscriber, setIsActiveSubscriber] = useState(false);
  const [hasSubscription, setHasSubscription] = useState(false);
  const [proTrialEligible, setProTrialEligible] = useState(true);
  const [subTrialEligible, setSubTrialEligible] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [config, setConfig] = useState<CheckoutConfigResponse | null>(null);
  const [creditsPricing, setCreditsPricing] = useState<CreditsPricingResponse>(() =>
    buildFallbackCreditsPricing(isDefaultGlobal, site),
  );
  const creditsPricingLoadedRef = useRef(false);
  const [selectedCreditsInput, setSelectedCreditsInput] = useState<string>(() =>
    String(isDefaultGlobal ? site.minCredits : 100),
  );
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cfgRes, meRes, creditsRes] = await Promise.allSettled([
        getCheckoutConfig(),
        getAccountMe(),
        getCreditsPricing(),
      ]);
      let cfgGlobal = isDefaultGlobal;
      if (cfgRes.status === 'fulfilled') {
        setConfig(cfgRes.value);
        if (cfgRes.value.edition === 'global') {
          cfgGlobal = true;
        }
      }
      let activeSub = false;
      if (meRes.status === 'fulfilled') {
        setAccount(meRes.value.account);
        setIsAdmin(Boolean(meRes.value.is_admin));
        const sub = meRes.value.subscription;
        activeSub = Boolean(
          sub && sub.status === 'active' && !sub.is_trial && sub.plan_code !== 'cloud_trial',
        );
        setHasSubscription(Boolean(sub));
        setProTrialEligible(meRes.value.trial_summary?.pro_eligible !== false);
        setSubTrialEligible(meRes.value.trial_summary?.subscription_eligible !== false);
      } else {
        setAccount(null);
        setIsAdmin(false);
        setHasSubscription(false);
        setProTrialEligible(true);
        setSubTrialEligible(true);
      }
      if (creditsRes.status === 'fulfilled') {
        setCreditsPricing(creditsRes.value);
        creditsPricingLoadedRef.current = true;
        activeSub = Boolean(creditsRes.value.subscriber_discount) || activeSub;
        if (creditsRes.value.min_credits > (isDefaultGlobal ? site.minCredits : 100)) {
          setSelectedCreditsInput(String(creditsRes.value.min_credits));
        }
      } else if (cfgGlobal && !creditsPricingLoadedRef.current) {
        const nextFallback = buildFallbackCreditsPricing(true, site);
        setCreditsPricing(nextFallback);
        setSelectedCreditsInput(
          String(
            cfgRes.status === 'fulfilled' && cfgRes.value.min_credit_purchase
              ? cfgRes.value.min_credit_purchase
              : nextFallback.min_credits,
          ),
        );
      }
      setIsActiveSubscriber(activeSub);
    } finally {
      setInitialLoadDone(true);
    }
  }, [isDefaultGlobal, site]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isGlobalEdition = isDefaultGlobal || config?.edition === 'global';
  const activeCurrency = config?.currency || site.currency;
  const smsEnabled = !BUILD_IS_GLOBAL
    ? config?.enabled_notify_channels
      ? config.enabled_notify_channels.includes('sms')
      : site.smsEnabled && !isGlobalEdition
    : false;
  const minCredits =
    config?.min_credit_purchase ?? creditsPricing.min_credits ?? site.minCredits;
  const maxCredits = creditsPricing.max_credits ?? 10000;
  /** 服务端显式关闭试用（trial_enabled === false）时隐藏入口；未下发时按开放处理 */
  const trialAvailable = config?.trial_enabled !== false;

  const plansByCode = useMemo(() => {
    const map = buildFallbackPlans(isGlobalEdition, activeCurrency, t);
    if (config?.amount_minor && config.amount_minor > 0) {
      map.pro_perpetual = {
        ...map.pro_perpetual,
        amount_minor: config.amount_minor,
        currency: config.currency || activeCurrency,
      };
    }
    for (const p of config?.plans ?? []) {
      map[p.plan_code] = p;
    }
    return map;
  }, [activeCurrency, config, isGlobalEdition, t]);

  const perpetualPlan = plansByCode.pro_perpetual;
  const activeCloudPlan =
    billingCycle === 'monthly' ? plansByCode.cloud_monthly : plansByCode.cloud_yearly;

  const buildCreditPackPlan = useCallback(
    (credits: number): CheckoutPlan => {
      const unitMinor = isActiveSubscriber
        ? creditsPricing.price_minor_subscriber
        : creditsPricing.price_minor;
      return {
        plan_code: 'credit_pack',
        kind: 'credit_pack',
        title: t.pricing.credits.packTitle(credits),
        amount_minor: credits * unitMinor,
        currency: activeCurrency,
        period_days: null,
        credits,
      };
    },
    [
      activeCurrency,
      creditsPricing.price_minor,
      creditsPricing.price_minor_subscriber,
      isActiveSubscriber,
      t.pricing.credits,
    ],
  );

  // Consume deep-link ?plan=<plan_code> once initial config & auth settle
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
      const defaultPreset = minCredits > 100 ? minCredits : 100;
      const parsed = requestedCreditsRaw ? Number(requestedCreditsRaw) : defaultPreset;
      const clamped =
        Number.isInteger(parsed) && parsed >= minCredits && parsed <= maxCredits
          ? parsed
          : defaultPreset;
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
    initialLoadDone,
    maxCredits,
    minCredits,
    plansByCode,
    searchParams,
    setSearchParams,
  ]);

  const parsedCustomCredits = Number(selectedCreditsInput.trim());
  const isCustomCreditsValid =
    selectedCreditsInput.trim().length > 0 &&
    /^\d+$/.test(selectedCreditsInput.trim()) &&
    Number.isInteger(parsedCustomCredits) &&
    parsedCustomCredits >= minCredits &&
    parsedCustomCredits <= maxCredits;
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

  const homeDownloadHref =
    site.edition === 'global'
      ? locale === 'zh-CN'
        ? '/zh/#download'
        : '/#download'
      : locale === 'en'
        ? '/en/#download'
        : '/#download';

  const unitPriceFormatted = formatMoney(activeUnitMinor, activeCurrency);
  const stdUnitPriceFormatted = formatMoney(creditsPricing.price_minor, activeCurrency);

  const rangeErrorText =
    minCredits === 10 && maxCredits === 10000
      ? t.pricing.credits.customRangeError
      : t.pricing.credits.customRangeErrorDynamic(minCredits, maxCredits);

  const rangePlaceholderText =
    minCredits === 10 && maxCredits === 10000
      ? t.pricing.credits.customPlaceholder
      : t.pricing.credits.customPlaceholderRange(minCredits, maxCredits);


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
          <p className="kicker">{t.pricing.kicker}</p>
          <h1>{t.pricing.title}</h1>
          <p className="page-sub">{t.pricing.subtitle}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div className="billing-switch" role="group" aria-label={t.pricing.billingSwitchAria}>
            <button
              type="button"
              className={billingCycle === 'monthly' ? 'active' : undefined}
              onClick={() => setBillingCycle('monthly')}
            >
              {t.pricing.billingMonthly}
            </button>
            <button
              type="button"
              className={billingCycle === 'yearly' ? 'active' : undefined}
              onClick={() => setBillingCycle('yearly')}
            >
              {t.pricing.billingYearly}
            </button>
          </div>
        </div>

        <div className="pricing-grid">
          {/* 1. Free Local */}
          <article className="tier-card">
            <div>
              <span className="badge badge-neutral">{t.pricing.freeTier.badge}</span>
            </div>
            <div>
              <h2 className="card-title">{t.pricing.freeTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">{formatMoney(0, activeCurrency)}</span>
                <span className="tier-period">{t.pricing.freeTier.period}</span>
              </div>
              <p className="card-desc">{t.pricing.freeTier.desc}</p>
            </div>
            <ul className="tier-features">
              {t.pricing.freeTier.features.map((feat) => (
                <li key={feat}>
                  <span className="dot-check">✓</span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <a className="btn btn-ghost btn-block" href={homeDownloadHref}>
              {t.pricing.freeTier.cta}
            </a>
          </article>

          {/* 2. Perpetual License */}
          <article className="tier-card">
            <div>
              <span className="badge badge-accent">{t.pricing.perpetualTier.badge}</span>
            </div>
            <div>
              <h2 className="card-title">{perpetualPlan.title || t.pricing.perpetualTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">
                  {formatMoney(perpetualPlan.amount_minor, perpetualPlan.currency)}
                </span>
                <span className="tier-period">{t.pricing.oneTime}</span>
              </div>
              <p className="card-desc">{t.pricing.perpetualTier.desc}</p>
            </div>
            <ul className="tier-features">
              {t.pricing.perpetualTier.features.map((feat) => (
                <li key={feat}>
                  <span className="dot-check">✓</span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <p className="tier-note">{t.pricing.perpetualTier.aiApiHint}</p>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => setCheckoutPlan(perpetualPlan)}
            >
              {t.pricing.perpetualTier.cta}
            </button>
            {trialAvailable && proTrialEligible && (
              <div>
                <Link
                  to={commandPath('@command:trial?type=pro')}
                  className="btn btn-ghost btn-block btn-sm"
                >
                  {t.pricing.perpetualTier.trialCta}
                </Link>
                <p className="field-hint" style={{ marginTop: 6, textAlign: 'center' }}>
                  {t.pricing.perpetualTier.trialHint}
                </p>
              </div>
            )}
          </article>

          {/* 3. Cloud Subscription */}
          <article className="tier-card featured">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="badge badge-accent">{t.pricing.cloudTier.badge}</span>
              {billingCycle === 'yearly' && (
                <span className="badge badge-success">
                  {isGlobalEdition ? t.pricing.cloudTier.yearlyBadgeGlobal : t.pricing.cloudTier.yearlyBadge}
                </span>
              )}
            </div>
            <div>
              <h2 className="card-title">{t.pricing.cloudTier.name}</h2>
              <div className="tier-price-row">
                <span className="tier-price">
                  {formatMoney(activeCloudPlan.amount_minor, activeCloudPlan.currency)}
                </span>
                <span className="tier-period">
                  {billingCycle === 'monthly' ? t.pricing.perMonth : t.pricing.perYear}
                </span>
              </div>
              <p className="card-desc">{t.pricing.cloudTier.desc}</p>
            </div>
            <ul className="tier-features">
              <li>
                <span className="dot-check">✓</span>
                <span>{t.pricing.cloudTier.featureSync}</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>{t.pricing.cloudTier.featureQuota(cloudQuotaText, cloudDevicesText)}</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>
                  {isGlobalEdition || creditsPricing.price_minor_subscriber >= creditsPricing.price_minor
                    ? t.pricing.cloudTier.featureCreditsGlobal
                    : t.pricing.cloudTier.featureCredits}
                </span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>{t.pricing.cloudTier.featureProAi}</span>
              </li>
              <li>
                <span className="dot-check">✓</span>
                <span>
                  {isGlobalEdition ? t.pricing.cloudTier.featurePolicyGlobal : t.pricing.cloudTier.featurePolicy}
                </span>
              </li>
            </ul>
            <p className="tier-note">{t.pricing.cloudTier.aiApiHint}</p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => setCheckoutPlan(activeCloudPlan)}
            >
              {t.pricing.cloudTier.cta}
            </button>
            {!hasSubscription && trialAvailable && subTrialEligible && (
              <div>
                <Link
                  to={commandPath('@command:trial?type=subscription')}
                  className="btn btn-ghost btn-block btn-sm"
                >
                  {t.pricing.cloudTier.trialCta}
                </Link>
                <p className="field-hint" style={{ marginTop: 6, textAlign: 'center' }}>
                  {t.pricing.cloudTier.trialHint}
                </p>
              </div>
            )}
          </article>
        </div>

        {/* Zeru Credits */}
        <section id="credits" className="card credits-section" aria-label={t.pricing.credits.title}>
          <div className="credits-head">
            <div>
              <p className="kicker">{t.pricing.credits.kicker}</p>
              <h2 className="card-title">{t.pricing.credits.title}</h2>
              <p className="card-desc">
                {smsEnabled ? t.pricing.credits.subtitle : t.pricing.credits.subtitleEmailOnly}
              </p>
            </div>
            <div className="credits-rate-box">
              {isActiveSubscriber &&
              creditsPricing.price_minor_subscriber < creditsPricing.price_minor ? (
                <span className="badge badge-success">
                  {!isGlobalEdition && activeUnitMinor === 9 && activeCurrency === 'CNY'
                    ? t.pricing.credits.subscriberDiscountBadge
                    : t.pricing.credits.subscriberDiscountText(unitPriceFormatted)}
                </span>
              ) : (
                <span className="badge badge-neutral">
                  {creditsPricing.price_minor_subscriber >= creditsPricing.price_minor
                    ? t.pricing.credits.standardRateNoDiscountText(stdUnitPriceFormatted)
                    : !isGlobalEdition &&
                        creditsPricing.price_minor === 10 &&
                        activeCurrency === 'CNY'
                      ? t.pricing.credits.standardRateHint
                      : t.pricing.credits.standardRateText(stdUnitPriceFormatted)}
                </span>
              )}
              <p className="field-hint" style={{ marginTop: 6 }}>
                {smsEnabled
                  ? t.pricing.credits.channelCostSummary
                  : t.pricing.credits.channelCostEmailOnly}
              </p>
            </div>
          </div>

          <div className="credits-body">
            <div>
              <p className="credits-label">{t.pricing.credits.presetLabel}</p>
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
                        {preset} {t.pricing.credits.unitCredits}
                      </span>
                      <span className="preset-price">
                        <span>{formatMoney(finalMinor, activeCurrency)}</span>
                        {isActiveSubscriber && finalMinor < origMinor && (
                          <span className="price-strike">
                            {formatMoney(origMinor, activeCurrency)}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="credits-custom-row">
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="custom-credits-input">{t.pricing.credits.customLabel}</label>
                <input
                  id="custom-credits-input"
                  className="input mono"
                  type="number"
                  min={minCredits}
                  max={maxCredits}
                  step={1}
                  placeholder={rangePlaceholderText}
                  value={selectedCreditsInput}
                  onChange={(e) => setSelectedCreditsInput(e.target.value)}
                />
                {!isCustomCreditsValid && (
                  <span className="field-hint" style={{ color: 'var(--danger-ink)' }}>
                    {rangeErrorText}
                  </span>
                )}
              </div>

              <div className="credits-checkout-summary">
                <div className="credits-total-price">
                  <span className="field-hint">{t.pricing.checkout.amountLabel}</span>
                  <div className="credits-price-display">
                    <strong>
                      {isCustomCreditsValid
                        ? formatMoney(creditsPayableMinor, activeCurrency)
                        : '—'}
                    </strong>
                    {isCustomCreditsValid &&
                      isActiveSubscriber &&
                      creditsPayableMinor < creditsOriginalMinor && (
                        <span className="price-strike">
                          {formatMoney(creditsOriginalMinor, activeCurrency)}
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
                  {t.pricing.credits.buyCta}
                </button>
              </div>
            </div>

            <p className="field-hint">
              {t.pricing.credits.validityNote}
              {!account ? ` · ${t.pricing.credits.loginRequiredHint}` : ''}
            </p>
          </div>
        </section>

        {/* Cross-region isolation notice */}
        <section className="privacy-banner" aria-label={t.pricing.privacyBanner.title}>
          <h3>{t.pricing.privacyBanner.title}</h3>
          <p>{t.pricing.privacyBanner.body}</p>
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
