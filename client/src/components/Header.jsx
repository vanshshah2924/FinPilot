import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Menu, Bell, User, Settings, LogOut, ChevronDown } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const PAGE_META = {
  "/dashboard": { title: "Dashboard", subtitle: "Here's your financial overview." },
  "/accounts": { title: "Accounts", subtitle: "Manage your bank accounts, cash & other balances." },
  "/transactions": { title: "Transactions", subtitle: "Track your income and expenses." },
  "/categories": { title: "Categories", subtitle: "Organize how your money is labeled." },
  "/budgets": { title: "Budgets", subtitle: "Plan and control your spending." },
  "/goals": { title: "Goals", subtitle: "Save toward what matters." },
  "/recurring": { title: "Recurring Payments", subtitle: "Keep track of repeating bills and income." },
  "/debts": { title: "Debts & Loans", subtitle: "Stay on top of what you owe and are owed." },
  "/reports": { title: "Reports", subtitle: "Review your finances over time." },
  "/analytics": { title: "Analytics", subtitle: "Understand your spending patterns." },
  "/calculators": { title: "Calculators", subtitle: "Run the numbers before you decide." },
  "/notifications": { title: "Notifications", subtitle: "Alerts and reminders." },
  "/profile": { title: "Profile", subtitle: "Your personal details." },
  "/settings": { title: "Settings", subtitle: "Customize FinPilot." },
  "/import-transactions": {
  title: "Import Transactions",
  subtitle: "Import and organize your financial transactions.",
},

"/ai-insights": {
  title: "AI Insights",
  subtitle: "Understand your financial patterns with AI-powered insights.",
},
};

export default function Header({ onMenuClick }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const base = "/" + (pathname.split("/")[1] || "dashboard");
  const meta = PAGE_META[base] || { title: "FinPilot", subtitle: "" };

  const name = user?.name || user?.fullName || user?.username || "User";
  const firstName = name.split(" ")[0];
  const initial = firstName.charAt(0).toUpperCase();

  // Close the profile menu on outside click, Escape, or route change
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(() => setMenuOpen(false), [pathname]);

  const go = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="app-header">
      <div className="header-left">
        <button className="header-menu" onClick={onMenuClick} aria-label="Open menu">
          <Menu size={22} />
        </button>

        <div className="header-brand">FINPILOT</div>

        <div className="header-title-block">
          <h1 className="header-title">{meta.title}</h1>
          {meta.subtitle && <p className="header-subtitle">{meta.subtitle}</p>}
        </div>
      </div>

      <div className="header-right">
        <button className="header-icon-btn" onClick={() => navigate("/notifications")} aria-label="Notifications">
          <Bell size={20} />
        </button>

        <div className="header-profile-wrap" ref={menuRef}>
          <button
            className="header-profile"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="header-avatar">{initial}</span>
            <span className="header-profile-name">{firstName}</span>
            <ChevronDown size={16} className="header-chevron" />
          </button>

          {menuOpen && (
            <div className="header-dropdown" role="menu">
              <div className="header-dropdown-user">
                <strong>{name}</strong>
                {user?.email && <span>{user.email}</span>}
              </div>
              <button role="menuitem" onClick={() => go("/profile")}><User size={16} /> Profile</button>
              <button role="menuitem" onClick={() => go("/settings")}><Settings size={16} /> Settings</button>
              <button role="menuitem" className="danger" onClick={handleLogout}><LogOut size={16} /> Logout</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}