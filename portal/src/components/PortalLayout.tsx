import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { logout, type AccountProfile } from '../api';
import { useI18n } from '../i18n';
import { BUILD_IS_GLOBAL } from '../siteConfig';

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
  const { locale, toggleLocale, t, site } = useI18n();

  const homeHref =
    site.edition === 'global'
      ? locale === 'zh-CN'
        ? '/zh/'
        : '/'
      : locale === 'en'
        ? '/en/'
        : '/';
  const docsHref = site.edition === 'global' && locale === 'zh-CN' ? '/zh/docs/' : '/docs/';
  const downloadHref = `${homeHref}#download`;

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
          <a className="brand" href={homeHref}>
            <img src="/assets/img/zeru-icon.svg" alt={t.brand.full} />
            <span>{t.brand.name}</span>
            {t.brand.en && <span className="brand-en">{t.brand.en}</span>}
          </a>

          <button
            type="button"
            className="nav-toggle"
            aria-label={t.nav.menuOpen}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav className={`portal-nav${menuOpen ? ' open' : ''}`} onClick={() => setMenuOpen(false)}>
            <a href={homeHref}>{t.nav.home}</a>
            <NavLink to="/pricing" className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {t.nav.pricing}
            </NavLink>
            <NavLink to="/account" className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {t.nav.account}
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={({ isActive }) => (isActive ? 'active' : undefined)}>
                {t.nav.admin}
              </NavLink>
            )}
            <a href={docsHref}>{t.nav.docs}</a>
            <a href={downloadHref}>{t.nav.download}</a>
          </nav>

          <div className="portal-header-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={t.common.langSwitchAria}
              onClick={toggleLocale}
            >
              {t.common.langSwitchLabel}
            </button>
            {account ? (
              <>
                <Link to="/account" className="btn btn-ghost btn-sm">
                  {account.display_name || t.account.profile.defaultName}
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={loggingOut}
                  onClick={handleLogout}
                >
                  {t.nav.logout}
                </button>
              </>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                {t.nav.login}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="portal-main">{children}</main>

      <footer className="portal-footer">
        <div className="wrap portal-footer-inner">
          <div className="portal-footer-links">
            <a href={homeHref}>{t.footer.homeLink}</a>
            <Link to="/pricing">{t.footer.pricingLink}</Link>
            <Link to="/account">{t.footer.accountLink}</Link>
            <a href={docsHref}>{t.footer.docsLink}</a>
            <a href={downloadHref}>{t.footer.downloadLink}</a>
            {site.edition === 'global' && (
              <>
                <a href="/privacy/">{t.footer.privacyLink}</a>
                <a href="/terms/">{t.footer.termsLink}</a>
                <a href="/refund/">{t.footer.refundLink}</a>
              </>
            )}
            <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>
          </div>
          <div className="portal-footer-links">
            {!BUILD_IS_GLOBAL && site.edition === 'cn' && t.footer.icp && (
              <>
                <a href="https://beian.miit.gov.cn/" rel="noopener noreferrer" target="_blank">
                  {t.footer.icp}
                </a>
                <a
                  href="https://beian.mps.gov.cn/#/query/webSearch?code=44030002019037"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {t.footer.mps}
                </a>
              </>
            )}
            <span>{t.footer.copy}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
