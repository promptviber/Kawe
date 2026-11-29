/* Kawe — Supabase auth + cloud progress (no dependencies, REST only) */
(function (global) {
  'use strict';

  const KEY = 'kawe:auth:v1';
  const cfg = () => global.KAWE_CONFIG || {};
  const base = () => String(cfg().supabaseUrl || '').replace(/\/+$/, '');
  const configured = () => /^https:\/\//.test(base()) &&
    Boolean(cfg().supabaseAnonKey) &&
    !String(cfg().supabaseAnonKey).startsWith('PASTE_');

  function session() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || 'null');
      return value && value.access_token ? value : null;
    } catch { return null; }
  }
  function saveSession(data) {
    const next = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
      user: data.user || null
    };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  }
  function clearSession() { localStorage.removeItem(KEY); }

  async function request(path, options = {}) {
    const { method = 'GET', body, auth = true, headers: extra = {} } = options;
    const headers = { apikey: cfg().supabaseAnonKey || '', 'Content-Type': 'application/json', ...extra };
    if (auth) {
      const current = session();
      if (current && current.access_token) headers.Authorization = `Bearer ${current.access_token}`;
    }
    let response;
    try {
      response = await fetch(base() + path, {
        method, headers, body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      if (global.Kawe && global.Kawe.networkNotice) global.Kawe.networkNotice();
      throw new Error('Your network is unstable. Check your connection and try again.');
    }
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; }
    catch { data = { message: text }; }
    if (!response.ok) {
      if (response.status >= 500 && global.Kawe && global.Kawe.networkNotice) global.Kawe.networkNotice();
      throw new Error(data.msg || data.message || data.error_description || data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  async function ensureSession() {
    let current = session();
    if (!current) return null;
    if (current.expires_at && current.expires_at < Date.now() + 60000 && current.refresh_token) {
      try {
        const data = await request('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: current.refresh_token }, auth: false
        });
        current = saveSession(data);
      } catch { clearSession(); return null; }
    }
    return current;
  }

  async function currentUser() {
    const current = await ensureSession();
    if (!current) return null;
    if (current.user && current.user.id) return current.user;
    const data = await request('/auth/v1/user');
    current.user = data;
    localStorage.setItem(KEY, JSON.stringify(current));
    return data;
  }

  async function signUp(email, password) {
    if (!configured()) throw new Error('Account service is not configured yet.');
    const data = await request('/auth/v1/signup', { method: 'POST', body: { email, password }, auth: false });
    if (data.access_token) saveSession(data);
    return { needsConfirmation: !data.access_token, data };
  }

  async function signIn(email, password) {
    if (!configured()) throw new Error('Account service is not configured yet.');
    const data = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false });
    saveSession(data);
    return data;
  }

  /* Continue with Google: Supabase handles the Google step and sends the person back to
     login.html with the session in the URL fragment, which consumeOAuthRedirect() stores. */
  function signInWithGoogle(next) {
    if (!configured()) throw new Error('Account service is not configured yet.');
    const page = /^[a-z0-9-]+\.html$/i.test(next || '') ? `?next=${next}` : '';
    const back = `${location.origin}/login.html${page}`;
    location.href = `${base()}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
  }

  async function consumeOAuthRedirect() {
    const raw = String(location.hash || '').replace(/^#/, '');
    if (!raw || !/(access_token|error)=/.test(raw)) return { ok: false };
    const params = new URLSearchParams(raw);
    history.replaceState(null, '', location.pathname + location.search);
    if (params.get('error')) {
      return { ok: false, error: params.get('error_description') || 'Google sign-in was cancelled or failed.' };
    }
    const token = params.get('access_token');
    if (!token) return { ok: false };
    saveSession({ access_token: token, refresh_token: params.get('refresh_token'), expires_in: params.get('expires_in') });
    try { await currentUser(); } catch { /* user is fetched again later if needed */ }
    return { ok: true };
  }

  async function signOut() {
    try { if (session()) await request('/auth/v1/logout', { method: 'POST' }); }
    catch { /* local sign-out still succeeds */ }
    clearSession();
  }

  async function syncPull() {
    const current = await ensureSession();
    if (!current || !current.user || !current.user.id) return null;
    const rows = await request(`/rest/v1/kawe_progress?user_id=eq.${encodeURIComponent(current.user.id)}&select=data,updated_at`);
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }

  let syncTimer = null;
  function scheduleSync(data) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncPush(data).catch(() => {}), 900);
  }
  async function syncPush(data) {
    const current = await ensureSession();
    if (!current || !current.user || !current.user.id) return;
    await request('/rest/v1/kawe_progress', {
      method: 'POST',
      body: { user_id: current.user.id, data, updated_at: new Date().toISOString() },
      headers: { Prefer: 'resolution=merge-duplicates' }
    });
  }

  global.KaweAuth = {
    configured, session, ensureSession, currentUser,
    signUp, signIn, signInWithGoogle, consumeOAuthRedirect, signOut, syncPull, syncPush, scheduleSync
  };
})(window);
