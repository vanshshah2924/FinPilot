import API from "./api";

// filters = { from: "YYYY-MM-DD", to: "YYYY-MM-DD" }
export const getSummary = (filters) => API.get("/analytics/summary", { params: filters });
export const getMonthlyTrends = (filters) => API.get("/analytics/monthly-trends", { params: filters });
export const getCategoryBreakdown = (filters) => API.get("/analytics/category-breakdown", { params: filters });
export const getTopExpenses = (filters) => API.get("/analytics/top-expenses", { params: { ...filters, limit: 5 } });