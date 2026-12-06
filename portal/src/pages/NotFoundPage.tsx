import { Link } from 'react-router-dom';
import { PortalLayout } from '../components/PortalLayout';
import { useI18n } from '../i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <PortalLayout>
      <div className="wrap-narrow">
        <div className="card login-card" style={{ textAlign: 'center' }}>
          <p className="kicker">{t.notFound.code}</p>
          <h1 className="card-title" style={{ fontSize: 28 }}>
            {t.notFound.title}
          </h1>
          <p className="card-desc">{t.notFound.desc}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/account" className="btn btn-primary">
              {t.notFound.toAccount}
            </Link>
            <Link to="/pricing" className="btn btn-ghost">
              {t.notFound.toPricing}
            </Link>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
