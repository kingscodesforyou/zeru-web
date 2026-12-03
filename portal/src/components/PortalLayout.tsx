import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { logout, type AccountProfile } from '../api';
import { zh } from '../i18n/zh';

interface PortalLayoutProps {
  children: ReactNode;
  account?: AccountProfile | null;
  isAdmin?: boolean;
  onLoggedOut?: () => void;
}

export function PortalLayout({ children, account, isAdmin, onLoggedOut }: PortalLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Clear local state regardless of network hiccup
    } finally {
      setLoggingOut(false);
      onLoggedOut?.();
      navigate('/login');
    }
  }

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="portal-header-inner">
          <a className="brand" href="/">
            <img src="/assets/img/zeru-icon.svg" alt={zh.brand.full} />
            <span>{zh.brand.name}</span>
            <span className="brand-en">{zh.brand.en}</span>
          </a>

          <button
            type="button"
            className="nav-toggle"
            aria-label={zh.nav.menuOpen}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav className={`portal-nav${menuOpen ? ' open' : ''}`} onClick={() => setMenuOpen(false)}>
            <a href="/">{zh.nav.home}</a>
            <NavLink to="/pricing" className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {zh.nav.pricing}
            </NavLink>
            <NavLink to="/account" className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {zh.nav.account}
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={({ isActive }) => (isActive ? 'active' : undefined)}>
                {zh.nav.admin}
              </NavLink>
            )}
            <a href="/#download">{zh.nav.download}</a>
          </nav>

          <div className="portal-header-actions">
            {account ? (
              <>
                <Link to="/account" className="btn btn-ghost btn-sm">
                  {account.display_name || zh.account.profile.defaultName}
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={loggingOut}
                  onClick={handleLogout}
                >
                  {zh.nav.logout}
                </button>
              </>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                {zh.nav.login}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="portal-main">{children}</main>

      <footer className="portal-footer">
        <div className="wrap portal-footer-inner">
          <div className="portal-footer-links">
            <a href="/">{zh.footer.homeLink}</a>
            <Link to="/pricing">{zh.footer.pricingLink}</Link>
            <Link to="/account">{zh.footer.accountLink}</Link>
            <a href="/#download">{zh.footer.downloadLink}</a>
            <a href={`mailto:${zh.footer.email}`}>{zh.footer.email}</a>
          </div>
          <div>
            <span>{zh.footer.copy}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
