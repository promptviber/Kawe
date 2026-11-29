/* Kawe — shared browser utilities */
(function (global) {
  'use strict';

  const KEY_THEME = 'kawe:theme';

  function h(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  const qs = (selector, root = document) => root.querySelector(selector);
  const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const icon = (name, extra = '') => `<i class="fa-solid fa-${name} ${extra}" aria-hidden="true"></i>`;

  function toast(message, type = 'info', ms = 4200) {
    const stack = qs('#toastStack');
    if (!stack) return;
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.innerHTML = message;
    stack.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(8px)';
      node.style.transition = 'opacity .25s, transform .25s';
      setTimeout(() => node.remove(), 260);
    }, ms);
  }

  const NETWORK_MESSAGE = 'Your network is unstable. Check your connection and try again.';
  function networkNotice() {
    toast(`${icon('arrows-rotate', 'net-spin')} ${NETWORK_MESSAGE}`, 'network', 6500);
  }

  function getTheme() {
    try { return localStorage.getItem(KEY_THEME) || 'light'; } catch { return 'light'; }
  }
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(KEY_THEME, theme); } catch { /* private mode */ }
    qsa('[data-action="theme"]').forEach((btn) => {
      btn.innerHTML = theme === 'dark' ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>' : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
    });
  }
  function initTheme() {
    setTheme(getTheme());
    document.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action="theme"]');
      if (!btn) return;
      setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  }

  let healthCache = null;
  async function health(force = false) {
    if (healthCache && !force) return healthCache;
    try {
      const res = await fetch('/api/health');
      healthCache = await res.json();
    } catch {
      networkNotice();
      healthCache = { ok: false, engine: 'demo', aiReady: false, model: null };
    }
    return healthCache;
  }

  async function api(task, payload = {}) {
    let response;
    const headers = { 'Content-Type': 'application/json' };
    try {
      const current = window.KaweAuth ? await window.KaweAuth.ensureSession() : null;
      if (current && current.access_token) headers.Authorization = `Bearer ${current.access_token}`;
    } catch { /* guests and signed-out users simply send no token */ }
    try {
      response = await fetch('/api/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ task, payload })
      });
    } catch {
      networkNotice();
      throw new Error(NETWORK_MESSAGE);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status >= 500) networkNotice();
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    if (data.notice) toast(data.notice, 'warn', 6500);
    return data;
  }

  function openModal({ title, body, wide = false, onMount }) {
    const root = qs('#modalRoot') || document.body;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${h(title)}">
      <div class="modal-head"><h3>${h(title)}</h3><button class="icon-btn" data-close-modal aria-label="Close"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>
      <div class="modal-body">${body || ''}</div>
    </div>`;
    root.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop || event.target.closest('[data-close-modal]')) close();
    });
    document.addEventListener('keydown', function onKey(event) {
      if (event.key !== 'Escape') return;
      close();
      document.removeEventListener('keydown', onKey);
    });
    if (onMount) onMount(backdrop, close);
    return close;
  }

  function confirmDialog(title, message, onConfirm, confirmLabel = 'Confirm') {
    openModal({
      title,
      body: `<p class="small muted" style="margin-bottom:20px">${h(message)}</p>
        <div class="row gap-8" style="justify-content:flex-end">
          <button class="btn btn-ghost btn-sm" data-close-modal>Cancel</button>
          <button class="btn btn-danger btn-sm" id="confirmYes">${h(confirmLabel)}</button>
        </div>`,
      onMount(root, close) {
        qs('#confirmYes', root).addEventListener('click', () => { close(); onConfirm(); });
      }
    });
  }

  function timeAgo(date) {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function todayKey(date = new Date()) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function download(filename, text, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard.', 'info', 2200);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      toast('Copied to clipboard.', 'info', 2200);
    }
  }

  let speaking = false;
  function speak(text, onEnd) {
    if (!('speechSynthesis' in window)) {
      toast('Audio playback is not supported in this browser.', 'warn');
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(String(text || ''));
    utterance.rate = 0.98;
    utterance.pitch = 1;
    utterance.onend = () => { speaking = false; if (onEnd) onEnd(); };
    speaking = true;
    speechSynthesis.speak(utterance);
    return utterance;
  }
  function stopSpeaking() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    speaking = false;
  }
  function isSpeaking() { return speaking; }

  function initReveals() {
    const nodes = qsa('.reveal');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('in'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
    nodes.forEach((n) => observer.observe(n));
  }

  function initShared() {
    initTheme();
    initReveals();
    const year = qs('#year');
    if (year) year.textContent = String(new Date().getFullYear());
    document.addEventListener('click', (event) => {
      const menu = event.target.closest('[data-action="menu"]');
      const close = event.target.closest('[data-action="close-menu"]');
      if (!menu && !close) return;
      const drawer = qs('#mobileDrawer');
      const scrim = qs('.drawer-scrim');
      if (!drawer || !scrim) return;
      const open = Boolean(menu);
      drawer.classList.toggle('open', open);
      scrim.classList.toggle('open', open);
    });
  }

  global.Kawe = {
    h, qs, qsa, uid, clamp, icon, toast, networkNotice, getTheme, setTheme, health, api,
    openModal, confirmDialog, timeAgo, todayKey, download, copy,
    speak, stopSpeaking, isSpeaking, initShared, initReveals
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initShared);
  else initShared();
})(window);
