// Accounts API: GET/POST /api/accounts, PUT/DELETE /api/accounts/:id
//
// ⚠ Check these two lines to match your project:
//   1. the import below  -> path to your existing axios instance (api.js)
//   2. BASE              -> use "/accounts" if your axios baseURL already ends
//                           with "/api", otherwise use "/api/accounts"
import api from "./api";

const BASE = "/accounts";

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

// Backend -> UI shape. Change field names here if your Account model differs.
const normalize = (a) => ({
  id: a._id || a.id,
  name: a.name || "Untitled account",
  type: String(a.type || "bank").toLowerCase(),
  balance: Number(a.balance ?? a.currentBalance ?? a.initialBalance ?? 0),
  description: a.description || "",
  isActive: a.isActive !== false && a.status !== "inactive",
  createdAt: a.createdAt || null,
});

// UI -> backend payload. Change field names here if needed.
const toPayload = ({ name, type, balance, description, isActive }) => ({
  name,
  type,
  balance,
  initialBalance: balance,
  description,
  isActive,
});

export const getAccounts = () =>
  call(async () => {
    const { data } = await api.get(BASE);
    const list = Array.isArray(data) ? data : data?.accounts || data?.data || [];
    return list.map(normalize);
  });

export const createAccount = (form) => call(() => api.post(BASE, toPayload(form)));
export const updateAccount = (id, form) => call(() => api.put(`${BASE}/${id}`, toPayload(form)));
export const deleteAccount = (id) => call(() => api.delete(`${BASE}/${id}`));