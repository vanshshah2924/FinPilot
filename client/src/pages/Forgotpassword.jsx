import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  TrendingUp,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import API from "../services/api";
import "./ForgotPassword.css";

const RESEND_SECONDS = 30;

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Countdown for the "Resend email" button
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleChange = (e) => {
    setEmail(e.target.value);
    setError("");
    setServerError("");
  };

  const validate = () => {
    if (!email.trim()) {
      setError("Email is required");
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return false;
    }
    return true;
  };

  const requestReset = async () => {
    try {
      setLoading(true);
      setServerError("");

      await API.post("/auth/forgot-password", {
        email: email.trim().toLowerCase(),
      });

      setSent(true);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      console.error("Forgot Password Error:", err);
      setServerError(
        err?.response?.data?.message ||
          "Unable to send the reset link right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    requestReset();
  };

  const handleResend = () => {
    if (cooldown > 0 || loading) return;
    requestReset();
  };

  const handleUseAnotherEmail = () => {
    setSent(false);
    setCooldown(0);
    setServerError("");
  };

  return (
    <div className="ff-page">
      <div className="ff-bg-grid" aria-hidden="true" />
      <div className="ff-glow ff-glow--blue" aria-hidden="true" />
      <div className="ff-glow ff-glow--indigo" aria-hidden="true" />
      <div className="ff-glow ff-glow--cyan" aria-hidden="true" />

      <main className="ff-main">
        {/* Brand */}
        <div className="ff-brand">
          <span className="ff-brand__mark">
            <TrendingUp size={18} />
          </span>
          <span className="ff-brand__name">FINPILOT</span>
        </div>

        <div className="ff-card" key={sent ? "sent" : "form"}>
          {!sent ? (
            /* ================= REQUEST STATE ================= */
            <>
              <div className="ff-card__icon">
                <Mail size={26} />
              </div>

              <h1 className="ff-card__title">Forgot your password?</h1>
              <p className="ff-card__sub">
                No worries. Enter the email associated with your account and
                we&apos;ll help you get back in.
              </p>

              {serverError && (
                <div className="ff-alert" role="alert">
                  <AlertCircle size={16} />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="ff-field">
                  <label htmlFor="email" className="ff-label">
                    Email address
                  </label>
                  <div className={`ff-input ${error ? "ff-input--error" : ""}`}>
                    <Mail size={18} className="ff-input__icon" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={handleChange}
                      disabled={loading}
                      autoFocus
                      aria-invalid={!!error}
                      aria-describedby={error ? "email-error" : undefined}
                    />
                  </div>
                  {error && (
                    <p id="email-error" className="ff-error">
                      {error}
                    </p>
                  )}
                </div>

                <button type="submit" className="ff-btn" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 size={18} className="ff-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      Send Reset Link
                      <ArrowRight size={18} className="ff-btn__arrow" />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            /* ================= SUCCESS STATE ================= */
            <div className="ff-success">
              <div className="ff-card__icon ff-card__icon--success">
                <CheckCircle2 size={28} />
              </div>

              <h1 className="ff-card__title">Check your email</h1>
              <p className="ff-card__sub">
                If an account exists with{" "}
                <strong className="ff-email">{email.trim()}</strong>,
                we&apos;ve sent instructions to reset your password.
              </p>

              {serverError && (
                <div className="ff-alert" role="alert">
                  <AlertCircle size={16} />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="ff-resend">
                <span>Didn&apos;t receive it?</span>
                <button
                  type="button"
                  className="ff-resend__btn"
                  onClick={handleResend}
                  disabled={cooldown > 0 || loading}
                >
                  {loading ? (
                    <Loader2 size={15} className="ff-spin" />
                  ) : (
                    <RefreshCw size={15} />
                  )}
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
                </button>
              </div>

              <button
                type="button"
                className="ff-text-btn"
                onClick={handleUseAnotherEmail}
              >
                Use a different email
              </button>
            </div>
          )}

          <Link to="/login" className="ff-back">
            <ArrowLeft size={16} />
            Back to Sign In
          </Link>

          <div className="ff-secure">
            <ShieldCheck size={18} />
            <div>
              <strong>Secure account recovery</strong>
              <span>Your account information remains private.</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ForgotPassword;