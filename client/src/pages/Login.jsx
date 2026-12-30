import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Loader2,
  AlertCircle,
  Sparkles,
  Wallet,
  Target,
  PieChart,
} from "lucide-react";

import API from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Login.css";

const FEATURES = [
  { icon: Wallet, label: "Smart budgets" },
  { icon: Target, label: "Goal tracking" },
  { icon: PieChart, label: "Spending insights" },
];

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setServerError("");
  };

  const validate = () => {
    const next = {};

    if (!form.email.trim()) {
      next.email = "Email is required";
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = "Enter a valid email address";
    }

    if (!form.password) {
      next.password = "Password is required";
    } else if (form.password.length < 6) {
      next.password = "Password must be at least 6 characters";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validate()) return;

    try {
      setLoading(true);
      setServerError("");

      const payload = {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };

      const { data } = await API.post("/auth/login", payload);

      if (data?.token) {
        login(data.token);

        if (data?.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
        }

        navigate("/dashboard");
      } else {
        setServerError("Login response did not contain an authentication token.");
      }
    } catch (err) {
      console.error("Login Error:", err);
      setServerError(
        err?.response?.data?.message ||
          "Unable to sign in. Please check your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="fp-auth">
      <div className="fp-auth__grid" aria-hidden="true" />
      <div className="fp-auth__glow fp-auth__glow--one" aria-hidden="true" />
      <div className="fp-auth__glow fp-auth__glow--two" aria-hidden="true" />

      <div className="fp-auth__shell">
        {/* LEFT BRAND PANEL */}
        <section className="fp-auth__hero">
          <Link to="/login" className="fp-auth__brand">
            <span className="fp-auth__brand-icon">
              <TrendingUp size={23} />
            </span>
            <span>FINPILOT</span>
          </Link>

          <div className="fp-auth__hero-content">
            <span className="fp-auth__badge">
              <Sparkles size={15} />
              Personal finance, simplified
            </span>

            <h1 className="fp-auth__headline">
              Your money.
              <span>Your direction.</span>
            </h1>

            <p className="fp-auth__description">
              Understand your spending, plan your goals and make confident
              financial decisions — all from one place.
            </p>

            <div className="fp-auth__features">
              {FEATURES.map(({ icon: Icon, label }) => (
                <div className="fp-auth__feature" key={label}>
                  <Icon size={17} />
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <div className="fp-auth__visual">
              <div className="fp-auth__visual-ring fp-auth__visual-ring--one" />
              <div className="fp-auth__visual-ring fp-auth__visual-ring--two" />

              <div className="fp-auth__visual-card fp-auth__visual-card--left">
                <span>Financial overview</span>
                <strong>Everything in one place</strong>
              </div>

              <div className="fp-auth__money-orb">
                <span>₹</span>
                <div className="fp-auth__chart-line">
                  <svg viewBox="0 0 120 45" fill="none">
                    <path
                      d="M3 37 L25 27 L43 31 L63 13 L80 19 L105 4"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>

              <div className="fp-auth__visual-card fp-auth__visual-card--right">
                <span>Smart planning</span>
                <strong>Build better habits</strong>
              </div>
            </div>
          </div>

          <p className="fp-auth__hero-footer">
            Take control today. Build a better financial tomorrow.
          </p>
        </section>

        {/* RIGHT LOGIN PANEL */}
        <section className="fp-auth__panel">
          <div className="fp-auth__mobile-brand">
            <span className="fp-auth__brand-icon">
              <TrendingUp size={21} />
            </span>
            <span>FINPILOT</span>
          </div>

          <div className="fp-auth__card fp-auth__card--login">
            <div className="fp-auth__card-icon">
              <Lock size={23} />
            </div>

            <span className="fp-auth__eyebrow">WELCOME BACK</span>

            <h2 className="fp-auth__title">Sign in to FinPilot</h2>
            <p className="fp-auth__subtitle">
              Your financial journey continues here.
            </p>

            {serverError && (
              <div className="fp-auth__alert" role="alert">
                <AlertCircle size={17} />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="fp-auth__field">
                <div className="fp-auth__label-row">
                  <label htmlFor="login-email">Email address</label>
                </div>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.email ? "has-error" : ""
                  }`}
                >
                  <Mail className="fp-auth__input-icon" size={19} />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.email}
                    aria-describedby={
                      errors.email ? "login-email-error" : undefined
                    }
                  />
                </div>

                {errors.email && (
                  <p id="login-email-error" className="fp-auth__error">
                    {errors.email}
                  </p>
                )}
              </div>

              <div className="fp-auth__field">
                <div className="fp-auth__label-row">
                  <label htmlFor="login-password">Password</label>
                  <Link
                    to="/forgot-password"
                    className="fp-auth__forgot"
                  >
                    Forgot password?
                  </Link>
                </div>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.password ? "has-error" : ""
                  }`}
                >
                  <Lock className="fp-auth__input-icon" size={19} />

                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "login-password-error" : undefined
                    }
                  />

                  <button
                    type="button"
                    className="fp-auth__toggle"
                    onClick={() => setShowPassword((current) => !current)}
                    disabled={loading}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>

                {errors.password && (
                  <p id="login-password-error" className="fp-auth__error">
                    {errors.password}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="fp-auth__submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="fp-auth__spin" size={19} />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>

            <div className="fp-auth__separator">
              <span>NEW TO FINPILOT?</span>
            </div>

            <p className="fp-auth__switch">
              Don't have an account?
              <Link to="/register">
                Create account <ArrowRight size={16} />
              </Link>
            </p>

            <div className="fp-auth__secure">
              <span className="fp-auth__secure-icon">
                <ShieldCheck size={21} />
              </span>
              <div>
                <strong>Your finances stay yours</strong>
                <span>
                  Secure authentication · Private account access
                </span>
              </div>
            </div>
          </div>

          <p className="fp-auth__copyright">
            © {new Date().getFullYear()} FinPilot. Manage your money with clarity.
          </p>
        </section>
      </div>
    </main>
  );
};

export default Login;