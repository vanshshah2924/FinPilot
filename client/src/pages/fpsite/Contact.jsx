import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Copy, Check, HelpCircle, ShieldCheck } from 'lucide-react';
import { SITE, CONTACT_TOPICS } from '../../data/publicContent';
import { Reveal, usePageTitle } from '../../components/fpsite/Ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Contact() {
  usePageTitle('Contact');
  const [v, setV] = useState({ name: '', email: '', subject: '', message: '' });
  const [errs, setErrs] = useState({});
  const [opened, setOpened] = useState(false);
  const [copied, setCopied] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const x = {};
    if (!v.name.trim()) x.name = 'Enter your full name.';
    if (!EMAIL.test(v.email.trim())) x.email = 'Enter a valid email address.';
    if (!v.subject) x.subject = 'Choose a subject.';
    if (v.message.trim().length < 10) x.message = 'Write at least 10 characters.';
    setErrs(x);
    if (Object.keys(x).length) return;
    const body = `${v.message}\n\nFrom: ${v.name} <${v.email}>`;
    window.location.href = `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(`FinPilot: ${v.subject}`)}&body=${encodeURIComponent(body)}`;
    setOpened(true);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(SITE.contactEmail); setCopied(true); setTimeout(() => setCopied(false), 2200); } catch { setCopied(false); }
  };

  const err = (k) => errs[k] && <p className="err" role="alert">{errs[k]}</p>;

  return (
    <>
      <section className="fp-pagehead">
        <div className="fp-container">
          <p className="fp-crumbs"><Link to="/">Home</Link> / Contact</p>
          <h1>Let’s <span className="fp-grad">talk.</span></h1>
          <p className="fp-lead">We’re here to help you manage your finances better. Have a question, feedback or need assistance? Send us a message and get in touch with the FinPilot team.</p>
        </div>
      </section>

      <section className="fp-section" style={{ paddingTop: 64 }}>
        <div className="fp-container fp-contact">
          <Reveal className="fp-formcard">
            <h2 style={{ fontSize: '1.6rem', marginBottom: 6 }}>Send us a message</h2>
            <p className="fp-muted" style={{ marginBottom: 22 }}>Fill in the form and your email app opens with the message ready to send.</p>
            {!SITE.contactEmail ? (
              <div className="fp-alert warn" role="status">Contact is not set up yet, so messages cannot be sent from this page. Check back soon.</div>
            ) : (
              <form className="fp-form" onSubmit={submit} noValidate>
                <div className="fp-two">
                  <div className="fp-field"><label htmlFor="c-name">Full name</label><input id="c-name" value={v.name} onChange={set('name')} aria-invalid={!!errs.name} autoComplete="name" />{err('name')}</div>
                  <div className="fp-field"><label htmlFor="c-email">Email address</label><input id="c-email" type="email" value={v.email} onChange={set('email')} aria-invalid={!!errs.email} autoComplete="email" />{err('email')}</div>
                </div>
                <div className="fp-field">
                  <label htmlFor="c-subject">Subject</label>
                  <select id="c-subject" value={v.subject} onChange={set('subject')} aria-invalid={!!errs.subject}>
                    <option value="">Select a subject</option>
                    {CONTACT_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>{err('subject')}
                </div>
                <div className="fp-field">
                  <label htmlFor="c-message">Your message</label>
                  <textarea id="c-message" value={v.message} onChange={set('message')} aria-invalid={!!errs.message} placeholder="How can we help?" />
                  <p className="fp-count">{v.message.trim().length} characters</p>{err('message')}
                </div>
                <button className="fp-btn primary" type="submit"><Mail size={18} /> Open my email app</button>
                {opened && <div className="fp-alert ok" role="status">Your email app should now be open with the message ready. It is only sent when you press send there. If nothing opened, email {SITE.contactEmail} directly.</div>}
              </form>
            )}
          </Reveal>

          <div className="fp-side">
            <Reveal className="fp-mailcard" delay={100}>
              <span className="fp-mailicon"><Mail size={22} /></span>
              <h3>Email support</h3>
              <p>For questions, technical assistance, feedback or suggestions, contact us at:</p>
              {SITE.contactEmail ? (<>
                <a className="fp-mailaddr" href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>
                <div className="fp-cta-row" style={{ justifyContent: 'flex-start', marginTop: 16 }}>
                  <a className="fp-btn primary sm" href={`mailto:${SITE.contactEmail}`}>Write an email</a>
                  <button type="button" className="fp-btn light sm" onClick={copy}>{copied ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy address</>}</button>
                </div>
              </>) : <p>No contact address has been set up yet.</p>}
            </Reveal>

            <Reveal className="fp-topics" delay={160}>
              <h3>What can we help with?</h3>
              <ul>{CONTACT_TOPICS.map((t) => <li key={t}>{t}</li>)}</ul>
            </Reveal>

            <Reveal className="fp-quick" delay={220}>
              <Link to="/faq"><HelpCircle size={18} /><span><b>Read the FAQ</b><small>Quick answers to common questions</small></span></Link>
              <Link to="/security-info"><ShieldCheck size={18} /><span><b>Security information</b><small>How your data is handled</small></span></Link>
            </Reveal>
          </div>
        </div>

        <div className="fp-container" style={{ marginTop: 56 }}>
          <Reveal className="fp-brandstrip">
            <h3>FinPilot: Personal Finance Management</h3>
            <p>Your finances, better organised. One step at a time.</p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
