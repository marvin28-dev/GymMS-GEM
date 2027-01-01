import axios from 'axios';
import { watchRequests } from './requestProgress';
import { getAuth, clearAuth, updateSessionUser } from '../utils/auth';
import { notifyDataChanged, CLIENT_ID, LIVE_CHANGED } from '../utils/events';
import translations from '../i18n/translations';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
});

watchRequests(api);

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  config.headers['X-Client-Id'] = CLIENT_ID;
  const auth = getAuth();
  if (auth?.token) {
    config.headers.Authorization = `Bearer ${auth.token}`;
  }
  return config;
});

// The account itself was deactivated or removed: sign out and go to this gym's
// login page, with no message. Trying to sign in again is what tells them why.
// This applies to every request, including the credential checks that are
// otherwise allowed to fail without signing out.
const SIGN_OUT_CODES = new Set(['ACCOUNT_DEACTIVATED', 'ACCOUNT_GONE', 'SIGNED_OUT']);

// A screen's requests all fail at once. Only the first may act: by the time
// the second arrives the gym code has been cleared with the rest of the
// session, and it would send the person to the club code page instead.
let signingOut = false;
function signOut() {
  if (signingOut) return;
  signingOut = true;
  const gymCode = getAuth()?.user?.gymCode;
  clearAuth();
  try { sessionStorage.removeItem('fd_session'); } catch { /* signing out still goes ahead */ }
  const target = gymCode ? `/${encodeURIComponent(gymCode)}/login` : '/login';
  if (window.location.pathname !== target) window.location.href = target;
}

// The server refuses too many tries (codes, sign-ins, reset emails) with a code,
// so every screen shows the refusal in the reader's own language
function sayTooManyInLanguage(error) {
  const data = error.response?.data;
  if (error.response?.status !== 429 || data?.code !== 'TOO_MANY_TRIES') return;
  let lang = 'en';
  try { lang = localStorage.getItem('gem-lang') || 'en'; } catch { /* storage blocked: English */ }
  const text = translations[lang]?.common?.tooManyTries || translations.en.common.tooManyTries;
  data.error = text.replace('{minutes}', String(data.retryInMinutes || 1));
}

// On 401, clear auth and redirect to login - but not if already on a login page
api.interceptors.response.use(
  (response) => {
    // Any successful write may have raised a notification or moved a count, so
    // announce it once here rather than from every call site.
    const method = (response.config?.method || '').toLowerCase();
    if (['post', 'patch', 'put', 'delete'].includes(method)) {
      notifyDataChanged();
      // Screens in THIS tab refresh at once too: a pass bought on the profile the
      // front desk has open must show on the desk's own list without a reload.
      // (The server's announcement of this same write is ignored here, see utils/live.js.)
      const resource = String(response.config?.url || '').split('?')[0].split('/').filter(Boolean)[0];
      if (resource && resource !== 'auth') {
        try { window.dispatchEvent(new CustomEvent(LIVE_CHANGED, { detail: { resource, local: true } })); } catch { /* non-browser */ }
      }
    }
    return response;
  },
  (error) => {
    sayTooManyInLanguage(error);
    // GEM paused the gym's account while someone was using it: they stay signed
    // in, and the screen that says why replaces the page
    if (error.response?.status === 403 && error.response?.data?.code === 'GYM_LOCKED') {
      updateSessionUser({ gymLocked: true });
      if (window.location.pathname !== '/account-paused') window.location.href = '/account-paused';
      return Promise.reject(error);
    }
    if (error.response?.status === 401 && SIGN_OUT_CODES.has(error.response?.data?.code)) {
      signOut();
      return Promise.reject(error);
    }
    if (error.response?.status === 401) {
      const path = window.location.pathname;
      const onLoginPage = path === '/login' || path.endsWith('/login');
      // Some endpoints use 401 to reject a credential supplied in the body
      // rather than to signal an expired session. Logging out on those would
      // throw the user to the login screen for a simple typo.
      const url = error.config?.url || '';
      const isCredentialCheck = /\/auth\/(change-password|verify-manager)/.test(url);
      // An expired session goes back to the gym's own sign-in page, like any other sign-out
      if (!onLoginPage && !isCredentialCheck && !signingOut) signOut();
    }
    return Promise.reject(error);
  }
);

export default api;
