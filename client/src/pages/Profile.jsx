import { useEffect, useRef, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { getProfile, updateProfile, uploadAvatar, removeAvatar } from '../services/profileService';
import { sendVerificationEmail } from '../services/securityService';
import './Account.css';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const fileRef = useRef(null);

  const notify = (type, text) => { setNotice({ type, text }); setTimeout(() => setNotice(null), 5000); };
  const apply = (p) => { setProfile(p); setForm({ name: p.name || '', phone: p.phone || '', email: p.email || '' }); };


const load = async () => {
  setLoading(true);
  setError('');

  try {
    const response = await getProfile();

    if (!response?.user) {
      throw new Error('Profile data was not returned by the server.');
    }

    apply(response.user);
  } catch (e) {
    setError(e.message || 'Failed to load profile.');
  } finally {
    setLoading(false);
  }
};

  useEffect(() => { load(); }, []);

  
const save = async (e) => {
  e.preventDefault();

  const name = (form.name ?? '').trim();
  const phone = (form.phone ?? '').trim();
  const email = (form.email ?? '').trim();

  if (name.length < 2) {
    notify('error', 'Name must be at least 2 characters.');
    return;
  }

  if (!profile) {
    notify('error', 'Profile data is not loaded. Please refresh and try again.');
    return;
  }

  setSaving(true);

  try {
    // Your current backend supports name and phone only.
    const body = { name, phone };

    const currentEmail = (
      profile.pending_email ??
      profile.email ??
      ''
    ).trim().toLowerCase();

    const newEmail = email.toLowerCase();

    if (newEmail && newEmail !== currentEmail) {
      notify(
        'error',
        'Email changes are not supported by the current profile API. Your name and phone can still be saved.'
      );
      return;
    }

    const response = await updateProfile(body);

    // Your controller returns { success, message, user }.
    const updatedUser = response?.user ?? response;

    if (!updatedUser || typeof updatedUser !== 'object') {
      throw new Error('The server returned an invalid profile response.');
    }

    apply(updatedUser);

    notify(
      'success',
      response?.message || 'Profile updated successfully.'
    );
  } catch (err) {
    notify(
      'error',
      err?.message || 'Failed to update profile.'
    );
  } finally {
    setSaving(false);
  }
};


  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 512 * 1024) return notify('error', 'Image is too large (max 512 KB).');
    try { const r = await uploadAvatar(f); setProfile((p) => ({ ...p, profile_image: r.profile_image })); notify('success', r.message); }
    catch (err) { notify('error', err.message); }
  };
  const onRemove = async () => {
    try { const r = await removeAvatar(); setProfile((p) => ({ ...p, profile_image: '' })); notify('success', r.message); }
    catch (err) { notify('error', err.message); }
  };
  const resend = async () => {
    try { notify('success', (await sendVerificationEmail()).message); } catch (err) { notify('error', err.message); }
  };

  if (loading) return <div className="ac-page"><div className="ac-card"><p className="ac-muted">Loading profile…</p></div></div>;
  if (error) return <div className="ac-page"><div className="ac-card"><p className="ac-error">{error}</p><div className="ac-actions"><button className="ac-btn ghost" onClick={load}>Retry</button></div></div></div>;

  const unverified = !profile.email_verified || profile.pending_email;

  return (
    <div className="ac-page">
      {notice && <div className={`ac-notice floating ${notice.type === 'error' ? 'error' : ''}`}>{notice.text}</div>}
      <div><h2 className="ac-title">Profile</h2><p className="ac-muted">Your personal details</p></div>

      {unverified && (
        <div className="ac-warn">
          <span>{profile.pending_email ? `Confirm ${profile.pending_email} using the link we emailed you to finish changing your email.` : 'Your email is not verified yet.'}</span>
          <button className="ac-btn ghost" onClick={resend}><MailCheck size={16} /> Resend verification</button>
        </div>
      )}

      <div className="ac-card">
        <div className="ac-profile-head">
          {profile.profile_image
            ? <img className="ac-avatar" src={profile.profile_image} alt="Profile" />
            : <div className="ac-avatar fallback">{(profile.name || '?').trim().charAt(0).toUpperCase()}</div>}
          <div className="ac-profile-meta">
            <span className={`ac-pill ${profile.email_verified ? 'ok' : 'pending'}`}>{profile.email_verified ? 'Email verified' : 'Email not verified'}</span>
            <div className="ac-profile-buttons">
              <button className="ac-btn ghost" onClick={() => fileRef.current?.click()}>Change photo</button>
              {profile.profile_image && <button className="ac-btn ghost danger-text" onClick={onRemove}>Remove</button>}
            </div>
            <span className="ac-hint">JPG, PNG or WebP · max 512 KB</span>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onFile} />
          </div>
        </div>

        <form className="ac-form" onSubmit={save}>
          <div className="ac-two">
            <div className="ac-field"><label className="ac-label">Full name</label>
              <input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="ac-field"><label className="ac-label">Phone (optional)</label>
              <input value={form.phone} placeholder="+91 98765 43210" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div className="ac-field"><label className="ac-label">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <span className="ac-hint">Changing your email sends a verification link to the new address; it only takes effect once confirmed.</span></div>
          <div className="ac-actions">
            <button type="button" className="ac-btn ghost" onClick={() => apply(profile)}>Reset</button>
            <button type="submit" className="ac-btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
