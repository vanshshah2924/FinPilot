import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  LockKeyhole,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  TrendingUp,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Check,
  Clock,
  Fingerprint,
  Sparkles,
} from "lucide-react";

import API from "../services/api";
import "./ResetPassword.css";

const getRules = (password) => ({
  length: password.length >= 6,
  number: /\d/.test(password),
  special: /[^A-Za-z0-9]/.test(password),
});

const getStrength = (password) => {
  if (!password) return 0;
  const rules = getRules(password);
  if (!rules.length) return 1;

  let score = 1;
  if (rules.number) score += 1;
  if (rules.special) score += 1;
  if (password.length >= 10) score += 1;
  return Math.min(score, 4);
};

const ResetPassword = () => {
  const token = new URLSearchParams(window.location.search).get("token");
  const navigate = useNavigate();

  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(token ? "form" : "expired"); // form | success | expired

  const rules = useMemo(() => getRules(form.password), [form.password]);
  const strength = useMemo(() => getStrength(form.password), [form.password]);

  const strengthLevel =
    strength === 0 ? "" : strength === 1 ? "weak" : strength <= 3 ? "medium" : "strong";
  const strengthLabel =
    strength === 0
      ? ""
      : strength === 1
      ? form.password.length < 6
        ? "Too short"
        : "Weak"
      : strength <= 3
      ? "Medium"
      : "Strong";

  const showMatch = form.confirmPassword.length > 0;
  const passwordsMatch = showMatch && form.password === form.confirmPassword;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setServerError("");
  };

  const validate = () => {
    const next = {};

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

      await API.post("/auth/reset-password", {
  token,
  newPassword: form.password,
});
      setStatus("success");
    } catch (err) {
      console.error("Reset Password Error:", err);

      const httpStatus = err?.response?.status;
      const message = err?.response?.data?.message || "";

      // Invalid / expired token -> dedicated state
      if (httpStatus === 404 || httpStatus === 410 || /invalid|expired/i.test(message)) {
        setStatus("expired");
      } else {
        setServerError(
          message || "Unable to reset your password. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const requirement = (ok, text) => (
    <li className={`fx-req ${ok ? "fx-req--ok" : ""}`}>
      <span className="fx-req__dot">
        {ok && <Check size={11} strokeWidth={3.5} />}
      </span>
      {text}
    </li>
  );

  return (
    <div className="fx-page">
      <div className="fx-bg-grid" aria-hidden="true" />
      <div className="fx-glow fx-glow--blue" aria-hidden="true" />
      <div className="fx-glow fx-glow--indigo" aria-hidden="true" />
      <div className="fx-glow fx-glow--cyan" aria-hidden="true" />

      <div className="fx-shell">
        {/* ================= LEFT : BRAND ================= */}
        <section className="fx-hero">
          <div className="fx-brand">
            <span className="fx-brand__mark">
              <TrendingUp size={18} />
            </span>
            <span className="fx-brand__name">FINPILOT</span>
          </div>

          <div className="fx-hero__copy">
            <span className="fx-badge">
              <Sparkles size={14} />
              Account recovery
            </span>

            <h1 className="fx-hero__title">
              Secure your <span className="fx-gradient-text">financial journey.</span>
            </h1>

            <p className="fx-hero__text">
              Create a new password and get back to managing your finances with
              confidence.
            </p>
          </div>

          <div className="fx-visual" aria-hidden="true">
            <div className="fx-ring fx-ring--outer">
              <span className="fx-node fx-node--a" />
              <span className="fx-node fx-node--b" />
            </div>
            <div className="fx-ring fx-ring--inner" />

            <div className="fx-orb-wrap">
              <div className="fx-orb">
                <span className="fx-orb__shine" />
                <LockKeyhole size={64} strokeWidth={1.8} className="fx-orb__icon" />
              </div>
              <span className="fx-orb-shadow" />
            </div>

            <div className="fx-pills">
              <span className="fx-pill">
                <ShieldCheck size={15} /> Secure
              </span>
              <span className="fx-pill">
                <EyeOff size={15} /> Private
              </span>
              <span className="fx-pill">
                <Fingerprint size={15} /> Protected
              </span>
            </div>
          </div>
        </section>

        {/* ================= RIGHT : CARD ================= */}
        <section className="fx-panel">
          <div className="fx-mobile-brand">
            <span className="fx-brand__mark">
              <TrendingUp size={18} />
            </span>
            <span className="fx-brand__name">FINPILOT</span>
          </div>

          <div className="fx-card" key={status}>
            {/* ---------- FORM ---------- */}
            {status === "form" && (
              <>
                <div className="fx-card__icon">
                  <LockKeyhole size={26} />
                </div>

                <h2 className="fx-card__title">Create a new password</h2>
                <p className="fx-card__sub">
                  Choose a strong password to keep your FinPilot account secure.
                </p>

                {serverError && (
                  <div className="fx-alert" role="alert">
                    <AlertCircle size={16} />
                    <span>{serverError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate>
                  {/* New password */}
                  <div className="fx-field">
                    <label htmlFor="password" className="fx-label">
                      New password
                    </label>
                    <div
                      className={`fx-input ${
                        errors.password ? "fx-input--error" : ""
                      }`}
                    >
                      <Lock size={18} className="fx-input__icon" />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Enter new password"
                        value={form.password}
                        onChange={handleChange}
                        disabled={loading}
                        autoFocus
                        aria-invalid={!!errors.password}
                        aria-describedby={
                          errors.password ? "password-error" : undefined
                        }
                      />
                      <button
                        type="button"
                        className="fx-input__toggle"
                        onClick={() => setShowPassword((c) => !c)}
                        disabled={loading}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {errors.password && (
                      <p id="password-error" className="fx-error">
                        {errors.password}
                      </p>
                    )}

                    {/* Strength */}
                    <div className="fx-strength" data-level={strengthLevel}>
                      <div className="fx-strength__bars" aria-hidden="true">
                        {[1, 2, 3, 4].map((n) => (
                          <span key={n} className={n <= strength ? "is-on" : ""} />
                        ))}
                      </div>
                      <span className="fx-strength__label">
                        {strengthLabel || "Password strength"}
                      </span>
                    </div>

                    <ul className="fx-reqs">
                      {requirement(rules.length, "At least 6 characters")}
                      {requirement(rules.number, "Contains a number")}
                      {requirement(rules.special, "Contains a special character")}
                    </ul>
                  </div>

                  {/* Confirm password */}
                  <div className="fx-field">
                    <label htmlFor="confirmPassword" className="fx-label">
                      Confirm new password
                    </label>
                    <div
                      className={`fx-input ${
                        errors.confirmPassword ||
                        (showMatch && !passwordsMatch)
                          ? "fx-input--error"
                          : ""
                      } ${passwordsMatch ? "fx-input--ok" : ""}`}
                    >
                      <Lock size={18} className="fx-input__icon" />
                      <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirm ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter new password"
                        value={form.confirmPassword}
                        onChange={handleChange}
                        disabled={loading}
                        aria-invalid={!!errors.confirmPassword}
                        aria-describedby="confirm-message"
                      />
                      <button
                        type="button"
                        className="fx-input__toggle"
                        onClick={() => setShowConfirm((c) => !c)}
                        disabled={loading}
                        aria-label={
                          showConfirm ? "Hide password" : "Show password"
                        }
                      >
                        {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>

                    <div id="confirm-message" aria-live="polite">
                      {errors.confirmPassword ? (
                        <p className="fx-error">{errors.confirmPassword}</p>
                      ) : showMatch && !passwordsMatch ? (
                        <p className="fx-error fx-msg">
                          <AlertCircle size={14} /> Passwords do not match
                        </p>
                      ) : passwordsMatch ? (
                        <p className="fx-match fx-msg">
                          <Check size={14} strokeWidth={3} /> Passwords match
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <button type="submit" className="fx-btn" disabled={loading}>
                    {loading ? (
                      <>
                        <Loader2 size={18} className="fx-spin" />
                        Resetting password...
                      </>
                    ) : (
                      <>
                        Reset Password
                        <ArrowRight size={18} className="fx-btn__arrow" />
                      </>
                    )}
                  </button>
                </form>

                <Link to="/login" className="fx-back">
                  <ArrowLeft size={16} />
                  Back to Sign In
                </Link>
              </>
            )}

            {/* ---------- SUCCESS ---------- */}
            {status === "success" && (
              <>
                <div className="fx-card__icon fx-card__icon--success">
                  <CheckCircle2 size={30} />
                </div>

                <h2 className="fx-card__title">Password updated</h2>
                <p className="fx-card__sub">
                  Your password has been successfully changed. You can now sign
                  in with your new password.
                </p>

                <button
                  type="button"
                  className="fx-btn"
                  onClick={() => navigate("/login")}
                >
                  Continue to Sign In
                  <ArrowRight size={18} className="fx-btn__arrow" />
                </button>
              </>
            )}

            {/* ---------- EXPIRED / INVALID ---------- */}
            {status === "expired" && (
              <>
                <div className="fx-card__icon fx-card__icon--warn">
                  <Clock size={28} />
                </div>

                <h2 className="fx-card__title">Reset link expired</h2>
                <p className="fx-card__sub">
                  This password reset link is no longer valid. Please request a
                  new password reset link.
                </p>

                <button
                  type="button"
                  className="fx-btn"
                  onClick={() => navigate("/forgot-password")}
                >
                  Request New Reset Link
                  <ArrowRight size={18} className="fx-btn__arrow" />
                </button>

                <Link to="/login" className="fx-back">
                  <ArrowLeft size={16} />
                  Back to Sign In
                </Link>
              </>
            )}

            <div className="fx-secure">
              <ShieldCheck size={18} />
              <div>
                <strong>Secure account recovery</strong>
                <span>Your account information remains private.</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ResetPassword;