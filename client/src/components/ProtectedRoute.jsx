import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import API from "../services/api";
import { readAuth } from "../utils/authState";

/**
 * Blocks every private page for visitors who are not logged in.
 * A token sitting in localStorage is not proof, so once per visit we ask the
 * server (GET /api/profile). 401 = token is dead -> log out and go to /login.
 * Network errors or a missing endpoint (404) do NOT log the user out.
 */
export default function ProtectedRoute({ verify = true }) {
  const { isAuthenticated, loading, logout } = readAuth(useAuth());
  const location = useLocation();
  const [checked, setChecked] = useState(!verify);
  const [dead, setDead] = useState(false);

  useEffect(() => {
    if (!verify || loading || !isAuthenticated || checked) return;
    let cancelled = false;
    API.get("/profile")
      .catch((err) => { if (err?.response?.status === 401 && !cancelled) setDead(true); })
      .finally(() => { if (!cancelled) setChecked(true); });
    return () => { cancelled = true; };
  }, [verify, loading, isAuthenticated, checked]);

  useEffect(() => { if (dead) logout(); }, [dead]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || (isAuthenticated && !checked)) {
    return <div role="status" aria-busy="true" style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#64748b", fontFamily: "system-ui" }}><style>{"@keyframes fp-spin{to{transform:rotate(360deg)}}"}</style><Loader2 size={24} style={{ animation: "fp-spin 1s linear infinite" }} /></div>;
  }
  if (!isAuthenticated || dead) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
