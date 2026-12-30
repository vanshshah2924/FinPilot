import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { readAuth } from "../utils/authState";

/** Landing, Login, Register: a logged-in user is sent straight to the dashboard. */
export default function PublicRoute({ redirectTo = "/dashboard" }) {
  const { isAuthenticated, loading } = readAuth(useAuth());
  if (loading) return null;
  return isAuthenticated ? <Navigate to={redirectTo} replace /> : <Outlet />;
}
