import { getActiveLocale, getDictionary } from './i18n';
import type { UiLocale } from './siteConfig';

// ---------------------------------------------------------------------------
// Types (snake_case matching license-server HTTP contract)
// ---------------------------------------------------------------------------

export interface AccountProfile {
  id: string;
  display_name: string;
  avatar_url?: string | null;
  primary_email?: string | null;
  status?: string;
  created_at?: string;
}

export interface AccountIdentity {
  id?: string;
  provider: 'wechat' | 'email' | string;
  provider_uid?: string;
  display_label?: string | null;
  verified_at?: string | null;
  created_at?: string;
}

export interface SubscriptionInfo {
  id?: string;
  plan_code: string;
  plan_title?: string | null;
  status: 'active' | 'grace' | 'frozen' | 'canceled' | string;
  quota_bytes: number;
  used_bytes?: number;
  max_attachment_bytes?: number;
  max_sync_devices?: number;
  auto_renew?: boolean | number;
  starts_at?: string | null;
  expires_at: string;
  grace_until: string;
  updated_at?: string;
  /** 云同步订阅试用（`cloud_trial`）标记，服务端在 account/me 与 admin 列表中下发 */
  is_trial?: boolean;
}

export interface PerpetualLicenseSummary {
  license_id: string;
  key_hint?: string | null;
  email?: string | null;
  product_id?: string;
  edition?: string;
  status: string;
  active_devices: number;
  max_devices: number;
  licensed_major_version?: number;
  purchased_at?: string | null;
  /** `perpetual` | `trial` */
  license_type?: string;
  /** 试用授权到期时间（买断授权为 null） */
  expires_at?: string | null;
}

export interface TrialSummary {
  pro_eligible: boolean;
  subscription_eligible: boolean;
}


export interface CloudQuotaSummary {
  quota_bytes: number;
  used_bytes?: number;
  max_attachment_bytes?: number;
  max_sync_devices?: number;
}

export interface AccountMeResponse {
  account: AccountProfile;
  identities: AccountIdentity[];
  subscription: SubscriptionInfo | null;
  licenses: PerpetualLicenseSummary[];
  cloud_quota?: CloudQuotaSummary | null;
  auth_method?: 'wechat' | 'email' | string;
  is_admin_account?: boolean;
  is_admin?: boolean;
  /** 双轨试用资格摘要（Pro 90 天 / 云同步订阅 30 天） */
  trial_summary?: TrialSummary;
}

export interface CheckoutPlan {
  plan_code: string;
  kind: 'perpetual_license' | 'cloud_subscription' | 'credit_pack' | string;
  title: string;
  amount_minor: number;
  currency: string;
  period_days: number | null;
  credits?: number;
  quota_bytes?: number | null;
  max_attachment_bytes?: number | null;
  max_sync_devices?: number | null;
  max_devices?: number | null;
}

export interface CheckoutConfigResponse {
  product_id: string;
  product_title: string;
  edition: 'cn' | 'global' | string;
  amount_minor?: number | null;
  currency: string;
  max_devices?: number;
  licensed_major_version?: number;
  providers: string[];
  plans?: CheckoutPlan[];
  wechat_login_enabled?: boolean;
  email_login_enabled?: boolean;
  enabled_notify_channels?: string[];
  min_credit_purchase?: number;
  grace_days?: number;
  data_retention_days?: number;
  /** 是否开放双轨试用（Pro 90 天 / 云同步订阅 30 天） */
  trial_enabled?: boolean;
  trial_pro_days?: number;
  trial_subscription_days?: number;
  /** 服务端启用 Turnstile 时下发 Site Key；为空则前端绝不加载任何外部脚本 */
  turnstile_site_key?: string | null;
}

// ---------------------------------------------------------------------------
// 双轨试用（Pro 90 天 / 云同步订阅 30 天）
// ---------------------------------------------------------------------------

export interface TrialEligibilityPro {
  eligible: boolean;
  reason?: string;
  /** 已登录账号绑定的邮箱（可直接免 OTP 领码） */
  bound_email?: string;
}

export interface TrialEligibilitySubscription {
  eligible: boolean;
  reason?: string;
  logged_in: boolean;
}

export interface TrialEligibilityResponse {
  turnstile_site_key: string | null;
  pro: TrialEligibilityPro;
  subscription: TrialEligibilitySubscription;
}

export interface ProTrialOtpResponse {
  success?: boolean;
  expires_in_secs: number;
}

export interface ProTrialClaimRequest {
  email?: string;
  otp?: string;
  device_ticket?: string;
  turnstile_token?: string;
}

export interface ProTrialClaimResponse {
  success?: boolean;
  license_key: string;
  key_hint?: string;
  expires_at: string;
  emailed: boolean;
}

export interface SubscriptionTrialClaimRequest {
  device_ticket?: string;
  turnstile_token?: string;
}

export interface SubscriptionTrialClaimResponse {
  success?: boolean;
  subscription: SubscriptionInfo;
}


export interface CreateOrderRequest {
  provider: string;
  plan_code?: string;
  credits?: number;
  email?: string;
  return_url?: string;
}

export interface CreateOrderResponse {
  success?: boolean;
  order_id: string;
  out_trade_no: string;
  provider: string;
  mode: 'redirect' | 'qr' | 'native' | string;
  amount_minor: number;
  currency: string;
  pay_url?: string | null;
  qr_code?: string | null;
  expires_at: string;
  status_token: string;
}

export interface OrderStatusResponse {
  success?: boolean;
  order_id: string;
  out_trade_no: string;
  provider: string;
  payment_status: 'pending' | 'paid' | 'refunded' | 'expired' | string;
  order_kind?: string;
  plan_code?: string | null;
  amount_minor: number;
  refunded_amount_minor?: number;
  currency: string;
  email_masked?: string | null;
  created_at: string;
  paid_at?: string | null;
  refunded_at?: string | null;
}

export interface OrderRefundSummary {
  id: string;
  out_refund_no: string;
  refund_kind: 'full' | 'prorated' | string;
  amount_minor: number;
  currency: string;
  deduct_days: number;
  status: 'processing' | 'succeeded' | 'failed' | string;
  created_at: string;
  completed_at?: string | null;
}

export interface OrderHistoryItem {
  order_id: string;
  out_trade_no: string;
  provider: string;
  order_kind?: string;
  plan_code?: string | null;
  plan_title?: string | null;
  period_days?: number | null;
  credit_units?: number | null;
  amount_minor: number;
  refunded_amount_minor?: number;
  currency: string;
  payment_status: string;
  period_starts_at?: string | null;
  period_ends_at?: string | null;
  can_self_refund?: boolean;
  refunds?: OrderRefundSummary[];
  created_at: string;
  paid_at?: string | null;
  refunded_at?: string | null;
}

export interface RefundPreviewResponse {
  success?: boolean;
  provider?: string;
  payment_status?: string;
  out_trade_no: string;
  order_kind: string;
  plan_code?: string | null;
  eligible: boolean;
  reason_code?: string | null;
  message: string;
  refund_kind: 'full' | 'prorated' | string;
  is_cooling_off: boolean;
  is_future_period: boolean;
  original_amount_minor: number;
  already_refunded_minor: number;
  refund_amount_minor: number;
  currency: string;
  total_days: number;
  used_days: number;
  refundable_days: number;
  deduct_days: number;
  consumed_credit_units?: number;
  projected_subscription_status?: string | null;
  projected_subscription_expires_at?: string | null;
}

export interface CreditsPricingResponse {
  success?: boolean;
  units_per_credit: number;
  channels: {
    email: { units: number; credits: number };
    sms: { units: number; credits: number };
  };
  bonus_units_per_cycle: number;
  price_minor: number;
  price_minor_subscriber: number;
  presets: number[];
  min_credits: number;
  max_credits: number;
  purchased_ttl_days: number;
  low_balance_units: number;
  subscriber_discount: boolean;
}

export interface CreditLot {
  id: string;
  account_id: string;
  source: 'subscription_bonus' | 'purchased' | 'admin_adjust' | string;
  order_id?: string | null;
  cycle_index?: number | null;
  initial_units: number;
  remaining_units: number;
  status: 'active' | 'exhausted' | 'expired' | 'revoked' | string;
  starts_at: string;
  expires_at: string;
  note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreditLedgerEntry {
  id: string;
  account_id: string;
  lot_id?: string | null;
  delivery_id?: string | null;
  order_id?: string | null;
  entry_kind:
    | 'grant_bonus'
    | 'purchase'
    | 'consume'
    | 'refund'
    | 'expire'
    | 'revoke'
    | 'admin_adjust'
    | string;
  delta_units: number;
  balance_after_units: number;
  reason: string;
  actor?: string | null;
  created_at: string;
}

export interface CreditsBalanceResponse {
  success?: boolean;
  balance_units: number;
  balance_credits: number;
  bonus_units: number;
  purchased_units: number;
  bonus_expires_at?: string | null;
  purchased_expires_at?: string | null;
  low_balance: boolean;
  lots: CreditLot[];
}

export interface NotifyTargetRecord {
  id: string;
  account_id: string;
  channel: 'email' | 'sms' | string;
  notify_endpoint_id: string;
  masked_address: string;
  state: 'pending' | 'active' | string;
  source: 'primary_email' | 'custom' | string;
  created_at: string;
  updated_at: string;
}

export interface NotifyTargetsResponse {
  success?: boolean;
  primary_email?: string | null;
  targets: NotifyTargetRecord[];
  prefs: { allow_title: boolean };
  official_available: boolean;
  enabled_notify_channels?: string[];
}

export interface BindNotifyTargetResponse {
  success?: boolean;
  target: NotifyTargetRecord;
  verification?: {
    required?: boolean;
    expiresAt?: string;
    hint?: string;
  } | null;
  reused?: boolean;
}

export interface NotifyDeliveryItem {
  id: string;
  channel: 'email' | 'sms' | string;
  state: 'queued' | 'deferred' | 'sending' | 'delivered' | 'dead' | 'canceled' | string;
  attempts: number;
  scheduledAt: string;
  nextAttemptAt?: string | null;
  sentAt?: string | null;
  providerMessageId?: string | null;
  lastError?: { code: string; message: string } | null;
}

export interface SubmitRefundResponse {
  success?: boolean;
  status: 'succeeded' | 'processing' | string;
  payment_status: string;
  refunded_amount_minor: number;
  refund: OrderRefundSummary;
  subscription?: SubscriptionInfo | null;
}

export interface SuccessResponse {
  success: boolean;
}

// ---------------------------------------------------------------------------
// Error handling & mapping
// ---------------------------------------------------------------------------

export function mapErrorCodeToMessage(
  code?: string | null,
  fallback?: string | null,
  locale?: UiLocale,
): string {
  const dict = getDictionary(locale ?? getActiveLocale());
  const errorsMap = dict.errors as Record<string, string>;
  if (code && errorsMap[code]) {
    return errorsMap[code];
  }
  if (fallback && fallback.trim().length > 0) {
    return fallback;
  }
  return dict.errors.unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly serverMessage: string;

  constructor(status: number, code: string, serverMessage = '', locale?: UiLocale) {
    const friendly = mapErrorCodeToMessage(code, serverMessage, locale);
    super(friendly);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.serverMessage = serverMessage;
  }
}

// ---------------------------------------------------------------------------
// Security helpers: CSRF cookie & safe redirect path
// ---------------------------------------------------------------------------

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function getCsrfToken(cookieSource?: string): string | null {
  const rawCookie =
    typeof cookieSource === 'string'
      ? cookieSource
      : typeof document !== 'undefined'
        ? document.cookie
        : '';
  if (!rawCookie) return null;

  const parts = rawCookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === 'zeru_csrf') {
      const value = trimmed.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(value) || null;
      } catch {
        return value || null;
      }
    }
  }
  return null;
}

/**
 * Sanitizes a `next` redirect path so only relative `/app/...` paths on the
 * same origin are accepted (prevents open-redirect / protocol-relative / path traversal).
 */
export function safeNextPath(
  next: string | null | undefined,
  fallback = '/app/account',
): string {
  if (!next || typeof next !== 'string') return fallback;
  const trimmed = next.trim();
  if (!trimmed) return fallback;

  // Reject control characters, backslashes, protocol-relative URLs, or full URLs
  if (/[\r\n\t\\]/.test(trimmed) || trimmed.startsWith('//')) {
    return fallback;
  }
  if (!trimmed.startsWith('/app')) {
    return fallback;
  }
  if (
    trimmed !== '/app' &&
    !trimmed.startsWith('/app/') &&
    !trimmed.startsWith('/app?')
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'https://zeru.local');
    if (parsed.origin !== 'https://zeru.local') {
      return fallback;
    }
    if (parsed.pathname !== '/app' && !parsed.pathname.startsWith('/app/')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Converts a `/app/...` path into a React Router path relative to `basename="/app"`.
 */
export function toRouterPath(safeAppPath: string): string {
  const sanitized = safeNextPath(safeAppPath, '/app/account');
  const stripped = sanitized.slice('/app'.length);
  if (!stripped || stripped === '/') return '/account';
  if (stripped.startsWith('?')) return `/account${stripped}`;
  return stripped;
}

export function wechatLoginUrl(
  next?: string | null,
  mode: 'login' | 'bind' = 'login',
): string {
  const safeNext = safeNextPath(next, '/app/account');
  return `/api/v1/auth/wechat/start?next=${encodeURIComponent(safeNext)}&mode=${mode}`;
}

// ---------------------------------------------------------------------------
// Core fetch wrapper
// ---------------------------------------------------------------------------

export async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (MUTATING_METHODS.has(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers['X-Zeru-CSRF'] = csrf;
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    const dict = getDictionary(getActiveLocale());
    throw new ApiError(0, 'network_error', dict.errors.network_error);
  }

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errCode =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      (response.status === 401
        ? 'unauthorized'
        : response.status === 429
          ? 'rate_limited'
          : 'unknown');
    const serverMsg =
      (parsed && typeof parsed.message === 'string' && parsed.message) || '';
    throw new ApiError(response.status, errCode, serverMsg);
  }

  return (parsed ?? {}) as T;
}

// ---------------------------------------------------------------------------
// REST API endpoints
// ---------------------------------------------------------------------------

export async function getAccountMe(): Promise<AccountMeResponse> {
  const raw = await requestJson<Record<string, unknown>>('/api/v1/account/me');
  const trialSummary = normalizeTrialSummary(raw.trial_summary);
  // Normalize gracefully if backend returns nested { account, ... } or top-level profile fields
  if (raw.account && typeof raw.account === 'object') {
    return {
      account: raw.account as AccountProfile,
      identities: Array.isArray(raw.identities) ? (raw.identities as AccountIdentity[]) : [],
      subscription: (raw.subscription as SubscriptionInfo | null | undefined) ?? null,
      licenses: Array.isArray(raw.licenses) ? (raw.licenses as PerpetualLicenseSummary[]) : [],
      cloud_quota: (raw.cloud_quota as CloudQuotaSummary | null | undefined) ?? null,
      auth_method: (raw.auth_method as string | undefined) ?? undefined,
      is_admin_account: Boolean(raw.is_admin_account),
      is_admin: Boolean(raw.is_admin),
      trial_summary: trialSummary,
    };
  }
  return {
    account: {
      id: String(raw.id ?? ''),
      display_name: String(raw.display_name ?? ''),
      avatar_url: (raw.avatar_url as string | null | undefined) ?? null,
      primary_email: (raw.primary_email as string | null | undefined) ?? null,
      status: (raw.status as string | undefined) ?? undefined,
      created_at: (raw.created_at as string | undefined) ?? undefined,
    },
    identities: Array.isArray(raw.identities) ? (raw.identities as AccountIdentity[]) : [],
    subscription: (raw.subscription as SubscriptionInfo | null | undefined) ?? null,
    licenses: Array.isArray(raw.licenses) ? (raw.licenses as PerpetualLicenseSummary[]) : [],
    cloud_quota: (raw.cloud_quota as CloudQuotaSummary | null | undefined) ?? null,
    auth_method: (raw.auth_method as string | undefined) ?? undefined,
    is_admin_account: Boolean(raw.is_admin_account),
    is_admin: Boolean(raw.is_admin),
    trial_summary: trialSummary,
  };
}

function normalizeTrialSummary(raw: unknown): TrialSummary | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  return {
    pro_eligible: Boolean(record.pro_eligible),
    subscription_eligible: Boolean(record.subscription_eligible),
  };
}


export async function logout(): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>('/api/v1/auth/logout', { method: 'POST' });
}

export async function requestEmailLoginOtp(email: string): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>('/api/v1/auth/email/request-otp', {
    method: 'POST',
    body: { email },
  });
}

export async function verifyEmailLoginOtp(
  email: string,
  code: string,
): Promise<AccountMeResponse | SuccessResponse> {
  return requestJson<AccountMeResponse | SuccessResponse>('/api/v1/auth/email/verify', {
    method: 'POST',
    body: { email, code },
  });
}

export async function requestBindEmailOtp(email: string): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>('/api/v1/account/bind-email/request-otp', {
    method: 'POST',
    body: { email },
  });
}

export async function confirmBindEmailOtp(
  email: string,
  code: string,
): Promise<AccountMeResponse | SuccessResponse> {
  return requestJson<AccountMeResponse | SuccessResponse>(
    '/api/v1/account/bind-email/confirm',
    {
      method: 'POST',
      body: { email, code },
    },
  );
}

export async function unbindIdentity(provider: string): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>(
    `/api/v1/account/identities/${encodeURIComponent(provider)}`,
    { method: 'DELETE' },
  );
}

export interface ApproveDesktopTicketOptions {
  claim_subscription_trial?: boolean;
  turnstile_token?: string;
}

export async function approveDesktopTicket(
  ticketId: string,
  options?: ApproveDesktopTicketOptions,
): Promise<SuccessResponse> {
  const body =
    options && (options.claim_subscription_trial || options.turnstile_token)
      ? {
          claim_subscription_trial: Boolean(options.claim_subscription_trial),
          turnstile_token: options.turnstile_token,
        }
      : undefined;
  return requestJson<SuccessResponse>(
    `/api/v1/auth/desktop/tickets/${encodeURIComponent(ticketId)}/approve`,
    { method: 'POST', body },
  );
}


export async function getCheckoutConfig(): Promise<CheckoutConfigResponse> {
  return requestJson<CheckoutConfigResponse>('/api/v1/checkout/config');
}

export async function createOrder(
  req: CreateOrderRequest,
): Promise<CreateOrderResponse> {
  return requestJson<CreateOrderResponse>('/api/v1/orders', {
    method: 'POST',
    body: req,
  });
}

export async function getOrderStatus(
  outTradeNo: string,
  token: string,
): Promise<OrderStatusResponse> {
  return requestJson<OrderStatusResponse>(
    `/api/v1/orders/${encodeURIComponent(outTradeNo)}/status?token=${encodeURIComponent(token)}`,
  );
}

export async function getOrders(): Promise<OrderHistoryItem[]> {
  const raw = await requestJson<{ orders?: OrderHistoryItem[] } | OrderHistoryItem[]>(
    '/api/v1/orders',
  );
  if (Array.isArray(raw)) {
    return raw;
  }
  return Array.isArray(raw.orders) ? raw.orders : [];
}

export async function getOrderRefundPreview(
  outTradeNo: string,
): Promise<RefundPreviewResponse> {
  return requestJson<RefundPreviewResponse>(
    `/api/v1/orders/${encodeURIComponent(outTradeNo)}/refund-preview`,
  );
}

export async function submitOrderRefund(
  outTradeNo: string,
  reason?: string,
): Promise<SubmitRefundResponse> {
  const trimmed = reason?.trim();
  return requestJson<SubmitRefundResponse>(
    `/api/v1/orders/${encodeURIComponent(outTradeNo)}/refund`,
    {
      method: 'POST',
      body: trimmed ? { reason: trimmed } : {},
    },
  );
}

export async function getCreditsPricing(): Promise<CreditsPricingResponse> {
  return requestJson<CreditsPricingResponse>('/api/v1/credits/pricing');
}

export async function getCreditsBalance(): Promise<CreditsBalanceResponse> {
  return requestJson<CreditsBalanceResponse>('/api/v1/credits/balance');
}

export async function getCreditsLedger(limit = 50, offset = 0): Promise<CreditLedgerEntry[]> {
  const res = await requestJson<{ entries?: CreditLedgerEntry[] }>(
    `/api/v1/credits/ledger?limit=${limit}&offset=${offset}`,
  );
  return Array.isArray(res.entries) ? res.entries : [];
}

export async function getNotifyTargets(): Promise<NotifyTargetsResponse> {
  const res = await requestJson<NotifyTargetsResponse>('/api/v1/notify/targets');
  return {
    ...res,
    targets: Array.isArray(res.targets) ? res.targets : [],
    prefs: res.prefs ?? { allow_title: false },
    official_available: Boolean(res.official_available),
  };
}

export async function bindNotifyTarget(
  channel: 'email' | 'sms',
  address: string,
  label?: string,
): Promise<BindNotifyTargetResponse> {
  return requestJson<BindNotifyTargetResponse>('/api/v1/notify/targets', {
    method: 'POST',
    body: label ? { channel, address, label } : { channel, address },
  });
}

export async function verifyNotifyTarget(
  channel: 'email' | 'sms',
  code: string,
): Promise<{ success: boolean; state: string }> {
  return requestJson<{ success: boolean; state: string }>(
    `/api/v1/notify/targets/${encodeURIComponent(channel)}/verify`,
    {
      method: 'POST',
      body: { code },
    },
  );
}

export async function unbindNotifyTarget(channel: 'email' | 'sms'): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>(`/api/v1/notify/targets/${encodeURIComponent(channel)}`, {
    method: 'DELETE',
  });
}

export async function updateNotifyPrefs(
  allowTitle: boolean,
): Promise<{ success: boolean; allow_title: boolean }> {
  return requestJson<{ success: boolean; allow_title: boolean }>('/api/v1/notify/prefs', {
    method: 'PATCH',
    body: { allowTitle },
  });
}

export async function getNotifyDeliveries(limit = 20): Promise<NotifyDeliveryItem[]> {
  const res = await requestJson<{ deliveries?: NotifyDeliveryItem[] }>(
    `/api/v1/notify/deliveries?limit=${limit}`,
  );
  return Array.isArray(res.deliveries) ? res.deliveries : [];
}

// ---------------------------------------------------------------------------
// 双轨试用接口（DESIGN.md §5.1）
// ---------------------------------------------------------------------------

export async function getTrialEligibility(
  options?: string | { deviceTicket?: string; desktopTicket?: string },
): Promise<TrialEligibilityResponse> {
  const params = new URLSearchParams();
  if (typeof options === 'string') {
    if (options.trim()) params.set('device_ticket', options.trim());
  } else if (options) {
    if (options.deviceTicket?.trim()) params.set('device_ticket', options.deviceTicket.trim());
    if (options.desktopTicket?.trim()) params.set('desktop_ticket', options.desktopTicket.trim());
  }
  const qs = params.toString();
  const query = qs ? `?${qs}` : '';
  const raw = await requestJson<TrialEligibilityResponse>(
    `/api/v1/trials/eligibility${query}`,
  );
  return {
    turnstile_site_key: raw?.turnstile_site_key ?? null,
    pro: {
      eligible: Boolean(raw?.pro?.eligible),
      reason: raw?.pro?.reason ?? undefined,
      bound_email: raw?.pro?.bound_email ?? undefined,
    },
    subscription: {
      eligible: Boolean(raw?.subscription?.eligible),
      reason: raw?.subscription?.reason ?? undefined,
      logged_in: Boolean(raw?.subscription?.logged_in),
    },
  };
}

export async function requestProTrialOtp(
  email: string,
  turnstileToken?: string,
): Promise<ProTrialOtpResponse> {
  return requestJson<ProTrialOtpResponse>('/api/v1/trials/pro/request-otp', {
    method: 'POST',
    body: turnstileToken ? { email, turnstile_token: turnstileToken } : { email },
  });
}

export async function claimProTrial(
  payload: ProTrialClaimRequest,
): Promise<ProTrialClaimResponse> {
  return requestJson<ProTrialClaimResponse>('/api/v1/trials/pro/claim', {
    method: 'POST',
    body: payload,
  });
}

export async function claimSubscriptionTrial(
  payload: SubscriptionTrialClaimRequest = {},
): Promise<SubscriptionTrialClaimResponse> {
  const body: Record<string, string> = {};
  if (payload.device_ticket) body.device_ticket = payload.device_ticket;
  if (payload.turnstile_token) body.turnstile_token = payload.turnstile_token;
  return requestJson<SubscriptionTrialClaimResponse>('/api/v1/trials/subscription/claim', {
    method: 'POST',
    body,
  });
}

