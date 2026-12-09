import {
  requestJson,
  type AccountIdentity,
  type AccountProfile,
  type CheckoutPlan,
  type CreditLedgerEntry,
  type CreditLot,
  type OrderRefundSummary,
  type RefundPreviewResponse,
  type SubmitRefundResponse,
  type SubscriptionInfo,
} from './api';

export interface AdminAuditLog {
  id: string;
  license_id?: string | null;
  action: string;
  device_hash?: string | null;
  detail?: string | null;
  created_at: string;
}

export interface AdminOverviewStats {
  total_accounts: number;
  active_subscriptions: number;
  grace_subscriptions: number;
  frozen_subscriptions: number;
  active_licenses: number;
  revoked_licenses: number;
  refunded_licenses: number;
  paid_orders: number;
  gross_paid_minor: number;
  total_refunded_minor: number;
  net_revenue_minor: number;
  pending_refunds: number;
  recent_audits: AdminAuditLog[];
}

export interface AdminAccountRow {
  account: AccountProfile;
  identities: AccountIdentity[];
  subscription: SubscriptionInfo | null;
  license_count: number;
  order_count: number;
}

export interface AdminLicenseRow {
  id: string;
  key_hint: string;
  email: string;
  product_id: string;
  edition: string;
  license_type: string;
  status: string;
  active_devices: number;
  max_devices: number;
  licensed_major_version: number;
  features: string[];
  updates_until?: string | null;
  order_id?: string | null;
  account_id?: string | null;
  purchased_at: string;
  created_at: string;
  updated_at: string;
  revoked_at?: string | null;
  /** 试用授权到期时间（买断授权为 null） */
  expires_at?: string | null;
  /** 领取/签发来源 IP，用于试用防滥用审计 */
  source_ip?: string | null;
  /** 服务端 os_id_hmac 前 12 位，仅用于审计排查（不可逆） */
  os_id_hmac_prefix?: string | null;
}

export interface AdminLicenseDevice {
  activation_id: string;
  device_name: string;
  platform: string;
  app_version: string;
  activated_at: string;
  last_seen_at: string;
}

export interface AdminOrderRow {
  order_id: string;
  out_trade_no: string;
  provider: string;
  provider_trade_no?: string | null;
  email: string;
  account_id?: string | null;
  order_kind: string;
  plan_code?: string | null;
  period_days?: number | null;
  credit_units?: number | null;
  amount_minor: number;
  refunded_amount_minor: number;
  currency: string;
  payment_status: string;
  license_id?: string | null;
  period_starts_at?: string | null;
  period_ends_at?: string | null;
  created_at: string;
  paid_at?: string | null;
  refunded_at?: string | null;
  refunds?: OrderRefundSummary[];
}

export interface AdminRefundLedgerItem extends OrderRefundSummary {
  order_id: string;
  provider: string;
  provider_refund_no?: string | null;
  reason: string;
  initiated_by: string;
  error_message?: string | null;
}

export interface AdminRefundPreviewResponse extends RefundPreviewResponse {
  provider_supports_refund: boolean;
}

export interface AdminSystemInfo {
  active_key_id: string;
  public_keys: Array<{ key_id: string; public_key: string }>;
  checkout_providers: string[];
  wechat_login_enabled: boolean;
  grace_days: number;
  data_retention_days: number;
  default_max_devices: number;
  plans: CheckoutPlan[];
  admin_allowlist_counts: {
    wechat_unionids: number;
    account_ids: number;
    emails: number;
  };
}

function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export async function getAdminOverview(): Promise<AdminOverviewStats> {
  const res = await requestJson<{ stats: AdminOverviewStats }>('/api/v1/admin/overview');
  return res.stats;
}

export async function getAdminAccounts(q?: string, limit = 50): Promise<AdminAccountRow[]> {
  const res = await requestJson<{ accounts: AdminAccountRow[] }>(
    `/api/v1/admin/accounts${buildQuery({ q, limit })}`,
  );
  return res.accounts ?? [];
}

export async function grantAdminSubscription(
  accountId: string,
  planCode: string,
  days: number,
): Promise<SubscriptionInfo> {
  const res = await requestJson<{ subscription: SubscriptionInfo }>(
    '/api/v1/admin/subscriptions/grant',
    {
      method: 'POST',
      body: { account_id: accountId, plan_code: planCode, days },
    },
  );
  return res.subscription;
}

export async function getAdminLicenses(
  q?: string,
  status?: string,
  limit = 50,
  licenseType?: string,
): Promise<AdminLicenseRow[]> {
  const res = await requestJson<{ licenses: AdminLicenseRow[] }>(
    `/api/v1/admin/licenses${buildQuery({
      q,
      status,
      limit,
      license_type: licenseType,
    })}`,
  );
  return res.licenses ?? [];
}

export async function createAdminLicense(payload: {
  email: string;
  max_devices?: number;
  updates_until?: string;
  account_id?: string;
}): Promise<{ license_key: string; license: AdminLicenseRow }> {
  return requestJson<{ license_key: string; license: AdminLicenseRow }>(
    '/api/v1/admin/licenses',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function setAdminLicenseStatus(
  licenseId: string,
  status: 'active' | 'revoked' | 'refunded',
): Promise<void> {
  await requestJson(`/api/v1/admin/licenses/${encodeURIComponent(licenseId)}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

export async function getAdminLicenseDevices(licenseId: string): Promise<AdminLicenseDevice[]> {
  const res = await requestJson<{ devices: AdminLicenseDevice[] }>(
    `/api/v1/admin/licenses/${encodeURIComponent(licenseId)}/devices`,
  );
  return res.devices ?? [];
}

export async function deactivateAdminLicenseDevice(
  licenseId: string,
  activationId: string,
): Promise<void> {
  await requestJson(
    `/api/v1/admin/licenses/${encodeURIComponent(licenseId)}/devices/${encodeURIComponent(activationId)}/deactivate`,
    { method: 'POST' },
  );
}

export async function getAdminOrders(
  q?: string,
  status?: string,
  limit = 50,
): Promise<AdminOrderRow[]> {
  const res = await requestJson<{ orders: AdminOrderRow[] }>(
    `/api/v1/admin/orders${buildQuery({ q, status, limit })}`,
  );
  return res.orders ?? [];
}

export async function getAdminOrderRefundPreview(
  outTradeNo: string,
  opts: { force?: boolean; amount_minor?: number; deduct_days?: number } = {},
): Promise<AdminRefundPreviewResponse> {
  return requestJson<AdminRefundPreviewResponse>(
    `/api/v1/admin/orders/${encodeURIComponent(outTradeNo)}/refund-preview${buildQuery(opts)}`,
  );
}

export async function submitAdminOrderRefund(
  outTradeNo: string,
  payload: {
    reason?: string;
    force?: boolean;
    amount_minor?: number;
    deduct_days?: number;
    skip_gateway?: boolean;
  },
): Promise<SubmitRefundResponse> {
  return requestJson<SubmitRefundResponse>(
    `/api/v1/admin/orders/${encodeURIComponent(outTradeNo)}/refund`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function getAdminRefunds(limit = 50): Promise<AdminRefundLedgerItem[]> {
  const res = await requestJson<{ refunds: AdminRefundLedgerItem[] }>(
    `/api/v1/admin/refunds${buildQuery({ limit })}`,
  );
  return res.refunds ?? [];
}

export async function getAdminAuditLogs(
  q?: string,
  action?: string,
  limit = 100,
): Promise<AdminAuditLog[]> {
  const res = await requestJson<{ audits: AdminAuditLog[] }>(
    `/api/v1/admin/audit-logs${buildQuery({ q, action, limit })}`,
  );
  return res.audits ?? [];
}

export async function getAdminSystemInfo(): Promise<AdminSystemInfo> {
  const res = await requestJson<{ system: AdminSystemInfo }>('/api/v1/admin/system');
  return res.system;
}

export async function sendAdminTestEmail(to: string): Promise<void> {
  await requestJson('/api/v1/admin/system/test-email', {
    method: 'POST',
    body: { to },
  });
}

export interface AdminAccountCreditsResponse {
  success?: boolean;
  account_id: string;
  balance_units: number;
  balance_credits: number;
  bonus_units: number;
  purchased_units: number;
  bonus_expires_at?: string | null;
  purchased_expires_at?: string | null;
  lots: CreditLot[];
  entries: CreditLedgerEntry[];
}

export interface AdminCreditAdjustResponse {
  success?: boolean;
  account_id: string;
  balance_units: number;
  lot?: CreditLot | null;
}

export async function getAdminAccountCredits(
  accountId: string,
): Promise<AdminAccountCreditsResponse> {
  return requestJson<AdminAccountCreditsResponse>(
    `/api/v1/admin/accounts/${encodeURIComponent(accountId)}/credits`,
  );
}

export async function adjustAdminAccountCredits(
  accountId: string,
  payload: { units: number; reason: string; expiresDays?: number },
): Promise<AdminCreditAdjustResponse> {
  return requestJson<AdminCreditAdjustResponse>(
    `/api/v1/admin/accounts/${encodeURIComponent(accountId)}/credits/adjust`,
    {
      method: 'POST',
      body: payload,
    },
  );
}
