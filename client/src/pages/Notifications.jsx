import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCheck, BellOff } from "lucide-react";
import { getNotifications, markRead, markAllRead, dismissNotification } from "../services/notificationService";
import NotificationItem from "../components/notifications/NotificationItem";
import NotificationPreferences from "../components/notifications/NotificationPreferences";
import "../components/notifications/Notifications.css";

const READ_FILTERS = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
];

const TYPE_FILTERS = [
  { value: "all", label: "All types" },
  { value: "budget", label: "Budgets" },
  { value: "goal", label: "Goals" },
];

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [type, setType] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await getNotifications({ filter, type, limit: 100 });
      setItems(res.items);
      setUnread(res.unread);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filter, type]);

  useEffect(() => { load(); }, [load]);

  const open = async (n) => {
    try {
      if (!n.isRead) {
        await markRead(n.id);
        setItems((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
        setUnread((c) => Math.max(c - 1, 0));
      }
    } catch (e) {
      setError(e.message);
      return;
    }
    if (n.targetUrl) navigate(n.targetUrl);
  };

  const dismiss = async (n) => {
    try {
      await dismissNotification(n.id);
      setItems((list) => list.filter((x) => x.id !== n.id));
      if (!n.isRead) setUnread((c) => Math.max(c - 1, 0));
    } catch (e) {
      setError(e.message);
    }
  };

  const readAll = async () => {
    setBusy(true);
    try {
      await markAllRead();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const filtered = filter !== "all" || type !== "all";

  return (
    <div className="nt-page">
      <header className="nt-header">
        <div>
          <h2 className="nt-title">Notifications</h2>
          <p className="nt-muted">Budget alerts and goal reminders based on your own records.</p>
        </div>
        <button className="nt-btn" onClick={readAll} disabled={busy || unread === 0}>
          <CheckCheck size={16} /> Mark all as read
        </button>
      </header>

      <div className="nt-toolbar">
        <div className="nt-tabs" role="tablist" aria-label="Read filter">
          {READ_FILTERS.map((f) => (
            <button
              key={f.value}
              role="tab"
              aria-selected={filter === f.value}
              className={`nt-tab ${filter === f.value ? "active" : ""}`}
              onClick={() => setFilter(f.value)}
            >
              {f.label}{f.value === "unread" && unread > 0 ? ` (${unread})` : ""}
            </button>
          ))}
        </div>
        <select className="nt-select" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
          {TYPE_FILTERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && (
        <div className="nt-card nt-load-error" role="alert">
          <p>{error}</p>
          <button className="nt-btn" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="nt-muted">Loading notifications…</p>}

      {!loading && !error && items.length === 0 && (
        <section className="nt-card nt-empty">
          <BellOff size={36} aria-hidden="true" />
          <h3>{filtered ? "No matching notifications" : "No notifications yet"}</h3>
          <p className="nt-muted">
            {filtered
              ? "Try a different filter."
              : "You'll be notified when a budget nears its limit or a goal's deadline approaches."}
          </p>
        </section>
      )}

      {items.length > 0 && (
        <section className="nt-card nt-list-card" aria-label="Notifications">
          <ul className="nt-list">
            {items.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} onDismiss={dismiss} />)}
          </ul>
        </section>
      )}

      <NotificationPreferences />
    </div>
  );
}