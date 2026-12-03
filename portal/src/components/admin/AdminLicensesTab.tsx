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
import { zh } from '../../i18n/zh';
import { formatDateTime } from '../../utils/format';

interface AdminLicensesTabProps {
  onChanged?: () => void;
}

export function AdminLicensesTab({ onChanged }: AdminLicensesTabProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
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

  const loadLicenses = useCallback(async (q: string, status: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await getAdminLicenses(q.trim() || undefined, status || undefined);
      setLicenses(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLicenses('', '');
  }, [loadLicenses]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadLicenses(query, statusFilter);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const email = createEmail.trim();
    const maxDevices = Number.parseInt(createMaxDevices, 10);
    if (!email || !Number.isFinite(maxDevices) || maxDevices <= 0) {
      setError(zh.errors.invalid_input);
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
      await loadLicenses(query, statusFilter);
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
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
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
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
      setNotice(zh.admin.licenses.deviceDeactivated);
      await loadLicenses(query, statusFilter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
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
      setNotice(zh.admin.licenses.statusChanged);
      await loadLicenses(query, statusFilter);
      onChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : zh.errors.unknown);
    } finally {
      setBusyLicenseId(null);
    }
  };

  return (
    <div className="stack-gap">
      <div className="card">
        <h2 className="card-title">{zh.admin.licenses.createTitle}</h2>
        {createdKey && (
          <div className="key-once-box">
            <div>
              <div>{zh.admin.licenses.createdKeyBanner}</div>
              <code>{createdKey}</code>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyKey}>
              {copied ? zh.admin.licenses.copiedKey : zh.admin.licenses.copyKey}
            </button>
          </div>
        )}
        <form onSubmit={handleCreate} className="admin-form-grid">
          <div className="field">
            <label htmlFor="admin-license-email">{zh.login.emailLabel}</label>
            <input
              id="admin-license-email"
              className="input"
              type="email"
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              placeholder={zh.admin.licenses.emailPlaceholder}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-license-max-devices">{zh.admin.licenses.maxDevicesLabel}</label>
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
            <label htmlFor="admin-license-account-id">{zh.admin.accounts.accountIdLabel}</label>
            <input
              id="admin-license-account-id"
              className="input"
              value={createAccountId}
              onChange={(e) => setCreateAccountId(e.target.value)}
              placeholder="acc_... (可选)"
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? zh.admin.licenses.creating : zh.admin.licenses.createBtn}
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
            placeholder={zh.admin.licenses.searchPlaceholder}
            aria-label={zh.admin.licenses.searchPlaceholder}
          />
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">{zh.admin.licenses.statusAll}</option>
            <option value="active">active</option>
            <option value="revoked">revoked</option>
            <option value="refunded">refunded</option>
          </select>
          <button type="submit" className="btn btn-secondary" disabled={loading}>
            {zh.admin.accounts.searchBtn}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        {loading ? (
          <p className="muted">...</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>ID / Key</th>
                  <th>{zh.login.emailLabel}</th>
                  <th>{zh.admin.licenses.maxDevicesLabel}</th>
                  <th>{zh.account.orders.status}</th>
                  <th>{zh.account.orders.time}</th>
                  <th>{zh.account.orders.action}</th>
                </tr>
              </thead>
              <tbody>
                {licenses.map((lic) => {
                  const isExpanded = expandedLicenseId === lic.id;
                  const devices = devicesByLicense[lic.id] ?? [];
                  return (
                    <tr key={lic.id}>
                      <td>
                        <div>
                          <code>{lic.id}</code>
                        </div>
                        <div className="muted">{lic.key_hint}</div>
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
                      <td>{formatDateTime(lic.purchased_at)}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void handleToggleDevices(lic.id)}
                          >
                            {isExpanded
                              ? zh.admin.licenses.hideDevices
                              : `${zh.admin.licenses.devicesBtn} (${lic.active_devices})`}
                          </button>
                          {lic.status === 'active' ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busyLicenseId === lic.id}
                              onClick={() => void handleStatusChange(lic.id, 'revoked')}
                            >
                              {zh.admin.licenses.revokeBtn}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyLicenseId === lic.id}
                              onClick={() => void handleStatusChange(lic.id, 'active')}
                            >
                              {zh.admin.licenses.restoreBtn}
                            </button>
                          )}
                        </div>
                        {isExpanded && (
                          <div className="admin-subpanel">
                            {devicesLoadingId === lic.id ? (
                              <p className="muted">...</p>
                            ) : devices.length === 0 ? (
                              <p className="muted">{zh.admin.licenses.noDevices}</p>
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
                                      {zh.admin.licenses.deactivateBtn}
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
