// Budgets API: GET/POST /api/budgets, PUT/DELETE /api/budgets/:id
// Field names match server/models/Budget.js (snake_case).
//
// ⚠ Check: the `api` import and BASE ("/budgets" if axios baseURL ends with "/api")
import api from "./api";

const BASE = "/budgets";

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

const idOf = (v) => (v && typeof v === "object" ? v._id || v.id : v) || "";
const nameOf = (v) => (v && typeof v === "object" ? v.name : "") || "";
const day = (v) => (v ? String(v).slice(0, 10) : ""); // "YYYY-MM-DD"

// Backend -> UI shape (`spent` is calculated by the server from expense transactions)
const normalize = (b) => ({
  id: b._id || b.id,
  categoryId: idOf(b.category_id),
  categoryName: nameOf(b.category_id),
  amount: Number(b.amount || 0),
  spent: Number(b.spent || 0),
  period: b.period || "monthly",
  startDate: day(b.start_date),
  endDate: day(b.end_date),
  alertPercentage: Number(b.alert_percentage ?? 80),
  isActive: b.is_active !== false,
});

const toPayload = (f) => ({
  category_id: f.categoryId,
  amount: f.amount,
  period: f.period,
  start_date: f.startDate,
  end_date: f.endDate,
  alert_percentage: f.alertPercentage,
  is_active: f.isActive,
});

export const getBudgets = () =>
  call(async () => {
    const { data } = await api.get(BASE);
    const list = Array.isArray(data) ? data : data?.data || data?.budgets || [];
    return list.map(normalize);
  });

export const createBudget = (form) => call(() => api.post(BASE, toPayload(form)));
export const updateBudget = (id, form) => call(() => api.put(`${BASE}/${id}`, toPayload(form)));
export const deleteBudget = (id) => call(() => api.delete(`${BASE}/${id}`));