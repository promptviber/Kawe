/* Kawe — shared behaviour for login.html and signup.html */
(function () {
  'use strict';
  const { h, qs, toast } = window.Kawe;
  const mode = document.body.dataset.authMode === 'signup' ? 'signup' : 'login';
  const form = qs('#authForm');
  const message = qs('#authMessage');
  const submit = qs('#authSubmit');
  const nextParam = new URLSearchParams(location.search).get('next') || '';
  const nextPage = /^[a-z0-9-]+\.html$/i.test(nextParam) ? nextParam : 'app.html';

  function show(text, type = 'error') {
    if (!message) return;
    message.textContent = text;
    message.className = `auth-message show ${type}`;
  }

  async function showAccount(user) {
    const wrap = qs('#authFormWrap');
    const status = qs('#accountStatus');
    if (!wrap || !status) return;
    wrap.classList.add('hidden');
    status.innerHTML = `<div class="signed-in"><b>Signed in as ${h(user.email || 'your account')}</b><small>Your kits and progress sync automatically.</small></div>
      <div class="row gap-8" style="flex-wrap:wrap"><a href="app.html" class="btn btn-primary">Open study space <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a><button type="button" class="btn btn-ghost" id="signOutBtn">Sign out</button></div>`;
    const out = qs('#signOutBtn');
    if (out) out.addEventListener('click', async () => {
      await window.KaweAuth.signOut();
      toast('Signed out.', 'info', 2200);
      location.reload();
    });
  }

  async function init() {
    if (!window.KaweAuth || !window.KaweAuth.configured()) {
      show('Account service is not configured yet. Fill in js/config.js to enable sign-in.', 'error');
      if (submit) submit.disabled = true;
      return;
    }
    const returned = await window.KaweAuth.consumeOAuthRedirect();
    if (returned.error) show(returned.error);
    if (returned.ok) {
      toast('Signed in with Google.', 'info', 2200);
      location.href = nextPage;
      return;
    }
    const user = await window.KaweAuth.currentUser().catch(() => null);
    if (user) await showAccount(user);
  }

  const googleBtn = qs('#googleBtn');
  if (googleBtn) googleBtn.addEventListener('click', () => {
    try { window.KaweAuth.signInWithGoogle(nextPage === 'app.html' ? '' : nextPage); }
    catch (error) { show(error.message); }
  });

  if (form) form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = String(qs('#email')?.value || '').trim();
    const password = String(qs('#password')?.value || '');
    if (!email || !password) { show('Enter your email and password.'); return; }
    if (password.length < 6) { show('Password must be at least six characters.'); return; }
    if (submit) { submit.disabled = true; submit.textContent = 'Please wait…'; }
    show('');
    try {
      if (mode === 'signup') {
        const result = await window.KaweAuth.signUp(email, password);
        if (result.needsConfirmation) {
          show('Account created. Check your inbox to confirm your email, then sign in.', 'ok');
          const link = qs('.auth-foot');
          if (link) link.innerHTML = 'Already confirmed? <a href="login.html">Sign in</a>';
        } else {
          toast('Account created.', 'info', 2200);
          location.href = nextPage;
        }
      } else {
        await window.KaweAuth.signIn(email, password);
        toast('Welcome back.', 'info', 2200);
        location.href = nextPage;
      }
    } catch (error) {
      show(error && error.message ? error.message : 'Something went wrong. Please try again.');
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = mode === 'signup' ? 'Create account' : 'Sign in'; }
    }
  });

  init();
})();
