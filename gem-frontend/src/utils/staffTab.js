// Some browsers copy sessionStorage when duplicating a tab. Only one live
// document may use each tab ID, even when both documents start signed out.
const tabKey = 'gem_tab_id';

function dropCopiedSession() {
  for (const key of ['gem_auth', 'gem_last_activity', 'fd_session', 'gem_demo_mode', 'gem_setup_pending']) {
    sessionStorage.removeItem(key);
  }
}

function claim(id) {
  return new Promise((resolve, reject) => {
    navigator.locks.request('gem-tab-' + id, { ifAvailable: true }, lock => {
      resolve(Boolean(lock));
      if (!lock) return;
      return new Promise(release => window.addEventListener('pagehide', release, { once: true }));
    }).catch(reject);
  });
}

export async function prepareStaffTab() {
  try { localStorage.removeItem('gem_auth'); } catch { /* legacy storage blocked */ }
  try {
    const previous = sessionStorage.getItem(tabKey);
    if (!navigator.locks || !crypto.randomUUID) {
      if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') dropCopiedSession();
      return;
    }
    if (!previous || !await claim(previous)) {
      if (previous) dropCopiedSession();
      const id = crypto.randomUUID();
      sessionStorage.setItem(tabKey, id);
      await claim(id);
    }
    // A back-forward cache restore resumes a document whose lock was released.
    window.addEventListener('pageshow', event => {
      if (event.persisted) window.location.reload();
    });
  } catch {
    try { dropCopiedSession(); } catch { /* storage unavailable */ }
  }
}
