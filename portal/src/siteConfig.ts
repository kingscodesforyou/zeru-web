export type SiteEdition = 'cn' | 'global';
export type UiLocale = 'zh-CN' | 'en';

export interface SiteConfig {
  edition: SiteEdition;
  defaultLocale: UiLocale;
  siteDomain: string;
  supportEmail: string;
  globalDomain: string;
  currency: string;
  smsEnabled: boolean;
  wechatEnabled: boolean;
  emailLoginEnabled: boolean;
  minCredits: number;
}

function parseBoolEnv(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === '') return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  return fallback;
}

function parseIntEnv(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function buildDefaultSiteConfig(): SiteConfig {
  if (import.meta.env.VITE_SITE_EDITION === 'global') {
    return {
      edition: 'global',
      defaultLocale: import.meta.env.VITE_DEFAULT_LOCALE === 'zh-CN' ? 'zh-CN' : 'en',
      siteDomain: import.meta.env.VITE_SITE_DOMAIN || 'https://zeru.cc',
      supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'support@zeru.cc',
      globalDomain: import.meta.env.VITE_GLOBAL_DOMAIN || 'https://zeru.cc',
      currency: import.meta.env.VITE_CURRENCY || 'USD',
      smsEnabled: parseBoolEnv(import.meta.env.VITE_SMS_ENABLED, false),
      wechatEnabled: parseBoolEnv(import.meta.env.VITE_WECHAT_ENABLED, false),
      emailLoginEnabled: parseBoolEnv(import.meta.env.VITE_EMAIL_LOGIN_ENABLED, true),
      minCredits: parseIntEnv(import.meta.env.VITE_MIN_CREDITS, 100),
    };
  }

  return {
    edition: 'cn',
    defaultLocale: import.meta.env.VITE_DEFAULT_LOCALE === 'en' ? 'en' : 'zh-CN',
    siteDomain: import.meta.env.VITE_SITE_DOMAIN || 'https://zeru.zhuriver.com',
    supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'server@zhuriver.com',
    globalDomain: import.meta.env.VITE_GLOBAL_DOMAIN || 'https://zeru.cc',
    currency: import.meta.env.VITE_CURRENCY || 'CNY',
    smsEnabled: parseBoolEnv(import.meta.env.VITE_SMS_ENABLED, true),
    wechatEnabled: parseBoolEnv(import.meta.env.VITE_WECHAT_ENABLED, true),
    emailLoginEnabled: parseBoolEnv(import.meta.env.VITE_EMAIL_LOGIN_ENABLED, false),
    minCredits: parseIntEnv(import.meta.env.VITE_MIN_CREDITS, 10),
  };
}

export const BUILD_IS_GLOBAL = import.meta.env.VITE_SITE_EDITION === 'global';

export const siteConfig: SiteConfig = buildDefaultSiteConfig();

let runtimeOverride: Partial<SiteConfig> | null = null;

export function getSiteConfig(): SiteConfig {
  if (!runtimeOverride) return siteConfig;
  return { ...siteConfig, ...runtimeOverride };
}

export function setSiteConfigForTest(override: Partial<SiteConfig> | null): void {
  runtimeOverride = override;
}
