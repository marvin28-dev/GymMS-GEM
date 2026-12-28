import { useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

const button = { padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', color: 'var(--accent-gold)', background: 'var(--bg-card)', cursor: 'pointer' };

export default function RecycleBin({ members, refresh }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState(false);
  async function load(person, action) {
    if (busy || (action && !window.confirm(t('bin.' + action) + ' — ' + person.firstName + ' ' + person.lastName + '?'))) return;
    setBusy(true);
    setError(false);
    try {
      if (action) {
        await api.post('/members/recycle/' + person.id, { kind: person.role ? 'staff' : 'member', action });
        refresh();
      }
      const { data } = await api.get('/members/recycle/list');
      setRows([...data.members, ...data.staff]);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  const render = person => <div key={person.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBlock: 12 }}>
    <span style={{ flex: 1 }}>{person.firstName} {person.lastName} · {person.memberCode || person.role}</span>
    {(person.recycledAt ? ['restore'] : person.disabledAt ? (person.status === 'cancelled' ? ['enable','recycle'] : ['enable']) : ['disable']).map(action =>
      <button key={action} style={button} disabled={busy} onClick={() => load(person, action)}>{t('bin.' + action)}</button>)}
  </div>;
  return <>
    <button style={button} disabled={busy} onClick={() => load()}>{t('bin.title')}</button>
    {error && <span role="alert">{t('card.failed')}</span>}
    {rows && createPortal(<div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: '#0009', zIndex: 9000, display: 'grid', placeItems: 'center' }}>
      <div style={{ background: 'var(--bg-card)', padding: 20, borderRadius: 12, width: 'min(92vw, 560px)', boxSizing: 'border-box', maxHeight: '85vh', overflowY: 'auto' }}>
        <button style={{ ...button, float: 'right' }} onClick={() => setRows(null)} disabled={busy}>{t('card.close')}</button>
        <h3>{t('bin.title')} ({rows.length})</h3>
        <p>{t('bin.hint')}</p>
        {error && <span role="alert">{t('card.failed')}</span>}
        {rows.map(render)}
        <hr />
        <input style={{ ...button, width: '100%', boxSizing: 'border-box' }} placeholder={t('bin.search')} value={search} onChange={e => setSearch(e.target.value)} />
        {members.filter(m => search.trim() ? [m.firstName, m.lastName, m.memberCode].join(' ').toLowerCase().includes(search.trim().toLowerCase()) : m.disabledAt || m.status === 'cancelled').map(render)}
      </div>
    </div>, document.body)}
  </>;
}
