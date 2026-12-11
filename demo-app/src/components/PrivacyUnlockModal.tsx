import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

interface PrivacyUnlockModalProps {
  open: boolean;
  onUnlock: (password: string) => boolean;
  onClose: () => void;
}

export function PrivacyUnlockModal({ open, onUnlock, onClose }: PrivacyUnlockModalProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const demoPassword = t('privacy.demoPassword');

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setError('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  const submit = () => {
    const ok = onUnlock(password);
    if (!ok) {
      setError(t('privacy.wrongPassword', { password: demoPassword }));
      return;
    }
    setPassword('');
    setError('');
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('privacy.modalTitle')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="privacy-modal panel">
        <div className="privacy-modal-head">
          <div className="privacy-modal-title">
            <span className="privacy-icon">
              <Icon name="lock" size={16} />
            </span>
            <h2>{t('privacy.modalTitle')}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label={t('actions.close')} onClick={onClose}>
            <Icon name="close" size={14} />
          </button>
        </div>

        <p className="privacy-modal-desc">{t('privacy.modalDesc')}</p>

        <div className="demo-pw-hint">
          <span>{t('privacy.passwordHint', { password: demoPassword })}</span>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setPassword(demoPassword);
              setError('');
              inputRef.current?.focus();
            }}
          >
            {t('privacy.fillPassword')}
          </button>
        </div>

        <form
          className="privacy-unlock-form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <input
            ref={inputRef}
            type="password"
            value={password}
            placeholder={t('privacy.passwordPlaceholder', { password: demoPassword })}
            aria-label={t('privacy.passwordPlaceholder', { password: demoPassword })}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError('');
            }}
          />
          <button type="submit" className="btn-primary">
            <Icon name="unlock" size={14} />
            {t('privacy.unlockBtn')}
          </button>
        </form>

        {error && (
          <p className="privacy-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
