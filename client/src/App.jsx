
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Forgotpassword from "./pages/Forgotpassword";
import ResetPassword from "./pages/ResetPassword";
import Accounts from "./pages/Accounts";
import Transactions from "./pages/Transactions";
import Categories from "./pages/Categories";
import Budgets from "./pages/Budgets";
import Goals from "./pages/Goals";
import RecurringTransactions from "./pages/RecurringTransactions";
import Debts from "./pages/Debts";
import Analytics from "./pages/Analytics";
import Notifications from "./pages/Notifications";
import Calculator from "./pages/Calculator";
import Reports from "./pages/Reports";
import ImportTransactions from "./pages/ImportTransactions";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import Security from "./pages/Security";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import VerifyEmail from "./pages/VerifyEmail";
import AIInsights from "./pages/AIInsights";
import AuthLayout from "./layouts/AuthLayout";

import { AuthProvider, useAuth } from "./context/AuthContext";

// NEW: Public website routes
import {
  publicRoutes,
  PublicNotFound,
  PublicLayout,
} from "./pages/publicRoutes";

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

function AppRoutes() {
  return (
    <Routes>

      {/* =========================
          PUBLIC WEBSITE ROUTES
      ========================== */}

      {publicRoutes}

      {/* =========================
          AUTHENTICATION ROUTES
      ========================== */}

      <Route element={<AuthLayout />}>
  <Route
    path="/login"
    element={
      <PublicRoute>
        <Login />
      </PublicRoute>
    }
  />

  <Route
    path="/register"
    element={
      <PublicRoute>
        <Register />
      </PublicRoute>
    }
  />
</Route>

      <Route
        path="/forgot-password"
        element={
          <PublicRoute>
            <Forgotpassword />
          </PublicRoute>
        }
      />

      <Route
        path="/reset-password"
        element={
          <PublicRoute>
            <ResetPassword />
          </PublicRoute>
        }
      />

      <Route
        path="/verify-email"
        element={<VerifyEmail />}
      />

      {/* =========================
          PROTECTED FINPILOT APP
      ========================== */}

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >

        <Route path="/dashboard" element={<Dashboard />} />

        <Route path="/accounts" element={<Accounts />} />

        <Route path="/transactions" element={<Transactions />} />

        <Route path="/categories" element={<Categories />} />

        <Route path="/budgets" element={<Budgets />} />

        <Route path="/goals" element={<Goals />} />

        <Route
          path="/recurring"
          element={<RecurringTransactions />}
        />

        <Route path="/debts" element={<Debts />} />

        <Route path="/analytics" element={<Analytics />} />

        <Route path="/notifications" element={<Notifications />} />

        <Route path="/reports" element={<Reports />} />

        <Route path="/calculators" element={<Calculator />} />

        <Route
          path="/import-transactions"
          element={<ImportTransactions />}
        />

        <Route path="/ai-insights" element={<AIInsights />} />

        <Route path="/profile" element={<Profile />} />

        <Route path="/settings" element={<Settings />} />

        <Route path="/security" element={<Security />} />

      </Route>

      {/* =========================
          PUBLIC WEBSITE 404
      ========================== */}

      <Route element={<PublicLayout />}>
        <Route
          path="*"
          element={<PublicNotFound />}
        />
      </Route>

    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
