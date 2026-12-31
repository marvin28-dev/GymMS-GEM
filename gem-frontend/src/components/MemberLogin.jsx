import { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { postCard } from '../services/memberCard.service';

export default function MemberLogin({ gym, load, busy, error, setError, field, button }) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('id');
  const initialStep = gym.legacy ? 'password' : 'email';
  const [step, setStep] = useState(initialStep);
  const [email, setEmail] = useState('');
  const [checking, setChecking] = useState(false);
  const disabled = busy || checking;
  const byEmail = mode === 'email';
  const lookup = byEmail && step === 'email';
  const label = { display: 'grid', gap: 6, textAlign: 'left', fontSize: 13, fontWeight: 600 };
  async function submit(e) {
    e.preventDefault();
    if (disabled) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!lookup) return load(data);
    setChecking(true);
    setError('');
    try {
      const response = await postCard('lookup', { gymCode: gym.key, email });
      setStep(response.data.hasPassword ? 'password' : 'setup');
    } catch (err) {
      setError(t(err.response?.status === 429 ? 'card.wait' : 'card.failed'));
    } finally { setChecking(false); }
  }
  return <>
    <header style={{ overflowWrap: 'anywhere', marginBottom: 6 }}>
      <strong style={{ fontSize: 15, color: 'var(--accent-gold)' }}>{gym.name}</strong>
      <div style={{ fontSize: 13, marginTop: 4, color: 'var(--text-secondary)' }}>{gym.location}</div>
      <h2 style={{ fontFamily: 'Manrope, sans-serif', fontSize: 23, margin: '22px 0 0' }}>{t('card.login')}</h2>
    </header>
    <div role="group" aria-label={t('card.login')} style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)' }}>
      {['id','email'].map(key => <button key={key} type="button" aria-pressed={mode === key} disabled={disabled}
        style={{ flex: 1, padding: '12px 4px', fontWeight: 600, background: 'none', cursor: 'pointer', border: 0,
          color: key === mode ? 'var(--accent-gold)' : 'var(--text-secondary)', borderBottom: '2px solid ' + (key === mode ? 'var(--accent-gold)' : 'transparent') }}
        onClick={() => { setMode(key); setStep(initialStep); setError(''); }}>
        {key === 'id' ? t('card.id') : 'Email'}
      </button>)}
    </div>
    <form key={mode} style={{ display: 'grid', gap: 18, marginTop: 8 }} onSubmit={submit}>
      {byEmail ? <label style={label}>Email
        <input required type="email" name="email" autoComplete="username" style={field} value={email}
          readOnly={disabled} onChange={e => { setEmail(e.target.value); setStep(initialStep); setError(''); }} />
      </label> : <label style={label}>{t('card.id')}
        <input name="memberCode" readOnly={disabled} required autoComplete="username" placeholder="GEM-0001" style={field} />
      </label>}
      {byEmail && step === 'setup' && <small>{t('memberAccess.setup')}</small>}
      {(!byEmail || step === 'setup') && <label style={label}>{t('card.pin')}
        <input name="pin" readOnly={disabled} required type="password" inputMode="numeric" pattern="[0-9]{4,6}" autoComplete="off" maxLength={6} style={field} />
      </label>}
      {byEmail && !lookup && <label style={label}>{step === 'password' ? t('portal.password') : t('memberAccess.newPassword')}
        <input key={step} readOnly={disabled} name={step === 'password' ? 'password' : 'newPassword'} type="password" required minLength={8}
          autoComplete={step === 'password' ? 'current-password' : 'new-password'} style={field} />
      </label>}
      {error && <div role="alert">{error}</div>}
      <button style={{ ...button, cursor: disabled ? 'wait' : 'pointer' }} disabled={disabled} aria-busy={disabled}>
        {disabled ? <span role="status">{t(checking ? 'memberAccess.checkingEmail' : 'memberAccess.checking')}</span>
          : lookup ? t('memberAccess.next') : byEmail && step === 'setup' ? t('memberAccess.create') : t('auth.loginSignInBtn')}
      </button>
    </form>
  </>;
}
