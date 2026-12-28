import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import translations from '../i18n/translations';
import { accessText } from '../utils/accessTypes';

const button = { padding: '10px 14px', background: 'linear-gradient(135deg,#c9a96e,#b08d4a)', color: '#101016', border: 0, borderRadius: 9, fontWeight: 600, cursor: 'pointer' };
const field = { width: '100%', padding: 12, background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', borderRadius: 9, boxSizing: 'border-box' };

export function MemberCard({ id }) {
  const { gymCode } = useParams();
  const { t } = useLanguage();
  const [emailMode, setEmailMode] = useState(false);
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(form, replace = false) {
    if (busy || (replace && !window.confirm(t('card.confirm')))) return;
    setBusy(true);
    setError('');
    try {
      const path = '/members/' + id + '/card';
      const { data } = id
        ? await (replace ? api.post(path + '/replace') : api.get(path))
        : await axios.post(api.defaults.baseURL + '/members/card/sign-in', { gymCode, ...form });
      const QRCode = await import('qrcode');
      const image = await QRCode.toDataURL(data.qr, { width: 512, margin: 4 });
      setCard({ ...data, image });
    } catch (err) {
      setError(t(err.response?.status === 429 ? 'card.wait' : err.response?.status === 401 ? 'card.denied' : 'card.failed'));
      if (!form?.newPassword) setCard(null);
    } finally { setBusy(false); }
  }

  const words = translations[card?.language || 'en'];
  const face = card && (
    <div lang={card.language} style={{ background: 'white', color: '#16161f', padding: '3mm', width: '85mm', maxWidth: '100%', minHeight: '54mm', boxSizing: 'border-box', display: 'flex', alignItems: 'center', border: '1px solid #ddd', borderRadius: 12, margin: 'auto' }}>
      <div style={{ flex: 1, overflowWrap: 'anywhere', fontSize: 12 }}>
        {card.photo && <img src={card.photo} alt="" style={{ display: "block", width: 58, height: 58, objectFit: "cover", borderRadius: 8, margin: "auto" }} />}
        <strong>{card.gym}</strong>
        <div style={{ fontFamily: 'Manrope', fontWeight: 800, margin: '10px 0', fontSize: 15 }}>{card.name}</div>
        <code>{card.memberCode}</code>
        <div>{card.package?.name}</div>
        <div>{accessText(card.package?.access, () => words.packages.fullAccess)}</div>
        {card.endDate && <div>{new Date(card.endDate).toLocaleDateString(card.language, { timeZone: 'UTC' })}</div>}
      </div>
      <img width="160" style={{ width: '50%' }} src={card.image} alt="QR" />
    </div>
  );
  return <div style={{ display: 'grid', gap: 12, textAlign: 'center' }}>
    {!card && (id
      ? <button type="button" style={button} disabled={busy} onClick={() => load()}>{t('card.title')}</button>
      : <form style={{ display: 'grid', gap: 16 }} onSubmit={e => { e.preventDefault(); load(Object.fromEntries(new FormData(e.currentTarget))); }}>
          <h2>{t('card.login')}</h2>
          <button type="button" style={button} onClick={() => setEmailMode(!emailMode)}>{emailMode ? t("card.id") : "Email"}</button>
          {emailMode ? <><label>Email<input required type="email" name="email" autoComplete="username" style={field} /></label><label>{t("portal.password")}<input name="password" type="password" required autoComplete="current-password" style={field} /></label></> : <><label>{t('card.id')}<input name="memberCode" required autoComplete="username" placeholder="GEM-0001" style={field} /></label>
          <label>{t('card.pin')}<input name="pin" required type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} style={field} /></label></>}
          <button style={button} disabled={busy}>{t('auth.loginSignInBtn')}</button>
          <Link style={{ color: 'var(--accent-gold)' }} to={'/' + gymCode + '/login'}>{t('common.back')}</Link>
        </form>)}
    {error && <div role="alert">{error}</div>}
    {card && <>
      {face}
      {createPortal(<div id="gem-card-print">{face}</div>, document.body)}
      <style>{`#gem-card-print {display:none} @media print {body > :not(#gem-card-print){display:none!important} #gem-card-print{display:block} body{background:white!important}}`}</style>
      <button style={button} onClick={() => window.print()}>{id ? t('card.print') : words.card.print}</button>
      {id && <button style={button} disabled={busy} onClick={() => load(null, true)}>{t('card.replace')}</button>}
      <button style={button} onClick={() => setCard(null)}>{id ? t('card.close') : words.card.logout}</button>
      {!id && <section style={{ display: 'grid', gap: 12, overflowWrap: 'anywhere', textAlign: 'left' }}>
        {card.canRegister && <details><summary>{words.portal.register}</summary>
          <form style={{ display: 'grid', gap: 10 }} onSubmit={e => {
            e.preventDefault();
            load({ memberCode: card.memberCode, ...Object.fromEntries(new FormData(e.currentTarget)) });
          }}>
            <label>Email<input type="email" name="email" required style={field} /></label>
            <label>{words.card.pin}<input type="password" inputMode="numeric" required name="pin" maxLength={6} style={field} /></label>
            <label>{words.portal.password} (8+)<input type="password" name="newPassword" autoComplete="new-password" minLength={8} required style={field} /></label>
            <button style={button} disabled={busy}>{words.portal.register}</button>
          </form>
        </details>}
        {['schedule', 'payments', 'progress'].map(group => <details key={group}>
          <summary>{words.portal[group]} ({card[group].length})</summary>
          {card[group].map((row, i) => <p key={i}>
            {new Date(row.date || row.createdAt).toLocaleDateString(card.language, { timeZone: 'UTC' })} {' '}
            {group === 'schedule' ? [row.time, row.title, row.location].filter(Boolean).join(' / ')
              : group === 'payments' ? [row.amount, card.currency, row.type, row.method].join(' ')
              : [[row.weight,'kg'],[row.waist,'cm'],[row.bodyFat,'%'],[row.durationMin,'min']].filter(([v]) => v != null).map(a => a.join(' ')).join(' / ')}
          </p>)}
        </details>)}
      </section>}
    </>}
  </div>;
}

export default function MemberSignIn() {
  return <main style={{ margin: '10vh auto', maxWidth: 400, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 14, padding: 24 }}>
    <MemberCard />
  </main>;
}
