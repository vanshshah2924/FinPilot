import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import {
  Header,
  Footer,
} from "../components/fpsite/PublicLayout";
import "./AuthLayout.css";

export default function AuthLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="fp-site fp-auth-site">
      <Header />

      <main className="fp-auth-main">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}