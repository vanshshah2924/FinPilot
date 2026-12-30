import API from "./api";

const tz = () => new Date().getTimezoneOffset();

export async function fetchHealthScore() {
  const res = await API.get("/health-score", { params: { tzOffset: tz() } });
  return res.data.data;
}

export async function fetchSnapshot() {
  const res = await API.get("/health-score/snapshot", { params: { tzOffset: tz() } });
  return res.data.data;
}

export function errorMessage(err, fallback = "Something went wrong. Please try again.") {
  return err?.response?.data?.message || (err?.response ? fallback : "Cannot reach the server. Check your connection.");
}
