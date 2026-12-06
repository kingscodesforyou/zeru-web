import { useState, type FormEvent } from 'react';
import {
  ApiError,
  bindNotifyTarget,
  unbindNotifyTarget,
  updateNotifyPrefs,
  verifyNotifyTarget,
  type NotifyDeliveryItem,
  type NotifyTargetsResponse,
} from '../api';
import { zh } from '../i18n/zh';
import { formatDateTime } from '../utils/format';

interface NotifyTargetsSectionProps {
  data: NotifyTargetsResponse | null;
  deliveries: NotifyDeliveryItem[];
  onChanged: () => Promise<void>;
  onAlert: (alert: { kind: 'error' | 'success'; text: string }) => void;
}

export function NotifyTargetsSection({
  data,
  deliveries,
  onChanged,
  onAlert,
}: NotifyTargetsSectionProps) {
  const n = zh.account.notify;
  const targets = data?.targets ?? [];
  const emailTarget = targets.find((t) => t.channel === 'email') ?? null;
  const smsTarget = targets.find((t) => t.channel === 'sms') ?? null;

  const [emailInput, setEmailInput] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [smsInput, setSmsInput] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const officialAvailable = data ? data.official_available : true;

  async function handleBind(channel: 'email' | 'sms', address: string) {
    const trimmed = address.trim();
    if (!trimmed) return;
    setBusyKey(`bind:${channel}`);
    try {
      const res = await bindNotifyTarget(channel, trimmed);
      onAlert({
        kind: 'success',
        text: res.target.state === 'active' ? n.bindSuccess : res.verification?.hint || n.verificationSent,
      });
      if (channel === 'email') setEmailInput('');
      if (channel === 'sms') setSmsInput('');
      await onChanged();
    } catch (err) {
      onAlert({ kind: 'error', text: err instanceof ApiError ? err.message : zh.errors.unknown });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleVerify(e: FormEvent, channel: 'email' | 'sms', code: string) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusyKey(`verify:${channel}`);
    try {
      await verifyNotifyTarget(channel, trimmed);
      onAlert({ kind: 'success', text: n.verifySuccess });
      if (channel === 'email') setEmailCode('');
      if (channel === 'sms') setSmsCode('');
      await onChanged();
    } catch (err) {
      onAlert({ kind: 'error', text: err instanceof ApiError ? err.message : zh.errors.unknown });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnbind(channel: 'email' | 'sms') {
    setBusyKey(`unbind:${channel}`);
    try {
      await unbindNotifyTarget(channel);
      onAlert({ kind: 'success', text: n.unbindSuccess });
      await onChanged();
    } catch (err) {
      onAlert({ kind: 'error', text: err instanceof ApiError ? err.message : zh.errors.unknown });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleAllowTitle(allowTitle: boolean) {
    setBusyKey('prefs');
    try {
      await updateNotifyPrefs(allowTitle);
      onAlert({ kind: 'success', text: n.prefsSaved });
      await onChanged();
    } catch (err) {
      onAlert({ kind: 'error', text: err instanceof ApiError ? err.message : zh.errors.unknown });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="card" aria-label={n.title}>
      <h2 className="card-title">{n.title}</h2>
      <p className="card-desc" style={{ marginBottom: 14 }}>
        {n.subtitle}
      </p>

      {data && !officialAvailable && (
        <div className="alert alert-warn" style={{ marginBottom: 14 }}>
          <span>{n.unavailableNotice}</span>
        </div>
      )}

      <div className="notify-targets-grid">
        {/* 邮箱目标 */}
        <div className="target-card">
          <div className="target-card-head">
            <strong>{n.emailTitle}</strong>
            <span
              className={`badge ${
                emailTarget?.state === 'active'
                  ? 'badge-success'
                  : emailTarget?.state === 'pending'
                    ? 'badge-warn'
                    : 'badge-neutral'
              }`}
            >
              {emailTarget?.state === 'active'
                ? n.stateActive
                : emailTarget?.state === 'pending'
                  ? n.statePending
                  : n.unbound}
            </span>
          </div>

          {emailTarget && (
            <div className="target-bound-row">
              <span className="mono">{emailTarget.masked_address}</span>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                disabled={busyKey !== null}
                onClick={() => void handleUnbind('email')}
              >
                {n.unbindBtn}
              </button>
            </div>
          )}

          {emailTarget?.state === 'pending' && (
            <form
              className="input-row"
              style={{ marginTop: 10 }}
              onSubmit={(e) => void handleVerify(e, 'email', emailCode)}
            >
              <input
                className="input mono"
                type="text"
                maxLength={6}
                placeholder={n.codePlaceholder}
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyKey !== null}
              >
                {n.verifyBtn}
              </button>
            </form>
          )}

          {!emailTarget && data?.primary_email && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busyKey !== null || !officialAvailable}
                onClick={() => void handleBind('email', data.primary_email!)}
              >
                {n.usePrimaryEmailCta}（{data.primary_email}）
              </button>
            </div>
          )}

          <div className="input-row" style={{ marginTop: 10 }}>
            <input
              className="input"
              type="email"
              placeholder={n.emailPlaceholder}
              value={emailInput}
              disabled={!officialAvailable}
              onChange={(e) => setEmailInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busyKey !== null || !officialAvailable || !emailInput.trim()}
              onClick={() => void handleBind('email', emailInput)}
            >
              {emailTarget ? n.changeBtn : n.bindBtn}
            </button>
          </div>
        </div>

        {/* 短信目标 */}
        <div className="target-card">
          <div className="target-card-head">
            <strong>{n.smsTitle}</strong>
            <span
              className={`badge ${
                smsTarget?.state === 'active'
                  ? 'badge-success'
                  : smsTarget?.state === 'pending'
                    ? 'badge-warn'
                    : 'badge-neutral'
              }`}
            >
              {smsTarget?.state === 'active'
                ? n.stateActive
                : smsTarget?.state === 'pending'
                  ? n.statePending
                  : n.unbound}
            </span>
          </div>

          {smsTarget && (
            <div className="target-bound-row">
              <span className="mono">{smsTarget.masked_address}</span>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                disabled={busyKey !== null}
                onClick={() => void handleUnbind('sms')}
              >
                {n.unbindBtn}
              </button>
            </div>
          )}

          {smsTarget?.state === 'pending' && (
            <form
              className="input-row"
              style={{ marginTop: 10 }}
              onSubmit={(e) => void handleVerify(e, 'sms', smsCode)}
            >
              <input
                className="input mono"
                type="text"
                maxLength={6}
                placeholder={n.codePlaceholder}
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyKey !== null}
              >
                {n.verifyBtn}
              </button>
            </form>
          )}

          <div className="input-row" style={{ marginTop: 10 }}>
            <input
              className="input"
              type="tel"
              placeholder={n.phonePlaceholder}
              value={smsInput}
              disabled={!officialAvailable}
              onChange={(e) => setSmsInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busyKey !== null || !officialAvailable || !smsInput.trim()}
              onClick={() => void handleBind('sms', smsInput)}
            >
              {smsTarget ? n.changeBtn : n.bindBtn}
            </button>
          </div>
        </div>
      </div>

      {/* 账号级通知偏好 */}
      <div className="notify-prefs-row">
        <label className="notify-pref-toggle">
          <input
            type="checkbox"
            checked={Boolean(data?.prefs.allow_title)}
            disabled={busyKey !== null || !data}
            onChange={(e) => void handleToggleAllowTitle(e.target.checked)}
          />
          <span>{n.allowTitleLabel}</span>
        </label>
        <p className="field-hint">{n.allowTitleHint}</p>
      </div>

      {/* 近期端外投递回执 */}
      <div style={{ marginTop: 18 }}>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>{n.deliveriesTitle}</h3>
        {deliveries.length === 0 ? (
          <p className="card-desc">{n.deliveriesEmpty}</p>
        ) : (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>渠道</th>
                  <th>状态</th>
                  <th>时间</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td>{n.channels[d.channel] ?? d.channel}</td>
                    <td>
                      <span
                        className={`badge ${
                          d.state === 'delivered'
                            ? 'badge-success'
                            : d.state === 'dead'
                              ? 'badge-danger'
                              : d.state === 'deferred'
                                ? 'badge-warn'
                                : 'badge-neutral'
                        }`}
                      >
                        {n.deliveryStates[d.state] ?? d.state}
                      </span>
                    </td>
                    <td>{formatDateTime(d.sentAt || d.scheduledAt)}</td>
                    <td>{d.lastError?.message || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
