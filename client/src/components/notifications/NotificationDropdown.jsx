import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getNotifications, markRead, markAllRead, dismissNotification } from "../../services/notificationService";
import NotificationItem from "./NotificationItem";
import "./Notifications.css";

export default function NotificationDropdown({ onClose }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await getNotifications({ limit: 8 });
      setItems(res.items);
      setUnread(res.unread);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = async (n) => {
    try {
      if (!n.isRead) await markRead(n.id);
    } catch {
      /* navigating still matters more than the read flag */
    }
    onClose();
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
    try {
      await markAllRead();
      setItems((list) => list.map((x) => ({ ...x, isRead: true })));
      setUnread(0);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="nt-dropdown" role="dialog" aria-label="Notifications">
      <div className="nt-drop-head">
        <h3>Notifications</h3>
        <button className="nt-link" onClick={readAll} disabled={unread === 0}>Mark all as read</button>
      </div>

      <div className="nt-drop-body">
        {loading && <p className="nt-muted nt-pad">Loading…</p>}
        {error && <p className="nt-error nt-pad" role="alert">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="nt-muted nt-pad">You're all caught up. New alerts will show up here.</p>
        )}
        {items.length > 0 && (
          <ul className="nt-list">
            {items.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} onDismiss={dismiss} />)}
          </ul>
        )}
      </div>

      <div className="nt-drop-foot">
        <Link to="/notifications" onClick={onClose}>View all notifications</Link>
      </div>
    </div>
  );
}