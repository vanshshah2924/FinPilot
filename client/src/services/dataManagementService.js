import API from "./api";

const tz = () => new Date().getTimezoneOffset();
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== null && v !== undefined));

// Files come back as blobs so the browser does not try to parse them as JSON.
export const exportTransactions = ({ from, to, type } = {}) =>
  API.get("/data-management/export/transactions", {
    params: clean({ from, to, type: type === "all" ? "" : type, tzOffset: tz() }),
    responseType: "blob",
  });

export const exportReport = ({ from, to } = {}) =>
  API.get("/data-management/export/report", { params: clean({ from, to, tzOffset: tz() }), responseType: "blob" });

export const getImportHistory = () => API.get("/data-management/import-history").then((r) => r.data.data);
export const getPrivacyInfo = () => API.get("/data-management/privacy").then((r) => r.data.data);

// DELETE with a body: Axios needs it under `data`.
export const deleteAccount = (password, confirmation) =>
  API.delete("/data-management/account", { data: { password, confirmation } }).then((r) => r.data.data);

function fileNameFrom(res, fallback) {
  const m = /filename="?([^";]+)"?/i.exec(res.headers?.["content-disposition"] || "");
  return m ? m[1] : fallback;
}

// Save an Axios blob response as a file download.
export function saveBlob(res, fallbackName) {
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFrom(res, fallbackName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Errors from blob requests arrive as a Blob; read the JSON message inside it.
export async function dmErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  const data = err?.response?.data;
  try {
    if (data instanceof Blob) return JSON.parse(await data.text()).message || fallback;
  } catch { /* fall through */ }
  if (data?.message) return data.message;
  if (err?.response?.status === 401) return "Your session has expired. Please log in again.";
  return err?.response ? fallback : "Cannot reach the server. Check your connection.";
}
