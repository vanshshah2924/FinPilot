// Reads your EXISTING AuthContext without changing it. Works whether it exposes
// isAuthenticated, user or token, and whether it has a loading flag or not.
export function readAuth(auth) {
  const a = auth || {};
  const isAuthenticated = typeof a.isAuthenticated === "boolean" ? a.isAuthenticated : !!(a.user || a.token);
  const loading = !!(a.loading ?? a.isLoading ?? a.initializing ?? false);
  return { isAuthenticated, loading, user: a.user || null, logout: typeof a.logout === "function" ? a.logout : () => {} };
}
