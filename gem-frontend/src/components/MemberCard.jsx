import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import Modal from './ui/Modal';
import MemberLogin from './MemberLogin';
import { postCard } from '../services/memberCard.service';
import { downloadMemberCard } from '../utils/downloadMemberCard';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import translations from '../i18n/translations';
import { accessText } from '../utils/accessTypes';

const button = { padding: '10px 14px', background: 'linear-gradient(135deg,#c9a96e,#b08d4a)', color: '#101016', border: 0, borderRadius: 9, fontWeight: 600, cursor: 'pointer' };
const field = { width: '100%', padding: 12, background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', borderRadius: 9, boxSizing: 'border-box' };

export function MemberCard({ id, gym }) {
  const gymCode = gym?.key;
  const { t } = useLanguage();
  const [changed, setChanged] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(form, replace = false) {
    if (busy || (replace && !window.confirm(t('card.confirm')))) return;
    setBusy(true);
    setChanged('');
    setPasswordError('');
    setError('');
    try {
      const path = '/members/' + id + '/card';
      const { data } = id
        ? await (replace ? api.post(path + '/replace') : api.get(path))
        : await postCard('sign-in', { gymCode, ...form });
      const QRCode = await import('qrcode');
      const image = await QRCode.toDataURL(data.qr, { width: 512, margin: 4 });
      // Only the expanded QR has a portrait covering part of the code.
      const expandedImage = data.photo
        ? await QRCode.toDataURL(data.qr, { margin: 4, scale: 12, errorCorrectionLevel: 'H' })
        : image;
      setCard({ ...data, image, expandedImage });
    } catch (err) {
      setError(t(err.response?.status === 429 ? 'card.wait' : err.response?.status === 401 ? 'card.denied' : 'card.failed'));
      if (!form?.newPassword) setCard(null);
    } finally { setBusy(false); }
  }

  async function changePassword(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setPasswordError('');
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await postCard('change-password', { gymCode, memberCode: card.memberCode, ...values });
      setCard(null);
      setExpanded(false);
      setChanged(words.memberAccess.changed);
      window.scrollTo(0, 0);
    } catch (err) {
      setPasswordError(err.response?.status === 429 ? words.card.wait : words.memberAccess.refused);
    } finally { setBusy(false); }
  }

  const words = translations[card?.language || 'en'];
  const face = permanent => (
    <div lang={card.language} style={{ background: 'white', color: '#16161f', padding: '3mm', width: '85mm', maxWidth: '100%', minHeight: '54mm', boxSizing: 'border-box', display: 'flex', alignItems: 'center', border: '1px solid #ddd', borderRadius: 12, margin: 'auto' }}>
      <div style={{ flex: 1, overflowWrap: 'anywhere', fontSize: 12 }}>
        {card.photo && <img src={card.photo} alt="" style={{ display: "block", width: 58, height: 58, objectFit: "cover", borderRadius: 8, margin: "auto" }} />}
        <strong>{card.gym}</strong>
        <div style={{ fontFamily: 'Manrope', fontWeight: 800, margin: '10px 0', fontSize: 15 }}>{card.name}</div>
        <code>{card.memberCode}</code>
        {!permanent && <>
        <div>{card.package?.name}</div>
        <div>{accessText(card.package?.access, () => words.packages.fullAccess)}</div>
        {card.endDate && <div>{new Date(card.endDate).toLocaleDateString(card.language, { timeZone: 'UTC' })}</div>}
        </>}
      </div>
      <img width="160" style={{ width: '50%' }} src={card.image} alt="QR" />
    </div>
  );
  return <div style={{ display: 'grid', gap: 12, textAlign: 'center' }}>
    {changed && <div role="status" style={{ padding: 14, borderRadius: 10, background: 'var(--accent-gold-dim)', color: 'var(--accent-gold)', fontWeight: 700 }}>{changed}</div>}
    {!card && (id
      ? <button type="button" style={button} disabled={busy} onClick={() => load()}>{t('card.title')}</button>
      : <MemberLogin {...{ gym, load, busy, error, setError, field, button }} />)}
    {(id || card) && error && <div role="alert">{error}</div>}
    {card && <>
      {face(false)}
      <button type="button" style={button} onClick={() => setExpanded(true)}>{id ? t('expandCard') : words.expandCard}</button>
      <Modal open={expanded} onClose={() => setExpanded(false)} title={card.gym} maxWidth={560}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: '65vh', margin: 'auto' }}>
            <img src={card.expandedImage} alt="QR" style={{ display: 'block', width: '100%' }} />
            {card.photo && <img src={card.photo} alt={card.name}
              onError={event => { event.currentTarget.hidden = true; }}
              style={{
                position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
                width: '23%', height: '23%', objectFit: 'cover', borderRadius: '50%',
                border: '3px solid white', background: 'white', boxSizing: 'border-box',
              }} />}
          </div>
          <strong>{card.name}</strong> · <code>{card.memberCode}</code>
        </div>
      </Modal>
      {createPortal(<div id="gem-card-print">{face(true)}</div>, document.body)}
      <style>{`#gem-card-print {display:none} @media print {body > :not(#gem-card-print){display:none!important} #gem-card-print{display:block} body{background:white!important}}`}</style>
      <button style={button} onClick={() => window.print()}>{id ? t('card.print') : words.card.print}</button>
      <button type="button" style={button} onClick={() => downloadMemberCard(card).catch(() => setError(words.card.failed))}>{id ? t('memberAccess.download') : words.memberAccess.download}</button>
      {id && <button style={button} disabled={busy} onClick={() => load(null, true)}>{t('card.replace')}</button>}
      <button style={button} disabled={busy} onClick={() => { setCard(null); setError(''); }}>{id ? t('card.close') : words.card.logout}</button>
      {!id && <section style={{ display: 'grid', gap: 12, overflowWrap: 'anywhere', textAlign: 'left' }}>
        {card.hasPassword && <details><summary>{words.memberAccess.change}</summary>
          <form style={{ display: 'grid', gap: 10 }} onSubmit={changePassword}>
            <label>{words.card.pin}<input name="pin" required type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="off" style={field} /></label>
            <label>{words.memberAccess.newPassword}<input name="newPassword" required type="password" autoComplete="new-password" minLength={8} style={field} /></label>
            {passwordError && <div role="alert" style={{ color: 'var(--accent-red)' }}>{passwordError}</div>}
            <button style={button} disabled={busy}>{words.memberAccess.change}</button>
          </form>
        </details>}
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

function Portal({ gymCode }) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [gym, setGym] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    postCard('lookup', { gymCode }).then(({ data }) => {
      if (!active) return;
      if (data.key !== gymCode) navigate('/' + data.key + '/member', { replace: true });
      else setGym(data);
    }).catch(err => {
      if (!active) return;
      // During a rolling deploy, older servers route this public lookup to staff auth.
      // Only an original gym code can be passed to the older sign-in endpoint.
      if (err.response?.status === 401 && /^[a-z0-9-]{1,40}$/i.test(gymCode)) {
        setGym({ key: gymCode, legacy: true });
        return;
      }
      setError(err.response?.status === 429 ? 'card.wait' : 'memberAccess.unavailable');
    });
    return () => { active = false; };
  }, [gymCode, navigate]);
  if (error) return <div role="alert">{t(error)}</div>;
  return gym ? <MemberCard gym={gym} /> : <div role="status">{t('common.loading')}</div>;
}

export default function MemberSignIn() {
  const { gymCode } = useParams();
  return <main style={{ margin: '8vh auto', width: 'min(440px, 94vw)', boxSizing: 'border-box', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 14, padding: 'clamp(16px, 5vw, 30px)' }}>
    <Portal key={gymCode} gymCode={gymCode} />
  </main>;
}
