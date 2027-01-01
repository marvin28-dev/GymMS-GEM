const pending = new Set();
export const isWaiting = () => pending.size > 0;
function track(config, start) {
  if (!config || typeof window === 'undefined') return;
  const before = pending.size;
  if (start) pending.add(config);
  else pending.delete(config);
  if (!!before !== !!pending.size) window.dispatchEvent(new Event('gem:waiting'));
}

// Background refreshes should not flash an indicator over the active screen.
const background = /^\/(auth\/me|notifications|communications|timecards\/shift)(\/|$)/;

export function watchRequests(client) {
  client.interceptors.request.use(config => {
    if (config.method !== 'get' || !background.test(config.url)) track(config, true);
    return config;
  });
  client.interceptors.response.use(response => {
    track(response.config, false);
    return response;
  }, error => {
    track(error.config, false);
    return Promise.reject(error);
  });
}

export async function withProgress(request) {
  track(request, true);
  try { return await request; } finally { track(request, false); }
}
