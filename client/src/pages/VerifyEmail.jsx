import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { verifyEmail } from '../services/securityService';
import './Account.css';

export default function VerifyEmail() {
  const [state, setState] = useState({ status: 'loading', message: '' });
  const ran = useRef(false); // React StrictMode runs effects twice in dev; the token is single-use

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) return setState({ status: 'error', message: 'This verification link is missing its token.' });
    window.history.replaceState({}, '', window.location.pathname);
    verifyEmail(token)
      .then((r) => setState({ status: 'ok', message: r.message }))
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, []);

  return (
    <div className="ac-public">
      <div className="ac-public-card ac-public-center">
        {state.status === 'loading' && (<><Loader2 size={44} className="ac-icon-info ac-spin" /><h2>Verifying your email…</h2></>)}
        {state.status === 'ok' && (<><CheckCircle2 size={44} className="ac-icon-ok" /><h2>Email verified</h2><p className="ac-muted">{state.message}</p>
          <Link className="ac-btn primary block" to="/login">Continue to FinPilot</Link></>)}
        {state.status === 'error' && (<><XCircle size={44} className="ac-icon-bad" /><h2>Couldn't verify</h2><p className="ac-muted">{state.message}</p>
          <Link className="ac-btn primary block" to="/profile">Request a new link</Link></>)}
      </div>
    </div>
  );
}
