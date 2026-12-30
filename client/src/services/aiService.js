import API from "./api";

// Only the period and insight type are sent. Totals and the user id come from the server.
export const generateInsights = ({ month, year, insightType = "overall" }) =>
  API.post(
    "/ai/insights",
    { period: "monthly", month, year, insightType, tzOffset: new Date().getTimezoneOffset() },
    { timeout: 90000 }
  ).then((res) => res.data.data);

export function aiError(err) {
  const s = err?.response?.status;
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === "ECONNABORTED") return "The request took too long. Please try again.";
  if (s === 401) return "Your session has expired. Please log in again.";
  return err?.response ? "Could not generate insights right now." : "Cannot reach the server. Check your connection.";
}
