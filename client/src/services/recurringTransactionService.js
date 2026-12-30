
import api from "./api";

const unwrap = async (request) => {
  try {
    const response = await request;
    return response.data;
  } catch (err) {
    throw new Error(
      err.response?.data?.message ||
      err.message ||
      "Something went wrong"
    );
  }
};

// GET all recurring schedules
export const getRecurringTransactions = () =>
  unwrap(api.get("/recurring-transactions"));

// GET one schedule
export const getRecurringTransaction = (id) =>
  unwrap(api.get(`/recurring-transactions/${id}`));

// CREATE schedule
export const createRecurringTransaction = async (data) => {
  const response = await unwrap(
    api.post("/recurring-transactions", data)
  );

  return response.rule || response;
};

// UPDATE schedule
export const updateRecurringTransaction = async (id, data) => {
  const response = await unwrap(
    api.put(`/recurring-transactions/${id}`, data)
  );

  return response.rule || response;
};

// PAUSE / RESUME schedule
export const updateRecurringStatus = async (id, status) =>
  unwrap(
    api.patch(`/recurring-transactions/${id}/status`, {
      status,
    })
  );

// DELETE schedule
export const deleteRecurringTransaction = (id) =>
  unwrap(api.delete(`/recurring-transactions/${id}`));

// GET generated transaction history
export const getRecurringHistory = (id) =>
  unwrap(api.get(`/recurring-transactions/${id}/history`));
