// Notifications API:
//   GET /api/notifications            GET /api/notifications/unread-count
//   PATCH /api/notifications/:id/read PATCH /api/notifications/read-all
//   DELETE /api/notifications/:id     GET/PATCH /api/notifications/preferences
//
// ⚠ Check: the `api` import and BASE ("/notifications" if axios baseURL ends with "/api")
import api from "./api";

const BASE = "/notifications";

// Lets the header bell refresh its count when the page or dropdown changes something
export const NOTIFICATIONS_CHANGED = "finpilot:notifications-changed";
const announce = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

const errorMessage = (e) => {
  if (e.response?.status === 401) return "Your session has expired. Please log in again.";
  if (e.response) return e.response.data?.message || e.response.data?.error || `Request failed (${e.response.status}).`;
  if (e.request) return "Can't reach the server. Check your connection and try again.";
  return e.message || "Something went wrong.";
};

async function call(fn) {
  try {
    return await fn();
  } catch (e) {
    throw new Error(errorMessage(e));
  }
}

// Only same-app paths are ever used for navigation
export const safePath = (u) => (typeof u === "string" && /^\/(?!\/)/.test(u) ? u : "");

const normalize = (n) => ({
  id: n._id || n.id,
  type: n.type || "system",
  level: n.level || "info",
  title: n.title || "",
  message: n.message || "",
  isRead: Boolean(n.is_read),
  targetUrl: safePath(n.target_url),
  createdAt: n.createdAt || "",
});

export const getNotifications = ({ filter = "all", type = "all", limit = 50 } = {}) =>
  call(async () => {
    const params = { limit };
    if (filter !== "all") params.filter = filter;
    if (type !== "all") params.type = type;
    const { data } = await api.get(BASE, { params });
    const list = Array.isArray(data) ? data : data?.data || [];
    return { items: list.map(normalize), unread: Number(data?.unread_count || 0) };
  });

export const getUnreadCount = () =>
  call(async () => {
    const { data } = await api.get(`${BASE}/unread-count`);
    return Number(data?.count || 0);
  });

export const markRead = (id) =>
  call(async () => {
    await api.patch(`${BASE}/${id}/read`);
    announce();
  });

export const markAllRead = () =>
  call(async () => {
    await api.patch(`${BASE}/read-all`);
    announce();
  });

export const dismissNotification = (id) =>
  call(async () => {
    await api.delete(`${BASE}/${id}`);
    announce();
  });

export const getPreferences = () =>
  call(async () => {
    const { data } = await api.get(`${BASE}/preferences`);
    return data?.data || data;
  });

export const updatePreferences = (changes) =>
  call(async () => {
    const { data } = await api.patch(`${BASE}/preferences`, changes);
    return data?.data || data;
  });