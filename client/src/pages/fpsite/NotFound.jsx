import { Link } from 'react-router-dom';
import { usePageTitle } from '../../components/fpsite/Ui';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="fp-404">
      <div className="fp-container">
        <p className="big">404</p>
        <h1 style={{ fontSize: '2rem', margin: '12px 0' }}>This page does not exist</h1>
        <p className="fp-lead" style={{ margin: '0 auto 24px' }}>The link may be wrong or the page may have moved.</p>
        <Link className="fp-btn primary" to="/">Back to home</Link>
      </div>
    </section>
  );
}
