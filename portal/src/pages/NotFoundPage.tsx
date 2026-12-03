import { Link } from 'react-router-dom';
import { PortalLayout } from '../components/PortalLayout';
import { zh } from '../i18n/zh';

export function NotFoundPage() {
  return (
    <PortalLayout>
      <div className="wrap-narrow">
        <div className="card login-card" style={{ textAlign: 'center' }}>
          <p className="kicker">{zh.notFound.code}</p>
          <h1 className="card-title" style={{ fontSize: 28 }}>
            {zh.notFound.title}
          </h1>
          <p className="card-desc">{zh.notFound.desc}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/account" className="btn btn-primary">
              {zh.notFound.toAccount}
            </Link>
            <Link to="/pricing" className="btn btn-ghost">
              {zh.notFound.toPricing}
            </Link>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
