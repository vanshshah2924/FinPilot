import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { readAuth } from "../../utils/authState";
import "./WelcomeOnboarding.css";

const STEPS = [
  { id: "profile", title: "Set up your account", text: "Add your name, phone and preferred currency.", to: "/profile" },
  { id: "transaction", title: "Add your first transaction", text: "Record an income or an expense.", to: "/transactions" },
  { id: "budget", title: "Create your first budget", text: "Set a monthly spending limit.", to: "/budgets" },
  { id: "goal", title: "Set a savings goal", text: "Define what you want to save for.", to: "/goals" },
  { id: "dashboard", title: "Explore your dashboard", text: "See your overview and insights.", to: "/dashboard" },
];

const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

/**
 * Put <WelcomeOnboarding /> at the top of Dashboard.jsx.
 * It appears for a new account until skipped or all steps are ticked.
 * Progress is remembered in this browser only; steps are ticked by the user.
 * Pass `hasData` (true when the user already has transactions) to hide it for existing users.
 */
export default function WelcomeOnboarding({ hasData = false }) {
  const { user } = readAuth(useAuth());
  const uid = user?.id || user?._id || user?.email || "me";
  const key = `finpilot:onboarding:${uid}`;
  const [state, setState] = useState({ hidden: true, done: [] });

  useEffect(() => {
    const saved = read(key, null);
    setState(saved ? { hidden: !!saved.hidden, done: saved.done || [] } : { hidden: false, done: [] });
  }, [key]);

  if (hasData || state.hidden) return null;
  const save = (next) => { setState(next); write(key, next); };
  const toggle = (id) => save({ ...state, done: state.done.includes(id) ? state.done.filter((x) => x !== id) : [...state.done, id] });
  const allDone = state.done.length === STEPS.length;
  const name = (user?.name || "").split(" ")[0];

  return (
    <section className="wo-card" aria-label="Welcome to FinPilot">
      <button className="wo-skip" onClick={() => save({ ...state, hidden: true })} aria-label="Skip onboarding"><X size={16} /> Skip for now</button>
      <h2>Welcome to FinPilot{name ? `, ${name}` : ""}!</h2>
      <p>Your personal finance journey starts here. You can skip this and finish later.</p>
      <div className="wo-bar" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={state.done.length}><span style={{ width: `${(state.done.length / STEPS.length) * 100}%` }} /></div>
      <ol className="wo-steps">
        {STEPS.map((s) => {
          const on = state.done.includes(s.id);
          return (
            <li key={s.id} className={on ? "is-done" : ""}>
              <button type="button" onClick={() => toggle(s.id)} aria-pressed={on} aria-label={`Mark "${s.title}" ${on ? "not done" : "done"}`}>{on ? <CheckCircle2 size={20} /> : <Circle size={20} />}</button>
              <div><b>{s.title}</b><span>{s.text}</span></div>
              <Link to={s.to}>Open</Link>
            </li>
          );
        })}
      </ol>
      {allDone && <button className="wo-finish" onClick={() => save({ ...state, hidden: true })}>All done. Hide this guide</button>}
    </section>
  );
}
