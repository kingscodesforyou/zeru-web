import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createAdminLicense,
  deactivateAdminLicenseDevice,
  getAdminLicenseDevices,
  getAdminLicenses,
  setAdminLicenseStatus,
  type AdminLicenseDevice,
  type AdminLicenseRow,
} from '../../adminApi';
import { ApiError } from '../../api';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../../utils/format';

interface AdminLicensesTabProps {
  onChanged?: () => void;
}

export function AdminLicensesTab({ onChanged }: AdminLicensesTabProps) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [licenses, setLicenses] = useState<AdminLicenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createEmail, setCreateEmail] = useState('');
  const [createMaxDevices, setCreateMaxDevices] = useState('3');
  const [createAccountId, setCreateAccountId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [expandedLicenseId, setExpandedLicenseId] = useState<string | null>(null);
  const [devicesByLicense, setDevicesByLicense] = useState<Record<string, AdminLicenseDevice[]>>({});
  const [devicesLoadingId, setDevicesLoadingId] = useState<string | null>(null);
  const [busyLicenseId, setBusyLicenseId] = useState<string | null>(null);

  const loadLicenses = useCallback(
    async (q: string, status: string, licenseType = '') => {
      setLoading(true);
      setError(null);
      try {
        const list = await getAdminLicenses(
          q.trim() || undefined,
          status || undefined,
          undefined,
          licenseType || undefined,
        );
        setLicenses(list);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.errors.unknown);
      } finally {
        setLoading(false);
      }
    },
    [t.errors.unknown],
  );

  const reload = useCallback(
    () => loadLicenses(query, statusFilter, typeFilter),
    [loadLicenses, query, statusFilter, typeFilter],
  );

  useEffect(() => {
    void loadLicenses('', '', '');
  }, [loadLicenses]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void reload();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const email = createEmail.trim();
    const maxDevices = Number.parseInt(createMaxDevices, 10);
    if (!email || !Number.isFinite(maxDevices) || maxDevices <= 0) {
      setError(t.errors.invalid_input);
      return;
    }

    setCreating(true);
    setError(null);
    setNotice(null);
    setCopied(false);
    try {
      const res = await createAdminLicense({
        email,
        max_devices: maxDevices,
        account_id: createAccountId.trim() || undefined,
      });
      setCreatedKey(res.license_key);
      setCreateEmail('');
      setCreateAccountId('');
      await loadLicenses(query, statusFilter, typeFilter);
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setCreating(false);
    }
  };

  const handleCopyKey = async () => {
    if (!createdKey) return;
    try {
      await navigator.clipboard?.writeText(createdKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleDevices = async (licenseId: string) => {
    if (expandedLicenseId === licenseId) {
      setExpandedLicenseId(null);
      return;
    }
    setExpandedLicenseId(licenseId);
    setDevicesLoadingId(licenseId);
    setError(null);
    try {
      const devices = await getAdminLicenseDevices(licenseId);
      setDevicesByLicense((prev) => ({ ...prev, [licenseId]: devices }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setDevicesLoadingId(null);
    }
  };

  const handleDeactivateDevice = async (licenseId: string, activationId: string) => {
    setBusyLicenseId(licenseId);
    setError(null);
    setNotice(null);
    try {
      await deactivateAdminLicenseDevice(licenseId, activationId);
      const devices = await getAdminLicenseDevices(licenseId);
      setDevicesByLicense((prev) => ({ ...prev, [licenseId]: devices }));
      setNotice(t.admin.licenses.deviceDeactivated);
      await loadLicenses(query, statusFilter, typeFilter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setBusyLicenseId(null);
    }
  };

  const handleStatusChange = async (licenseId: string, nextStatus: 'active' | 'revoked') => {
    setBusyLicenseId(licenseId);
    setError(null);
    setNotice(null);
    try {
      await setAdminLicenseStatus(licenseId, nextStatus);
      setNotice(t.admin.licenses.statusChanged);
      await loadLicenses(query, statusFilter, typeFilter);
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.errors.unknown);
    } finally {
      setBusyLicenseId(null);
    }
  };

  return (
    <div className="stack-gap">
      <div className="card">
        <h2 className="card-title">{t.admin.licenses.createTitle}</h2>
        {createdKey && (
          <div className="key-once-box">
            <div>
              <div>{t.admin.licenses.createdKeyBanner}</div>
              <code>{createdKey}</code>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyKey}>
              {copied ? t.admin.licenses.copiedKey : t.admin.licenses.copyKey}
            </button>
          </div>
        )}
        <form onSubmit={handleCreate} className="admin-form-grid">
          <div className="field">
            <label htmlFor="admin-license-email">{t.login.emailLabel}</label>
            <input
              id="admin-license-email"
              className="input"
              type="email"
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              placeholder={t.admin.licenses.emailPlaceholder}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-license-max-devices">{t.admin.licenses.maxDevicesLabel}</label>
            <input
              id="admin-license-max-devices"
              className="input"
              type="number"
              min={1}
              max={20}
              value={createMaxDevices}
              onChange={(e) => setCreateMaxDevices(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-license-account-id">{t.admin.accounts.accountIdLabel}</label>
            <input
              id="admin-license-account-id"
              className="input"
              value={createAccountId}
              onChange={(e) => setCreateAccountId(e.target.value)}
              placeholder={t.admin.licenses.accountIdPlaceholder}
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? t.admin.licenses.creating : t.admin.licenses.createBtn}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <form onSubmit={handleSearch} className="admin-toolbar">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.admin.licenses.searchPlaceholder}
            aria-label={t.admin.licenses.searchPlaceholder}
          />
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t.admin.licenses.statusAll}
          >
            <option value="">{t.admin.licenses.statusAll}</option>
            <option value="active">active</option>
            <option value="revoked">revoked</option>
            <option value="refunded">refunded</option>
          </select>
          <select
            className="input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={t.admin.licenses.typeFilterLabel}
          >
            <option value="">{t.admin.licenses.typeAll}</option>
            <option value="perpetual">{t.admin.licenses.typePerpetual}</option>
            <option value="trial">{t.admin.licenses.typeTrial}</option>
          </select>
          <button type="submit" className="btn btn-secondary" disabled={loading}>
            {t.admin.accounts.searchBtn}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        {loading ? (
          <p className="muted">{t.common.loadingDots}</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>{t.admin.licenses.colIdKey}</th>
                  <th>{t.admin.licenses.colType}</th>
                  <th>{t.login.emailLabel}</th>
                  <th>{t.admin.licenses.maxDevicesLabel}</th>
                  <th>{t.account.orders.status}</th>
                  <th>{t.account.orders.time}</th>
                  <th>{t.account.orders.action}</th>
                </tr>
              </thead>
              <tbody>
                {licenses.map((lic) => {
                  const isExpanded = expandedLicenseId === lic.id;
                  const devices = devicesByLicense[lic.id] ?? [];
                  const isTrialLicense = lic.license_type === 'trial';
                  return (
                    <tr key={lic.id}>
                      <td>
                        <div>
                          <code>{lic.id}</code>
                        </div>
                        <div className="muted">{lic.key_hint}</div>
                        {lic.source_ip && (
                          <div className="muted">
                            {t.admin.licenses.colSourceIp}: {lic.source_ip}
                          </div>
                        )}
                        {lic.os_id_hmac_prefix && (
                          <div className="muted">
                            {t.admin.licenses.colOsHash}: {lic.os_id_hmac_prefix}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            isTrialLicense ? 'badge-warn' : 'badge-neutral'
                          }`}
                        >
                          {isTrialLicense
                            ? t.admin.licenses.trialBadge
                            : t.admin.licenses.perpetualBadge}
                        </span>
                      </td>
                      <td>
                        <div>{lic.email}</div>
                        {lic.account_id && <div className="muted">{lic.account_id}</div>}
                      </td>
                      <td>
                        {lic.active_devices} / {lic.max_devices}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            lic.status === 'active' ? 'badge-success' : 'badge-danger'
                          }`}
                        >
                          {lic.status}
                        </span>
                      </td>
                      <td>
                        <div>{formatDateTime(lic.purchased_at, locale)}</div>
                        {lic.expires_at && (
                          <div className="muted">
                            {t.admin.licenses.colExpires}:{' '}
                            {formatDateTime(lic.expires_at, locale)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handleToggleDevices(lic.id)}
                          >
                            {isExpanded
                              ? t.admin.licenses.hideDevices
                              : `${t.admin.licenses.devicesBtn} (${lic.active_devices})`}
                          </button>
                          {lic.status === 'active' ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busyLicenseId === lic.id}
                              onClick={() => void handleStatusChange(lic.id, 'revoked')}
                            >
                              {t.admin.licenses.revokeBtn}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyLicenseId === lic.id}
                              onClick={() => void handleStatusChange(lic.id, 'active')}
                            >
                              {t.admin.licenses.restoreBtn}
                            </button>
                          )}
                        </div>
                        {isExpanded && (
                          <div className="admin-subpanel">
                            {devicesLoadingId === lic.id ? (
                              <p className="muted">{t.common.loadingDots}</p>
                            ) : devices.length === 0 ? (
                              <p className="muted">{t.admin.licenses.noDevices}</p>
                            ) : (
                              <div className="stack-gap-sm">
                                {devices.map((dev) => (
                                  <div key={dev.activation_id} className="kv-row">
                                    <div>
                                      <strong>{dev.device_name || dev.platform}</strong>{' '}
                                      <span className="muted">
                                        ({dev.platform} · {dev.app_version})
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="btn btn-danger btn-sm"
                                      disabled={busyLicenseId === lic.id}
                                      onClick={() =>
                                        void handleDeactivateDevice(lic.id, dev.activation_id)
                                      }
                                    >
                                      {t.admin.licenses.deactivateBtn}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
