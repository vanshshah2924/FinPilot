import { Wallet, Target, Repeat, Landmark, Info, X } from "lucide-react";

const ICONS = {
  budget: Wallet,
  goal: Target,
  recurring: Repeat,
  debt: Landmark,
  system: Info,
};

export const timeAgo = (iso) => {
  if (!iso) return "";
  const diff = Date.now() - Date.parse(iso);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export default function NotificationItem({ n, onOpen, onDismiss }) {
  const Icon = ICONS[n.type] || Info;

  return (
    <li className={`nt-item ${n.isRead ? "" : "unread"}`}>
      <button className="nt-item-main" onClick={() => onOpen(n)}>
        <span className={`nt-icon ${n.level}`}><Icon size={18} /></span>
        <span className="nt-body">
          <strong>{n.title}</strong>
          <span className="nt-msg">{n.message}</span>
          <span className="nt-time">{timeAgo(n.createdAt)}</span>
        </span>
        {!n.isRead && <span className="nt-dot" role="img" aria-label="Unread" />}
      </button>
      <button className="nt-x" aria-label={`Dismiss: ${n.title}`} onClick={() => onDismiss(n)}>
        <X size={16} />
      </button>
    </li>
  );
}