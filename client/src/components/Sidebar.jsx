import { NavLink, useNavigate } from "react-router-dom";

import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Tags,
  PiggyBank,
  Target,
  Repeat,
  Landmark,
  FileText,
  LineChart,
  Calculator,
  Bell,
  User,
  Settings,
  LogOut,
  X,
  Import,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_SECTIONS = [
  {
    title: "Main",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/accounts", label: "Accounts", icon: Wallet },
      { to: "/import-transactions", label: "Import Transactions", icon: Import },
      { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
      { to: "/categories", label: "Categories", icon: Tags },
      { to: "/budgets", label: "Budgets", icon: PiggyBank },
      { to: "/goals", label: "Goals", icon: Target },
      { to: "/recurring", label: "Recurring Payments", icon: Repeat },
      { to: "/debts", label: "Debts & Loans", icon: Landmark },
      { to: "/ai-insights", label: "AI Insights", icon: Sparkles},
    ],
  },
  {
    title: "Insights",
    items: [
      { to: "/reports", label: "Reports", icon: FileText },
      { to: "/analytics", label: "Analytics", icon: LineChart },
      { to: "/calculators", label: "Calculators", icon: Calculator },
    ],
  },
  {
    title: "System",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "Profile", icon: User },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? "show" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`sidebar ${isOpen ? "open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div>
            <div className="sidebar-logo">FINPILOT</div>
            <div className="sidebar-tagline">Your money. Your direction.</div>
          </div>
          <button className="sidebar-close" onClick={onClose} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_SECTIONS.map((section) => (
            <div className="sidebar-section" key={section.title}>
              <div className="sidebar-section-title">{section.title}</div>
              {section.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={onClose}
                  className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="sidebar-link sidebar-logout" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}