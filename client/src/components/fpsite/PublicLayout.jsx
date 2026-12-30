import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, Compass } from 'lucide-react';
import { SITE, NAV, FOOTER_LINKS } from '../../data/publicContent';
import { useAuthed } from './Ui';
import '../../styles/fp-site.css';

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const { pathname } = useLocation();
  const authed = useAuthed();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 8);
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(h > 0 ? Math.min(window.scrollY / h, 1) : 0);
    };

    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  const Actions = ({ cls }) => (
    <div className={`fp-actions ${cls}`}>
      {authed ? (
        <Link className="fp-btn primary sm" to={SITE.paths.dashboard}>
          Go to dashboard
        </Link>
      ) : (
        <>
          <Link className="fp-btn light sm" to={SITE.paths.login}>
            Log in
          </Link>
          <Link className="fp-btn primary sm" to={SITE.paths.register}>
            Get started
          </Link>
        </>
      )}
    </div>
  );

  return (
    <header className={`fp-header ${scrolled ? "scrolled" : ""}`}>
      <div className="fp-container fp-header-in">

        {/* Same logo as Dashboard Sidebar */}
        <Link to="/" className="fp-brand" aria-label="FinPilot home">
          <span className="sidebar-logo">FINPILOT</span>
        </Link>

        <nav className="fp-nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <Actions cls="desktop" />

        <button
          className="fp-burger"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="fp-drawer"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div
        className="fp-progress"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />

      {open && (
        <div className="fp-drawer" id="fp-drawer">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `link ${isActive ? "active" : ""}`
              }
            >
              {n.label}
            </NavLink>
          ))}
          <Actions cls="" />
        </div>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="fp-footer">
      <div className="fp-container">
        <div className="fp-footer-grid">

          <div>
            {/* Same logo as Dashboard Sidebar */}
            <Link to="/" className="fp-brand footer-brand">
              <span className="sidebar-logo">FINPILOT</span>
            </Link>

            <p style={{ marginTop: 8, fontWeight: 500 }}>
              Your money. Your direction.
            </p>

            <p style={{ marginTop: 12, maxWidth: 300 }}>
              A personal finance workspace for tracking accounts, budgets,
              goals and spending.
            </p>
          </div>

          {Object.entries(FOOTER_LINKS).map(([title, links]) => (
            <div key={title}>
              <h3>{title}</h3>
              <ul>
                {links.map(([to, label]) => (
                  <li key={to}>
                    <Link to={to}>{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

        </div>

        <p className="fp-footer-base">
          © {new Date().getFullYear()} {SITE.name}. FinPilot records and
          analyses your own data. It is not financial advice and does not
          process payments.
        </p>
      </div>
    </footer>
  );
}

export default function PublicLayout() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  // Cursor spotlight on cards (.fp-spot): sets CSS variables used by the glow.
  const onMove = (e) => {
    const c = e.target.closest && e.target.closest('.fp-spot');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div className="fp-site" onMouseMove={onMove}>
      <Header />
      <main className="fp-main"><Outlet /></main>
      <Footer />
    </div>
  );
}
