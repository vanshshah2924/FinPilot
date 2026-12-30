import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  User,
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
  Check,
  Wallet,
  Target,
  PieChart,
} from "lucide-react";

import API from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Register.css";

const FEATURES = [
  { icon: Wallet, label: "Smart budgets" },
  { icon: Target, label: "Goal tracking" },
  { icon: PieChart, label: "Spending insights" },
];

const getStrength = (password) => {
  if (!password) return 0;
  if (password.length < 6) return 1;

  let score = 1;

  if (password.length >= 10) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  return Math.min(score, 4);
};

const Register = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const strength = useMemo(
    () => getStrength(form.password),
    [form.password]
  );

  const strengthLevel =
    strength === 0
      ? ""
      : strength === 1
      ? "weak"
      : strength <= 3
      ? "medium"
      : "strong";

  const strengthLabel =
    strength === 0
      ? "Password strength"
      : strength === 1
      ? form.password.length < 6
        ? "Too short"
        : "Weak"
      : strength <= 3
      ? "Medium"
      : "Strong";

  const hasMinLength = form.password.length >= 6;

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setServerError("");
  };

  const validate = () => {
    const next = {};

    if (!form.name.trim()) {
      next.name = "Full name is required";
    } else if (form.name.trim().length < 2) {
      next.name = "Enter your full name";
    }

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

    if (!form.confirmPassword) {
      next.confirmPassword = "Please confirm your password";
    } else if (form.password !== form.confirmPassword) {
      next.confirmPassword = "Passwords do not match";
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
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };

      const { data } = await API.post("/auth/register", payload);

      if (data?.token) {
        login(data.token);

        if (data?.user) {
          localStorage.setItem("user", JSON.stringify(data.user));
        }

        navigate("/dashboard");
      } else {
        navigate("/login");
      }
    } catch (err) {
      console.error("Register Error:", err);

      setServerError(
        err?.response?.data?.message ||
          "Unable to create your account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="fp-auth fp-auth--register">
      <div className="fp-auth__grid" aria-hidden="true" />
      <div className="fp-auth__glow fp-auth__glow--one" aria-hidden="true" />
      <div className="fp-auth__glow fp-auth__glow--two" aria-hidden="true" />

      <div className="fp-auth__shell">
        {/* LEFT BRAND PANEL */}
        <section className="fp-auth__hero">
          <Link to="/register" className="fp-auth__brand">
            <span className="fp-auth__brand-icon">
              <TrendingUp size={23} />
            </span>
            <span>FINPILOT</span>
          </Link>

          <div className="fp-auth__hero-content">
            <span className="fp-auth__badge">
              <Sparkles size={15} />
              Your journey starts here
            </span>

            <h1 className="fp-auth__headline">
              Take control of your
              <span>financial future.</span>
            </h1>

            <p className="fp-auth__description">
              Bring your income, expenses, budgets and financial goals
              together in one place. Start building smarter money habits
              with FinPilot.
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
                <span>Start planning</span>
                <strong>Your money, organised</strong>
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
                <span>Build your future</span>
                <strong>Set meaningful goals</strong>
              </div>
            </div>
          </div>

          <p className="fp-auth__hero-footer">
            Track. Plan. Grow. Your finances, your direction.
          </p>
        </section>

        {/* RIGHT REGISTER PANEL */}
        <section className="fp-auth__panel">
          <div className="fp-auth__mobile-brand">
            <span className="fp-auth__brand-icon">
              <TrendingUp size={21} />
            </span>
            <span>FINPILOT</span>
          </div>

          <div className="fp-auth__card fp-auth__card--register">
            <div className="fp-auth__card-icon">
              <User size={23} />
            </div>

            <span className="fp-auth__eyebrow">GET STARTED</span>

            <h2 className="fp-auth__title">Create your account</h2>
            <p className="fp-auth__subtitle">
              A smarter way to understand and manage your money.
            </p>

            {serverError && (
              <div className="fp-auth__alert" role="alert">
                <AlertCircle size={17} />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {/* NAME */}
              <div className="fp-auth__field">
                <label htmlFor="register-name">Full name</label>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.name ? "has-error" : ""
                  }`}
                >
                  <User className="fp-auth__input-icon" size={19} />
                  <input
                    id="register-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Enter your full name"
                    value={form.name}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.name}
                    aria-describedby={
                      errors.name ? "register-name-error" : undefined
                    }
                  />
                </div>

                {errors.name && (
                  <p id="register-name-error" className="fp-auth__error">
                    {errors.name}
                  </p>
                )}
              </div>

              {/* EMAIL */}
              <div className="fp-auth__field">
                <label htmlFor="register-email">Email address</label>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.email ? "has-error" : ""
                  }`}
                >
                  <Mail className="fp-auth__input-icon" size={19} />
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.email}
                    aria-describedby={
                      errors.email ? "register-email-error" : undefined
                    }
                  />
                </div>

                {errors.email && (
                  <p id="register-email-error" className="fp-auth__error">
                    {errors.email}
                  </p>
                )}
              </div>

              {/* PASSWORD */}
              <div className="fp-auth__field">
                <label htmlFor="register-password">Password</label>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.password ? "has-error" : ""
                  }`}
                >
                  <Lock className="fp-auth__input-icon" size={19} />

                  <input
                    id="register-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Create a password"
                    value={form.password}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "register-password-error" : undefined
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
                  <p
                    id="register-password-error"
                    className="fp-auth__error"
                  >
                    {errors.password}
                  </p>
                )}

                <div
                  className="fp-auth__strength"
                  data-level={strengthLevel}
                  aria-label={`Password strength: ${strengthLabel}`}
                >
                  <div className="fp-auth__strength-bars">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={n <= strength ? "is-on" : ""}
                      />
                    ))}
                  </div>
                  <span className="fp-auth__strength-label">
                    {strengthLabel}
                  </span>
                </div>

                <p
                  className={`fp-auth__requirement ${
                    hasMinLength ? "is-valid" : ""
                  }`}
                >
                  <span>
                    {hasMinLength ? <Check size={12} /> : null}
                  </span>
                  At least 6 characters
                </p>
              </div>

              {/* CONFIRM PASSWORD */}
              <div className="fp-auth__field">
                <label htmlFor="register-confirm">
                  Confirm password
                </label>

                <div
                  className={`fp-auth__input-wrap ${
                    errors.confirmPassword ? "has-error" : ""
                  }`}
                >
                  <Lock className="fp-auth__input-icon" size={19} />

                  <input
                    id="register-confirm"
                    name="confirmPassword"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    disabled={loading}
                    aria-invalid={!!errors.confirmPassword}
                    aria-describedby={
                      errors.confirmPassword
                        ? "register-confirm-error"
                        : undefined
                    }
                  />

                  <button
                    type="button"
                    className="fp-auth__toggle"
                    onClick={() => setShowConfirm((current) => !current)}
                    disabled={loading}
                    aria-label={
                      showConfirm ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>

                {errors.confirmPassword && (
                  <p
                    id="register-confirm-error"
                    className="fp-auth__error"
                  >
                    {errors.confirmPassword}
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
                    Creating account...
                  </>
                ) : (
                  <>
                    Create Account
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>

            <div className="fp-auth__separator">
              <span>ALREADY A MEMBER?</span>
            </div>

            <p className="fp-auth__switch">
              Already have an account?
              <Link to="/login">
                Sign in <ArrowRight size={16} />
              </Link>
            </p>

            <div className="fp-auth__secure">
              <span className="fp-auth__secure-icon">
                <ShieldCheck size={21} />
              </span>
              <div>
                <strong>Your account is protected</strong>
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

export default Register;