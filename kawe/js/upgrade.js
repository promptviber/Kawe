/* Kawe — upgrade page: shows plan status and starts a Paystack checkout */
(function () {
  'use strict';
  const $ = (sel) => document.querySelector(sel);
  const naira = (n) => '₦' + Number(n).toLocaleString('en-NG');
  const msg = $('#msg');
  function show(text, type = 'error') {
    msg.textContent = text;
    msg.className = `auth-message ${text ? 'show' : ''} ${type}`;
  }

  async function planStatus() {
    const session = await window.KaweAuth.ensureSession();
    if (!session) return null;
    try {
      const cfg = window.KAWE_CONFIG || {};
      const res = await fetch(`${cfg.supabaseUrl}/rest/v1/kawe_profiles?select=plan,plan_expires_at`, {
        headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${session.access_token}` }
      });
      const rows = res.ok ? await res.json() : [];
      return rows[0] || { plan: 'free' };
    } catch { return null; }
  }

  function isPlus(p) {
    return p && p.plan === 'plus' && (!p.plan_expires_at || new Date(p.plan_expires_at) > new Date());
  }

  function renderStatus(p) {
    const box = $('#planStatus');
    if (isPlus(p)) {
      const until = p.plan_expires_at ? new Date(p.plan_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      box.textContent = `You have Kawe Plus${until ? ' until ' + until : ''}. Paying again adds time on top.`;
      box.style.display = 'block';
    }
  }

  async function start(plan, button) {
    show('');
    const session = await window.KaweAuth.ensureSession();
    if (!session) { location.href = 'login.html?next=upgrade.html'; return; }
    const label = button.textContent;
    button.disabled = true; button.textContent = 'Opening Paystack…';
    try {
      const res = await fetch('/api/pay-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ plan })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not start the payment.');
      location.href = data.url;
    } catch (error) {
      show(error.message || 'Could not start the payment.');
      button.disabled = false; button.textContent = label;
    }
  }

  async function init() {
    let health = {};
    try { health = await (await fetch('/api/health')).json(); } catch { /* defaults below */ }
    if (health.plans) {
      if (health.plans.plus_month) $('#priceMonth').textContent = naira(health.plans.plus_month);
      if (health.plans.plus_exam) $('#priceExam').textContent = naira(health.plans.plus_exam);
    }

    const user = window.KaweAuth && window.KaweAuth.configured() ? await window.KaweAuth.currentUser().catch(() => null) : null;
    if (!user) { $('#signedOut').style.display = 'block'; return; }

    if (health.payments === false) show('Payments are not switched on yet. Please check back soon.', 'error');
    $('#plans').style.display = 'grid';
    document.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => start(b.dataset.plan, b)));

    let profile = await planStatus();
    renderStatus(profile);

    if (new URLSearchParams(location.search).get('paid') === '1' && !isPlus(profile)) {
      show('Payment received. Activating Plus — this usually takes a few seconds…', 'ok');
      for (let i = 0; i < 10 && !isPlus(profile); i += 1) {
        await new Promise((r) => setTimeout(r, 3000));
        profile = await planStatus();
      }
      if (isPlus(profile)) { show('Plus is active. Happy studying!', 'ok'); renderStatus(profile); }
      else show('Your payment was received but Plus has not shown up yet. Refresh in a minute; if it still does not appear, contact support with your payment email.', 'error');
    } else if (isPlus(profile) && new URLSearchParams(location.search).get('paid') === '1') {
      show('Plus is active. Happy studying!', 'ok');
    }
  }

  init();
})();
