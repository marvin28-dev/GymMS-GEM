import { useEffect, useState } from 'react';
import api from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

const button = { padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', color: 'var(--accent-gold)', background: 'var(--bg-card)', cursor: 'pointer' };

async function accounts() {
  const [bin, members] = await Promise.all([api.get('/members/recycle/list'), api.get('/members')]);
  return { ...bin.data, current: members.data };
}

export default function RecycleBin() {
  const { t } = useLanguage();
  const [rows, setRows] = useState({ members: [], staff: [], current: [] });
  const [tab, setTab] = useState('members');
  const [busy, setBusy] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    accounts().then(data => { if (active) setRows(data); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  async function change(person, action) {
    if (busy || !window.confirm(t('bin.' + action) + ' — ' + person.firstName + ' ' + person.lastName + '?')) return;
    setBusy(true);
    setError(false);
    try {
      await api.post('/members/recycle/' + person.id, { kind: person.role ? 'staff' : 'member', action });
      setRows(await accounts());
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  const query = search.trim().toLowerCase();
  const matches = m => [m.firstName, m.lastName, m.memberCode, m.role?.replaceAll('_', ' ')]
    .join(' ').toLowerCase().includes(query);
  const visible = rows[tab].filter(matches);
  const render = person => <div key={person.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBlock: 12 }}>
    <span style={{ flex: 1, overflowWrap: 'anywhere' }}>{person.firstName} {person.lastName} · {person.memberCode || person.role?.replaceAll('_', ' ')}</span>
    {(person.recycledAt ? ['restore'] : person.disabledAt ? (person.status === 'cancelled' ? ['enable','recycle'] : ['enable']) : ['disable']).map(action =>
      <button key={action} style={button} disabled={busy} onClick={() => change(person, action)}>{t('bin.' + action)}</button>)}
  </div>;
  return <section style={{ background: 'var(--bg-card)', padding: 20, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
    <h3>{t('bin.title')}</h3>
    <p style={{ fontSize: 13, marginBlock: 12, color: 'var(--text-secondary)' }}>{t('bin.hint')}</p>
    <div style={{ display: 'flex', gap: 8 }}>
      {['members','staff'].map(key => <button key={key} aria-pressed={key === tab}
        style={{ ...button, background: tab === key ? 'var(--accent-gold-dim)' : 'transparent' }}
        onClick={() => { setTab(key); setSearch(''); }}>{t('nav.' + key)} ({rows[key].length})</button>)}
    </div>
    <input type="search" style={{ ...button, marginBlock: 14, color: 'var(--text-primary)', width: '100%', cursor: 'text', boxSizing: 'border-box' }}
      aria-label={t('binTools.search')} placeholder={t('binTools.search')} value={search} onChange={e => setSearch(e.target.value)} />
    {error ? <span role="alert">{t('card.failed')}</span> : busy ? t('common.loading') :
      visible.length ? visible.map(render) : <p>{t('binTools.empty')}</p>}
    {tab === 'members' && <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
      <h4>{t('binTools.manage')}</h4>
      <small>{t('bin.search')}</small>
      {rows.current.filter(m => query ? matches(m) : m.disabledAt || m.status === 'cancelled').map(render)}
    </div>}
  </section>;
}
