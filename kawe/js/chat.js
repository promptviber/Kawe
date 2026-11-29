/* Kawe — dedicated Socratic chat page */
(function () {
  'use strict';
  const { h, qs, qsa, toast, api, health, confirmDialog } = window.Kawe;
  const STORE = 'kawe:state:v1';
  const CHAT = 'kawe:chat:v1';

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || {}; }
    catch { return {}; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  }

  const state = read(STORE);
  const chats = read(CHAT);
  const kits = Array.isArray(state.kits) ? state.kits : [];
  let kitId = state.activeKitId || kits[0]?.id || null;
  const key = () => kitId || 'general';
  const messages = () => chats[key()] || (chats[key()] = []);
  const kit = () => kits.find((k) => k.id === kitId) || null;
  let busy = false;

  const input = qs('#chatInput');
  const form = qs('#chatForm');
  const sendButton = qs('#chatSend');
  const list = qs('#chatMessages');

  function scrollToEnd() { if (list) list.scrollTop = list.scrollHeight; }

  function timeLabel(at) {
    try { return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    catch { return ''; }
  }

  function renderMessages() {
    if (!list) return;
    const items = chats[key()] || [];
    if (!items.length) {
      list.innerHTML = `<div class="empty-chat"><div class="big"><i class="fa-solid fa-comments" aria-hidden="true"></i></div>
        <b>Start with a question.</b><p class="small" style="margin-top:6px">Kawe breaks the idea into simple steps, explains it, then checks that you understood.</p></div>`;
      return;
    }
    list.innerHTML = items.map((m) => {
      if (m.role === 'system') return `<div class="chat-system"><i class="fa-solid fa-bolt" aria-hidden="true"></i> ${h(m.text)}</div>`;
      return `<div class="msg ${m.role === 'user' ? 'user' : 'kawe'} ${m.error ? 'error' : ''}">
        <span class="avatar">${m.role === 'user' ? 'You' : 'K'}</span>
        <div><div class="bubble">${h(m.text)}</div><div class="meta">${m.role === 'user' ? 'You' : 'Kawe'} · ${timeLabel(m.at)}</div></div>
      </div>`;
    }).join('');
    scrollToEnd();
  }

  function showTyping() {
    if (!list) return;
    const node = document.createElement('div');
    node.className = 'msg kawe';
    node.id = 'typingMsg';
    node.innerHTML = `<span class="avatar">K</span><div><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div></div>`;
    list.appendChild(node);
    scrollToEnd();
  }
  function hideTyping() { const node = qs('#typingMsg'); if (node) node.remove(); }

  function growInput() {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 150) + 'px';
  }

  async function send(text) {
    const clean = String(text || '').trim();
    if (!clean || busy) return;
    const thread = messages();
    thread.push({ role: 'user', text: clean, at: Date.now() });
    write(CHAT, chats);
    renderMessages();
    if (input) { input.value = ''; growInput(); }
    busy = true;
    if (sendButton) sendButton.disabled = true;
    showTyping();

    const current = kit();
    const history = thread.slice(-9, -1)
      .filter((m) => m.role === 'user' || m.role === 'kawe')
      .map((m) => ({ role: m.role, text: m.text }));
    try {
      const result = await api('socratic', {
        material: current?.material || '',
        focus: current?.title || 'General study help',
        message: clean,
        history,
        language: state.settings?.language || 'English'
      });
      thread.push({ role: 'kawe', text: result.reply || 'Try saying more about what feels unclear.', at: Date.now() });
      if (result.engine === 'demo') {
        thread.push({ role: 'system', text: 'The online tutor is busy right now — this nudge came from the built-in generator.', at: Date.now() });
      }
    } catch {
      thread.push({ role: 'kawe', text: 'I could not reach my thinking space just now. Check your connection and try again.', at: Date.now(), error: true });
    } finally {
      busy = false;
      if (sendButton) sendButton.disabled = false;
      hideTyping();
      write(CHAT, chats);
      renderMessages();
      if (input) input.focus();
    }
  }

  function populateKits() {
    const select = qs('#kitSelect');
    if (!select) return;
    const options = kits.map((k) => `<option value="${h(k.id)}" ${k.id === kitId ? 'selected' : ''}>${h(k.title)}</option>`);
    select.innerHTML = `<option value="" ${kitId ? '' : 'selected'}>General study help</option>${options.join('')}`;
    select.addEventListener('change', () => {
      kitId = select.value || null;
      updateHeader();
      renderMessages();
    });
  }

  function updateHeader() {
    const current = kit();
    const title = qs('#chatTitle');
    const hint = qs('#kitHint');
    if (title) title.textContent = current?.title || 'General study help';
    if (hint) hint.textContent = current?.material ? 'Grounded in this kit’s material.' : 'No material selected — general Socratic help.';
  }

  if (form) form.addEventListener('submit', (event) => {
    event.preventDefault();
    send(input ? input.value : '');
  });
  if (input) {
    input.addEventListener('input', growInput);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        if (form) form.requestSubmit();
      }
    });
  }
  qsa('.prompt-chip').forEach((chip) => chip.addEventListener('click', () => send(chip.dataset.prompt)));

  const clear = qs('#clearChat');
  if (clear) clear.addEventListener('click', () => {
    confirmDialog('Clear conversation?', 'This removes the messages in this chat only.', () => {
      chats[key()] = [];
      write(CHAT, chats);
      renderMessages();
      toast('Conversation cleared.', 'info', 2200);
    }, 'Clear chat');
  });

  populateKits();
  updateHeader();
  renderMessages();
  health().then((info) => {
    const chip = qs('#chatStatus');
    if (!chip) return;
    const label = chip.querySelector('span');
    if (label) label.textContent = info && info.aiReady ? 'AI ready' : 'Offline mode';
    chip.classList.toggle('demo', !(info && info.aiReady));
  });
})();
