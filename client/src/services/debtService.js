import API from "./api";

export const getDebts = (params) => API.get("/debts", { params });
export const getDebtSummary = () => API.get("/debts/summary");
export const getDebt = (id) => API.get(`/debts/${id}`);
export const createDebt = (data) => API.post("/debts", data);
export const updateDebt = (id, data) => API.put(`/debts/${id}`, data);
export const deleteDebt = (id) => API.delete(`/debts/${id}`);
export const getRepayments = (id) => API.get(`/debts/${id}/repayments`);
export const recordRepayment = (id, data) => API.post(`/debts/${id}/repayments`, data);
export const deleteRepayment = (id, repId) => API.delete(`/debts/${id}/repayments/${repId}`);
export const settleDebt = (id) => API.patch(`/debts/${id}/settle`);