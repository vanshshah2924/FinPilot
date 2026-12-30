// Categories API:
//   GET/POST /api/categories    PUT/DELETE /api/categories/:id
//
// ⚠ Check to match your project:
//   1. the `api` import (your axios instance)
//   2. BASE ("/categories" if axios baseURL ends with "/api", else "/api/categories")
//   3. normalize() / toPayload() field names below
import api from "./api";

const BASE = "/categories";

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

// Backend -> UI shape
const normalize = (c) => ({
  id: c._id || c.id,
  name: c.name || "Untitled",
  type: c.type ? String(c.type).toLowerCase() : "expense", // "income" | "expense"
  icon: c.icon || "",
  color: c.color || "",
});

// UI -> backend payload (icon/color are ignored by the backend if your schema doesn't have them)
const toPayload = ({ name, type, icon, color }) => ({ name, type, icon, color });

export const getCategories = () =>
  call(async () => {
    const { data } = await api.get(BASE);
    const list = Array.isArray(data) ? data : data?.categories || data?.data || [];
    return list.map(normalize);
  });

export const createCategory = (form) => call(() => api.post(BASE, toPayload(form)));
export const updateCategory = (id, form) => call(() => api.put(`${BASE}/${id}`, toPayload(form)));
export const deleteCategory = (id) => call(() => api.delete(`${BASE}/${id}`));