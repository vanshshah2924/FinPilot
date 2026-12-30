// Goals API:
//   GET/POST /api/goals   GET/PUT/DELETE /api/goals/:id   POST /api/goals/:id/contribute
// Field names match server/models/Goal.js (snake_case).
//
// ⚠ Check: the `api` import and BASE ("/goals" if axios baseURL ends with "/api")
import api from "./api";

const BASE = "/goals";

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

const day = (v) => (v ? String(v).slice(0, 10) : "");

// Backend -> UI shape. remaining / progress / status come from the server.
const normalize = (g) => ({
  id: g._id || g.id,
  name: g.name || "",
  targetAmount: Number(g.target_amount || 0),
  savedAmount: Number(g.saved_amount || 0),
  targetDate: day(g.target_date),
  description: g.description || "",
  icon: g.icon || "savings",
  color: g.color || "#2563EB",
  isCompleted: Boolean(g.is_completed),
  remaining: Number(g.remaining || 0),
  progress: Number(g.progress || 0),
  status: g.status || "on_track",
  daysRemaining: Number(g.days_remaining || 0),
  createdAt: g.createdAt || "",
});

const normalizeContribution = (c) => ({
  id: c._id || c.id,
  amount: Number(c.amount || 0),
  type: c.type || "deposit",
  note: c.note || "",
  date: c.date || c.createdAt,
});

const toPayload = (f) => ({
  name: f.name,
  target_amount: f.targetAmount,
  saved_amount: f.savedAmount,
  target_date: f.targetDate,
  description: f.description,
  icon: f.icon,
  color: f.color,
});

export const getGoals = () =>
  call(async () => {
    const { data } = await api.get(BASE);
    const list = Array.isArray(data) ? data : data?.data || data?.goals || [];
    return list.map(normalize);
  });

export const getGoal = (id) =>
  call(async () => {
    const { data } = await api.get(`${BASE}/${id}`);
    const g = data?.data || data;
    return {
      ...normalize(g),
      contributions: (g.contributions || []).map(normalizeContribution),
      stats: {
        thisMonth: Number(g.stats?.thisMonth || 0),
        avgMonthly: Number(g.stats?.avgMonthly || 0),
        estimatedMonths: g.stats?.estimatedMonths ?? null,
      },
    };
  });

export const createGoal = (form) => call(() => api.post(BASE, toPayload(form)));
export const updateGoal = (id, form) => call(() => api.put(`${BASE}/${id}`, toPayload(form)));
export const deleteGoal = (id) => call(() => api.delete(`${BASE}/${id}`));
export const contributeToGoal = (id, { amount, note }) =>
  call(() => api.post(`${BASE}/${id}/contribute`, { amount, note }));