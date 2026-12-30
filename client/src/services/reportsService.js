import API from "./api";

export async function fetchReport({ from, to, type, categoryId, accountId }) {
  const params = { from, to, tzOffset: new Date().getTimezoneOffset() };
  if (type && type !== "all") params.type = type;
  if (categoryId) params.categoryId = categoryId;
  if (accountId) params.accountId = accountId;
  const res = await API.get("/reports", { params });
  return res.data.data;
}

export async function fetchReportOptions() {
  const res = await API.get("/reports/options");
  return res.data.data;
}
