import { zh } from './i18n/zh';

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
}

export interface CheckoutPlan {
  plan_code: string;
  kind: 'perpetual_license' | 'cloud_subscription' | string;
  title: string;
  amount_minor: number;
  currency: string;
  period_days: number | null;
  quota_bytes?: number | null;
  max_attachment_bytes?: number | null;
  max_sync_devices?: number | null;
  max_devices?: number | null;
}

export interface CheckoutConfigResponse {
  product_id: string;
  product_title: string;
  edition: string;
  amount_minor?: number | null;
  currency: string;
  max_devices?: number;
  licensed_major_version?: number;
  providers: string[];
  plans?: CheckoutPlan[];
  wechat_login_enabled?: boolean;
  grace_days?: number;
  data_retention_days?: number;
}

export interface CreateOrderRequest {
  provider: string;
  plan_code?: string;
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
  projected_subscription_status?: string | null;
  projected_subscription_expires_at?: string | null;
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

export function mapErrorCodeToMessage(code?: string | null, fallback?: string | null): string {
  if (code && zh.errors[code]) {
    return zh.errors[code];
  }
  if (fallback && fallback.trim().length > 0) {
    return fallback;
  }
  return zh.errors.unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly serverMessage: string;

  constructor(status: number, code: string, serverMessage = '') {
    const friendly = mapErrorCodeToMessage(code, serverMessage);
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
    const parsed = new URL(trimmed, 'https://zeru.zhuriver.com');
    if (parsed.origin !== 'https://zeru.zhuriver.com') {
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
    throw new ApiError(0, 'network_error', zh.errors.network_error);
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

export async function approveDesktopTicket(ticketId: string): Promise<SuccessResponse> {
  return requestJson<SuccessResponse>(
    `/api/v1/auth/desktop/tickets/${encodeURIComponent(ticketId)}/approve`,
    { method: 'POST' },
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
