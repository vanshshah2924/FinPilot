import { LayoutDashboard, Wallet, ArrowLeftRight, PiggyBank, Target, BarChart3, Upload } from 'lucide-react';
import { CountUp } from './Ui';

// Illustrative app window. Every figure is sample data and the window says so.
const NAV = [[LayoutDashboard, 'Dashboard'], [Wallet, 'Accounts'], [ArrowLeftRight, 'Transactions'], [PiggyBank, 'Budgets'], [Target, 'Goals'], [BarChart3, 'Analytics'], [Upload, 'Import']];
const INC = [55, 48, 62, 58, 64, 60, 66, 63, 70, 62, 68, 76];
const EXP = [32, 28, 35, 30, 38, 29, 34, 31, 36, 28, 33, 30];
const MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const CATS = [['Food', 38, '#10b981'], ['Bills', 27, '#38bdf8'], ['Transport', 15, '#a78bfa'], ['Other', 20, '#f59e0b']];
const R = 30, C = 2 * Math.PI * R;

export function AppWindow() {
  let off = 0;
  return (
    <div className="fp-app" role="img" aria-label="Illustrative FinPilot dashboard using sample data">
      <aside className="fp-app-side" aria-hidden="true">
        <div className="fp-app-logo"><i /> FinPilot</div>
        <ul>{NAV.map(([I, t], i) => <li key={t} className={i === 0 ? 'on' : ''}><I size={15} />{t}</li>)}</ul>
      </aside>
      <div className="fp-app-main">
        <div className="fp-app-top"><h3>Dashboard</h3><span className="fp-badge">Sample data, not a real account</span></div>
        <div className="fp-stats">
          <div className="fp-stat dark"><span>Total balance</span><b><CountUp to={124500} prefix="₹" /></b></div>
          <div className="fp-stat"><span>Income</span><b><CountUp to={62500} prefix="₹" /></b><em>+8.4%</em></div>
          <div className="fp-stat"><span>Expenses</span><b><CountUp to={7200} prefix="₹" /></b><em className="neg">−4.1%</em></div>
          <div className="fp-stat"><span>Saved</span><b><CountUp to={55300} prefix="₹" /></b><em>+12%</em></div>
        </div>
        <div className="fp-app-grid">
          <div className="fp-box">
            <h4>Cash flow</h4>
            <div className="fp-legend"><span><i style={{ background: '#10b981' }} />Income</span><span><i style={{ background: '#94a3b8' }} />Expenses</span></div>
            <div className="fp-chart" aria-hidden="true">{INC.map((v, i) => <div key={i}><i style={{ height: `${v}%`, '--i': i }} /><i className="x" style={{ height: `${EXP[i]}%`, '--i': i }} /></div>)}</div>
            <div className="fp-months" aria-hidden="true">{MON.map((m, i) => <span key={i}>{m}</span>)}</div>
          </div>
          <div className="fp-box">
            <h4>Spending by category</h4>
            <div className="fp-donut">
              <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
                <circle cx="42" cy="42" r={R} fill="none" stroke="#e8eef5" strokeWidth="11" />
                {CATS.map(([n, p, col]) => { const len = (C * p) / 100; const el = <circle className="seg" key={n} cx="42" cy="42" r={R} fill="none" stroke={col} strokeWidth="11" strokeDasharray={`${len - 2} ${C - len + 2}`} strokeDashoffset={-off} style={{ '--C': C }} />; off += len; return el; })}
              </svg>
              <ul>{CATS.map(([n, p, col]) => <li key={n}><span><i style={{ background: col }} />{n}</span><b>{p}%</b></li>)}</ul>
            </div>
            <ul className="fp-tx" style={{ marginTop: 10 }}>
              <li><span>Salary</span><span className="fp-pos">+₹50,000</span></li>
              <li><span>Groceries</span><span className="fp-neg">−₹2,450</span></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export const Orbit = ({ side, icon: I, title, sub }) => (
  <div className={`fp-orbit ${side}`} aria-hidden="true"><span className="dot"><I size={17} /></span><span>{title}<small>{sub}</small></span></div>
);
export default AppWindow;
