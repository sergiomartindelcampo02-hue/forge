'use strict';
(() => {
  /* ============================================================
     Constants & helpers
     ============================================================ */
  const STORE_KEY = 'workspace.v1';
  const SPACE_COLORS = ['#F4B818', '#FF7A1A', '#3CC6B4', '#E8608E', '#9B8CFF', '#7CCB52', '#4EA8FF', '#D9B48A'];
  // Earlier palette, mapped onto the brand palette for data saved before the rebrand.
  const OLD_COLORS = ['#3046C5', '#C99312', '#1E8A7A', '#A8407A', '#6A55C9', '#4F7F2A', '#2C7DB8', '#B4552B'];
  const STATUSES = ['Not started', 'In progress', 'Done'];
  const SECTIONS = [
    { id: 'notes', label: 'Notes' },
    { id: 'docs', label: 'Documents' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'databases', label: 'Databases' },
  ];
  const BLOCK_TYPES = [
    { type: 'p', label: 'Text', hint: 'Plain paragraph', icon: 'T', keys: 'text paragraph plain' },
    { type: 'h1', label: 'Heading 1', hint: 'Large section heading', icon: 'H1', keys: 'heading title h1 large' },
    { type: 'h2', label: 'Heading 2', hint: 'Medium section heading', icon: 'H2', keys: 'heading subtitle h2 medium' },
    { type: 'h3', label: 'Heading 3', hint: 'Small section heading', icon: 'H3', keys: 'heading h3 small' },
    { type: 'ul', label: 'Bulleted list', hint: 'Simple bulleted list', icon: '•', keys: 'bullet list unordered ul' },
    { type: 'ol', label: 'Numbered list', hint: 'List with numbers', icon: '1.', keys: 'numbered list ordered ol' },
    { type: 'todo', label: 'Checkbox', hint: 'Item you can check off', icon: '☐', keys: 'checkbox todo to-do check task' },
  ];
  const PLACEHOLDERS = { p: 'Type / for commands', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', ul: 'List item', ol: 'List item', todo: 'To-do' };
  const COLUMN_TYPES = { title: { label: 'Title', glyph: 'Aa' }, text: { label: 'Text', glyph: '¶' }, status: { label: 'Status', glyph: '◔' }, date: { label: 'Date', glyph: '▦' } };
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => dateStr(new Date());
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtShort = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const fmtDue = (s) => parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const byDue = (a, b) => (a.due || '9999') .localeCompare(b.due || '9999') || a.created - b.created;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  function svg(paths) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = paths;
    return s;
  }
  const ICONS = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    today: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };

  /* ============================================================
     State & persistence
     ============================================================ */
  function defaultState() {
    const spaces = ['Work', 'Content', 'Research', 'Personal'].map((name, i) => ({ id: uid(), name, color: SPACE_COLORS[i] }));
    return { version: 1, spaces, pages: [], tasks: [], databases: [], ui: { view: 'space', spaceId: spaces[0].id, section: 'notes', itemId: null } };
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.version === 1 && Array.isArray(s.spaces) && s.spaces.length) {
          s.pages = s.pages || []; s.tasks = s.tasks || []; s.databases = s.databases || [];
          s.spaces.forEach((sp) => { const k = OLD_COLORS.indexOf(sp.color); if (k >= 0) sp.color = SPACE_COLORS[k]; });
          s.ui = Object.assign({ view: 'space', spaceId: s.spaces[0].id, section: 'notes', itemId: null }, s.ui);
          return s;
        }
      }
    } catch (e) { console.error('Could not read saved data', e); }
    return defaultState();
  }

  let state = load();
  let saveTimer = null;
  let saveMsg = { text: 'All changes saved on this device', error: false };

  function setSaveStatus(text, error = false) {
    saveMsg = { text, error };
    const el = document.getElementById('save-status');
    if (el) { el.textContent = text; el.classList.toggle('error', error); }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      if (saveMsg.error || saveMsg.text !== 'All changes saved on this device') setSaveStatus('All changes saved on this device');
    } catch (e) {
      setSaveStatus("Couldn't save. Browser storage is full or blocked for this page.", true);
    }
  }
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  // Keep tabs in sync if the app is open twice.
  window.addEventListener('storage', (e) => {
    if (e.key === STORE_KEY && e.newValue && !document.hasFocus()) { state = load(); render(); }
  });

  const spaceById = (id) => state.spaces.find((s) => s.id === id);
  const currentSpace = () => spaceById(state.ui.spaceId) || state.spaces[0];

  /* ============================================================
     Navigation & top-level render
     ============================================================ */
  const $app = document.getElementById('app');
  const $sidebar = document.getElementById('sidebar');
  const $main = document.getElementById('main');
  const $layer = document.getElementById('layer');
  const $scrim = document.getElementById('scrim');
  let addingSpace = false;
  let pendingHighlight = null;
  let pendingFocus = null; // fn run after the main area renders
  let sideFocus = null;

  function nav(patch) {
    Object.assign(state.ui, patch);
    $app.classList.remove('side-open');
    save();
    render();
  }
  function render() {
    renderSidebar();
    renderMain();
  }
  $scrim.addEventListener('click', () => $app.classList.remove('side-open'));

  function openDueCount() {
    const t = todayStr();
    return state.tasks.filter((x) => !x.done && x.due && x.due <= t).length;
  }

  function renderSidebar() {
    const ui = state.ui;
    const due = openDueCount();
    const spaceBtns = state.spaces.map((s) =>
      h('button', {
        class: 'side-btn', style: `--c:${s.color}`,
        'aria-current': String(ui.view === 'space' && ui.spaceId === s.id),
        onclick: () => nav({ view: 'space', spaceId: s.id, itemId: s.id === ui.spaceId ? ui.itemId : null }),
      }, h('span', { class: 'dot' }), s.name));

    let addEl;
    if (addingSpace) {
      addEl = h('input', { class: 'space-input', placeholder: 'Space name', 'aria-label': 'New space name', maxlength: '40' });
      const finish = (create) => {
        if (!addingSpace) return;
        addingSpace = false;
        const name = addEl.value.trim();
        if (create && name) {
          const space = { id: uid(), name, color: SPACE_COLORS[state.spaces.length % SPACE_COLORS.length] };
          state.spaces.push(space);
          nav({ view: 'space', spaceId: space.id, itemId: null });
        } else renderSidebar();
      };
      addEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      });
      addEl.addEventListener('blur', () => finish(true));
      sideFocus = () => addEl.focus();
    } else {
      addEl = h('button', { class: 'side-btn add', onclick: () => { addingSpace = true; renderSidebar(); } }, svg(ICONS.plus), 'New space');
    }

    $sidebar.replaceChildren(
      h('div', { class: 'brand' }, h('img', { src: 'assets/mark.png', alt: '' }), h('span', {}, h('span', { class: 'brand-name' }, 'SILVERBACK'), h('span', { class: 'brand-sub' }, 'Workspace'))),
      h('button', { class: 'side-btn', onclick: openSearch }, svg(ICONS.search), 'Search', h('kbd', {}, IS_MAC ? '⌘K' : 'Ctrl K')),
      h('button', { class: 'side-btn', 'aria-current': String(ui.view === 'today'), onclick: () => nav({ view: 'today' }) },
        svg(ICONS.today), 'Today', due ? h('span', { class: 'count', title: `${due} open task${due === 1 ? '' : 's'} due` }, due) : null),
      h('div', { class: 'side-group', id: 'spaces-label' }, 'Spaces'),
      h('div', { role: 'group', 'aria-labelledby': 'spaces-label' }, spaceBtns, addEl),
      h('div', { class: 'save-status' + (saveMsg.error ? ' error' : ''), id: 'save-status', role: 'status' }, saveMsg.text),
    );
    if (sideFocus) { const f = sideFocus; sideFocus = null; f(); }
  }

  function menuButton() {
    return h('button', { class: 'menu-btn', 'aria-label': 'Show sidebar', onclick: () => $app.classList.add('side-open') },
      svg('<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'));
  }

  function renderMain() {
    closeSlash();
    if (state.ui.view === 'today') renderToday();
    else {
      const space = currentSpace();
      state.ui.spaceId = space.id;
      if (!SECTIONS.some((s) => s.id === state.ui.section)) state.ui.section = 'notes';
      $main.style.setProperty('--space', space.color);
      const head = h('header', { class: 'main-head' },
        h('div', { class: 'head-row' }, menuButton(), h('h1', { class: 'space-name' }, space.name)),
        h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Sections' },
          SECTIONS.map((sec) => h('button', {
            class: 'tab', role: 'tab', 'aria-selected': String(state.ui.section === sec.id),
            onclick: () => nav({ section: sec.id, itemId: null }),
          }, sec.label))));
      const content = h('div', { class: 'content', id: 'content' });
      $main.replaceChildren(head, content);
      const sec = state.ui.section;
      if (sec === 'notes') renderPages(space, 'note', content);
      else if (sec === 'docs') renderPages(space, 'doc', content);
      else if (sec === 'tasks') renderTasks(space, content);
      else renderDatabases(space, content);
    }
    if (pendingHighlight) {
      const el = $main.querySelector(`[data-row-id="${pendingHighlight}"]`);
      pendingHighlight = null;
      if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1700); }
    }
    if (pendingFocus) { const f = pendingFocus; pendingFocus = null; f(); }
  }

  function emptyState(message, actionLabel, action) {
    return h('div', { class: 'empty' }, h('p', {}, message), h('button', { class: 'btn', onclick: action }, actionLabel));
  }

  /* ============================================================
     Notes & documents
     ============================================================ */
  function renderPages(space, kind, content) {
    const label = kind === 'note' ? 'note' : 'document';
    const pages = state.pages.filter((p) => p.spaceId === space.id && p.kind === kind).sort((a, b) => b.updated - a.updated);
    if (!pages.length) {
      content.append(emptyState(`No ${label}s in ${space.name} yet.`, `New ${label}`, () => createPage(space, kind)));
      return;
    }
    const page = pages.find((p) => p.id === state.ui.itemId) || pages[0];
    state.ui.itemId = page.id;

    const list = h('nav', { class: 'page-list', 'aria-label': `${cap(label)}s` },
      h('button', { class: 'btn ghost', onclick: () => createPage(space, kind) }, `New ${label}`),
      h('ul', {}, pages.map((p) => h('li', {},
        h('button', { class: 'page-link', 'data-page': p.id, 'aria-current': String(p.id === page.id), onclick: () => nav({ itemId: p.id }) },
          h('span', { class: 'pl-title' + (p.title ? '' : ' untitled') }, p.title || 'Untitled'),
          h('span', { class: 'pl-date' }, fmtShort(p.updated)))))));
    const scroller = h('div', { class: 'editor-scroll' });
    content.append(h('div', { class: 'pages' }, list, scroller));
    renderEditor(page, scroller, label);
  }

  function createPage(space, kind) {
    const now = Date.now();
    const page = { id: uid(), spaceId: space.id, kind, title: '', blocks: [{ id: uid(), type: 'p', text: '' }], created: now, updated: now };
    state.pages.push(page);
    pendingFocus = () => { const t = $main.querySelector('.page-title'); if (t) t.focus(); };
    nav({ itemId: page.id });
  }

  function deletePage(page, label) {
    askConfirm(`Delete "${page.title || 'Untitled'}"? This ${label} will be removed for good.`, `Delete ${label}`, () => {
      state.pages = state.pages.filter((p) => p.id !== page.id);
      nav({ itemId: null });
    });
  }

  /* ---------- the block editor ---------- */
  let edPage = null;
  let $blocks = null;
  let slash = null;
  let slashPending = null;

  function touch(page) {
    page.updated = Date.now();
    save();
  }

  function renderEditor(page, container, label) {
    edPage = page;
    if (!page.blocks.length) page.blocks.push({ id: uid(), type: 'p', text: '' });

    const title = h('div', { class: 'page-title', contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': `${cap(label)} title`, 'data-ph': 'Untitled', spellcheck: 'true' }, page.title);
    title.addEventListener('input', () => {
      if (title.textContent === '' && title.innerHTML !== '') title.innerHTML = '';
      page.title = title.textContent.replace(/\n/g, ' ');
      touch(page);
      const link = $main.querySelector(`.page-link[data-page="${page.id}"] .pl-title`);
      if (link) { link.textContent = page.title || 'Untitled'; link.classList.toggle('untitled', !page.title); }
    });
    title.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || (e.key === 'ArrowDown')) { e.preventDefault(); focusBlock(page.blocks[0].id, 0); }
    });
    title.addEventListener('paste', (e) => {
      e.preventDefault();
      const t = (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ');
      document.execCommand('insertText', false, t);
    });

    $blocks = h('div', { class: 'blocks', 'aria-label': `${cap(label)} body` });
    $blocks.addEventListener('input', onBlockInput);
    $blocks.addEventListener('keydown', onBlockKey);
    $blocks.addEventListener('paste', onBlockPaste);
    $blocks.addEventListener('drop', (e) => e.preventDefault());
    $blocks.addEventListener('change', (e) => {
      if (!e.target.matches('input[type=checkbox]')) return;
      const b = blockOf(e.target);
      b.checked = e.target.checked;
      e.target.closest('.block').classList.toggle('checked', b.checked);
      touch(page);
    });
    renderBlocks();

    const meta = h('div', { class: 'page-meta' },
      h('span', {}, `Edited ${fmtShort(page.updated)}`),
      h('button', { class: 'btn quiet', onclick: () => deletePage(page, label) }, `Delete ${label}`));

    container.append(h('article', { class: 'editor' }, title, meta, $blocks));
  }

  function blockOf(el) {
    const blockEl = el.closest('.block');
    return blockEl && edPage.blocks.find((b) => b.id === blockEl.dataset.id);
  }

  function renderBlocks() {
    let n = 0;
    $blocks.replaceChildren(...edPage.blocks.map((b) => {
      n = b.type === 'ol' ? n + 1 : 0;
      let marker = null;
      if (b.type === 'ul') marker = h('span', { class: 'marker', 'aria-hidden': 'true' });
      if (b.type === 'ol') marker = h('span', { class: 'marker', 'aria-hidden': 'true' }, `${n}.`);
      if (b.type === 'todo') marker = h('input', { type: 'checkbox', checked: !!b.checked, 'aria-label': 'Done' });
      const text = h('div', { class: 'text', contenteditable: 'plaintext-only', 'data-ph': PLACEHOLDERS[b.type] || '', spellcheck: 'true' }, b.text);
      return h('div', { class: `block b-${b.type}${b.type === 'todo' && b.checked ? ' checked' : ''}`, 'data-id': b.id }, marker, text);
    }));
  }

  function textElFor(id) {
    return $blocks && $blocks.querySelector(`.block[data-id="${id}"] .text`);
  }
  function focusBlock(id, pos) {
    const el = textElFor(id);
    if (el) setCaret(el, pos);
  }

  function getSel(el) {
    const sel = window.getSelection();
    if (!sel.rangeCount) return [0, 0];
    const r = sel.getRangeAt(0);
    if (!el.contains(r.startContainer)) return [0, 0];
    const offset = (node, off) => {
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(node, off);
      return pre.toString().length;
    };
    return [offset(r.startContainer, r.startOffset), offset(r.endContainer, r.endOffset)];
  }
  function setCaret(el, pos) {
    el.focus();
    const r = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node, rem = pos, placed = false;
    while ((node = walker.nextNode())) {
      if (rem <= node.length) { r.setStart(node, rem); placed = true; break; }
      rem -= node.length;
    }
    if (!placed) { r.selectNodeContents(el); r.collapse(false); }
    r.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function onBlockInput(e) {
    const el = e.target.closest('.text');
    if (!el) return;
    const b = blockOf(el);
    if (el.textContent === '' && el.innerHTML !== '') el.innerHTML = '';
    b.text = el.textContent;
    touch(edPage);
    updateSlash(el, b);
  }

  function onBlockKey(e) {
    const el = e.target.closest('.text');
    if (!el) return;
    const b = blockOf(el);
    const idx = edPage.blocks.indexOf(b);

    if (slash && slash.blockId === b.id) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (slash.items.length) {
          const d = e.key === 'ArrowDown' ? 1 : -1;
          slash.index = (slash.index + d + slash.items.length) % slash.items.length;
          drawSlash(el);
        }
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && slash.items.length) {
        e.preventDefault();
        applySlash(slash.items[slash.index].type);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return; }
    }

    if ((e.metaKey || e.ctrlKey) && ['b', 'i', 'u'].includes(e.key.toLowerCase())) { e.preventDefault(); return; }
    if (e.key === '/') slashPending = { blockId: b.id, offset: getSel(el)[0] };

    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.isComposing) return;
      splitBlock(b, idx, el);
      return;
    }
    if (e.key === 'Backspace') {
      const [s, en] = getSel(el);
      if (s === 0 && en === 0) { e.preventDefault(); backspaceAtStart(b, idx); }
      return;
    }
    if (e.key === 'ArrowUp') {
      const [s] = getSel(el);
      if (s === 0) {
        e.preventDefault();
        if (idx > 0) focusBlock(edPage.blocks[idx - 1].id, edPage.blocks[idx - 1].text.length);
        else { const t = $main.querySelector('.page-title'); if (t) setCaret(t, t.textContent.length); }
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      const [s] = getSel(el);
      if (s === b.text.length && idx < edPage.blocks.length - 1) { e.preventDefault(); focusBlock(edPage.blocks[idx + 1].id, 0); }
    }
  }

  function splitBlock(b, idx, el) {
    const [s, en] = getSel(el);
    const isList = b.type === 'ul' || b.type === 'ol' || b.type === 'todo';
    if (isList && b.text === '') {
      // Enter on an empty list item leaves the list.
      b.type = 'p'; delete b.checked;
      renderBlocks(); focusBlock(b.id, 0); touch(edPage);
      return;
    }
    const nextType = isList ? b.type : 'p';
    if (s === 0 && en === 0 && b.text !== '') {
      // Caret at the very start: push the block down, keep its type.
      const nb = { id: uid(), type: nextType, text: '' };
      if (nb.type === 'todo') nb.checked = false;
      edPage.blocks.splice(idx, 0, nb);
      renderBlocks(); focusBlock(b.id, 0); touch(edPage);
      return;
    }
    const after = b.text.slice(en);
    b.text = b.text.slice(0, s);
    const nb = { id: uid(), type: nextType, text: after };
    if (nb.type === 'todo') nb.checked = false;
    edPage.blocks.splice(idx + 1, 0, nb);
    renderBlocks(); focusBlock(nb.id, 0); touch(edPage);
  }

  function backspaceAtStart(b, idx) {
    if (b.type !== 'p') {
      b.type = 'p'; delete b.checked;
      renderBlocks(); focusBlock(b.id, 0); touch(edPage);
      return;
    }
    if (idx === 0) return;
    const prev = edPage.blocks[idx - 1];
    const pos = prev.text.length;
    prev.text += b.text;
    edPage.blocks.splice(idx, 1);
    renderBlocks(); focusBlock(prev.id, pos); touch(edPage);
  }

  function onBlockPaste(e) {
    const el = e.target.closest('.text');
    if (!el) return;
    e.preventDefault();
    const b = blockOf(el);
    const idx = edPage.blocks.indexOf(b);
    const lines = (e.clipboardData.getData('text/plain') || '').replace(/\r/g, '').split('\n');
    const [s, en] = getSel(el);
    const before = b.text.slice(0, s), after = b.text.slice(en);
    if (lines.length === 1) {
      b.text = before + lines[0] + after;
      el.textContent = b.text;
      setCaret(el, s + lines[0].length);
    } else {
      b.text = before + lines[0];
      const added = lines.slice(1).map((t) => ({ id: uid(), type: 'p', text: t }));
      const last = added[added.length - 1];
      const caret = last.text.length;
      last.text += after;
      edPage.blocks.splice(idx + 1, 0, ...added);
      renderBlocks();
      focusBlock(last.id, caret);
    }
    touch(edPage);
  }

  /* ---------- slash commands ---------- */
  function updateSlash(el, b) {
    const [caret] = getSel(el);
    if (slashPending && slashPending.blockId === b.id) {
      const off = slashPending.offset;
      slashPending = null;
      if (b.text[off] === '/' && (off === 0 || /\s/.test(b.text[off - 1]))) slash = { blockId: b.id, offset: off, index: 0, items: [] };
    }
    if (!slash || slash.blockId !== b.id) return;
    if (caret <= slash.offset || b.text[slash.offset] !== '/') { closeSlash(); return; }
    const query = b.text.slice(slash.offset + 1, caret).toLowerCase();
    if (/\s\s/.test(query) || query.length > 24) { closeSlash(); return; }
    const q = query.trim();
    slash.items = BLOCK_TYPES.filter((t) => `${t.label} ${t.keys}`.toLowerCase().includes(q));
    if (!slash.items.length && query.endsWith(' ')) { closeSlash(); return; }
    slash.index = Math.min(slash.index, Math.max(0, slash.items.length - 1));
    drawSlash(el);
  }

  function drawSlash(el) {
    let menu = document.getElementById('slash-menu');
    if (!menu) {
      menu = h('div', { class: 'slash', id: 'slash-menu', role: 'listbox', 'aria-label': 'Block types' });
      $layer.append(menu);
    }
    if (!slash.items.length) {
      menu.replaceChildren(h('p', { class: 'slash-none' }, 'No matching block types'));
    } else {
      menu.replaceChildren(...slash.items.map((t, i) =>
        h('button', {
          class: 'slash-item' + (i === slash.index ? ' active' : ''), role: 'option', 'aria-selected': String(i === slash.index), tabindex: '-1',
          onmousedown: (ev) => { ev.preventDefault(); applySlash(t.type); },
        }, h('span', { class: 'slash-icon' }, t.icon), h('span', {}, t.label, h('small', {}, t.hint)))));
      const active = menu.querySelector('.active');
      if (active) active.scrollIntoView({ block: 'nearest' });
    }
    // Position under the caret, flipping above when there is no room.
    let rect = null;
    const sel = window.getSelection();
    if (sel.rangeCount) {
      const rects = sel.getRangeAt(0).getClientRects();
      if (rects.length) rect = rects[0];
    }
    if (!rect) rect = el.getBoundingClientRect();
    const mh = menu.offsetHeight;
    let top = rect.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 6);
    const left = Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8);
    menu.style.top = `${top}px`;
    menu.style.left = `${Math.max(8, left)}px`;
  }

  function applySlash(type) {
    if (!slash) return;
    const b = edPage.blocks.find((x) => x.id === slash.blockId);
    const el = textElFor(slash.blockId);
    const off = slash.offset;
    let end = off + 1;
    if (el && document.activeElement === el) end = Math.max(end, getSel(el)[0]);
    closeSlash();
    if (!b) return;
    b.text = b.text.slice(0, off) + b.text.slice(end);
    b.type = type;
    if (type === 'todo') b.checked = false; else delete b.checked;
    renderBlocks();
    focusBlock(b.id, off);
    touch(edPage);
  }

  function closeSlash() {
    slash = null;
    const menu = document.getElementById('slash-menu');
    if (menu) menu.remove();
  }
  document.addEventListener('mousedown', (e) => {
    if (slash && !e.target.closest('#slash-menu')) closeSlash();
  });
  window.addEventListener('resize', closeSlash);

  /* ============================================================
     Tasks & Today
     ============================================================ */
  function taskRow(t, { showSpace = false } = {}) {
    const today = todayStr();
    const cls = ['task'];
    if (t.done) cls.push('done');
    else if (t.due && t.due < today) cls.push('overdue');
    else if (t.due === today) cls.push('is-today');
    const space = spaceById(t.spaceId);
    return h('div', { class: cls.join(' '), 'data-row-id': t.id },
      h('input', {
        type: 'checkbox', checked: t.done, 'aria-label': `Mark "${t.title || 'Untitled task'}" ${t.done ? 'not done' : 'done'}`,
        onchange: (e) => { t.done = e.target.checked; t.completedAt = t.done ? Date.now() : null; save(); render(); },
      }),
      h('input', {
        class: 'title', value: t.title, placeholder: 'Untitled task', 'aria-label': 'Task',
        oninput: (e) => { t.title = e.target.value; save(); },
        onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
      }),
      h('div', { class: 'task-meta' },
        showSpace && space ? h('span', { class: 'where', style: `--c:${space.color}` }, h('span', { class: 'dot' }), space.name) : null,
        h('input', {
          type: 'date', class: 'due', value: t.due || '', 'aria-label': 'Due date',
          title: t.due ? (t.due < today && !t.done ? `Overdue since ${fmtDue(t.due)}` : `Due ${fmtDue(t.due)}`) : 'No due date',
          onchange: (e) => { t.due = e.target.value || null; save(); render(); },
        })),
      h('button', {
        class: 'icon-btn hover-reveal', 'aria-label': `Delete task "${t.title || 'Untitled task'}"`, title: 'Delete task',
        onclick: () => { state.tasks = state.tasks.filter((x) => x.id !== t.id); save(); render(); },
      }, '×'));
  }

  function addTaskForm({ spaceSelect = false, defaultDue = '' } = {}) {
    const title = h('input', { class: 'field grow', placeholder: 'Add a task', 'aria-label': 'New task' });
    const due = h('input', { class: 'field', type: 'date', value: defaultDue, 'aria-label': 'Due date for new task' });
    const sel = spaceSelect
      ? h('select', { class: 'field', 'aria-label': 'Space' }, state.spaces.map((s) => h('option', { value: s.id }, s.name)))
      : null;
    if (sel) sel.value = currentSpace().id;
    const form = h('form', { class: 'add-row' }, title, due, sel, h('button', { class: 'btn', type: 'submit' }, 'Add task'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = title.value.trim();
      if (!name) { title.focus(); return; }
      state.tasks.push({ id: uid(), spaceId: sel ? sel.value : currentSpace().id, title: name, due: due.value || null, done: false, created: Date.now() });
      save();
      pendingFocus = () => { const f = $main.querySelector('.add-row .grow'); if (f) f.focus(); };
      render();
    });
    return form;
  }

  function renderTasks(space, content) {
    const all = state.tasks.filter((t) => t.spaceId === space.id);
    const open = all.filter((t) => !t.done).sort(byDue);
    const done = all.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    const panel = h('div', { class: 'panel' }, addTaskForm());
    if (!all.length) panel.append(h('p', { class: 'note' }, `No tasks in ${space.name} yet. Give one a due date and it shows up in Today.`));
    if (open.length) panel.append(h('h2', { class: 'group-title' }, 'To do', h('span', {}, open.length)), ...open.map((t) => taskRow(t)));
    if (done.length) panel.append(h('h2', { class: 'group-title' }, 'Completed', h('span', {}, done.length)), ...done.map((t) => taskRow(t)));
    content.append(panel);
  }

  function renderToday() {
    $main.style.setProperty('--space', '#F4B818');
    const t = todayStr();
    const overdue = state.tasks.filter((x) => !x.done && x.due && x.due < t).sort(byDue);
    const dueToday = state.tasks.filter((x) => x.due === t).sort((a, b) => a.done - b.done || a.created - b.created);
    const head = h('header', { class: 'main-head' },
      h('div', { class: 'head-row' }, menuButton(), h('h1', { class: 'space-name' }, 'Today')),
      h('p', { class: 'today-date' }, new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })));
    const panel = h('div', { class: 'panel' }, addTaskForm({ spaceSelect: true, defaultDue: t }));
    if (overdue.length) panel.append(h('h2', { class: 'group-title overdue' }, 'Overdue', h('span', {}, overdue.length)), ...overdue.map((x) => taskRow(x, { showSpace: true })));
    if (dueToday.length) panel.append(h('h2', { class: 'group-title' }, 'Due today', h('span', {}, dueToday.length)), ...dueToday.map((x) => taskRow(x, { showSpace: true })));
    if (!overdue.length && !dueToday.length) panel.append(h('p', { class: 'note' }, 'Nothing is due today. Tasks from any space with today’s date appear here.'));
    $main.replaceChildren(head, h('div', { class: 'content' }, panel));
  }

  /* ============================================================
     Databases
     ============================================================ */
  function createDatabase(space) {
    const db = {
      id: uid(), spaceId: space.id, name: '', view: 'table',
      columns: [{ id: uid(), name: 'Title', type: 'title' }, { id: uid(), name: 'Status', type: 'status' }, { id: uid(), name: 'Date', type: 'date' }],
      rows: [],
    };
    state.databases.push(db);
    pendingFocus = () => { const n = $main.querySelector('.db-name'); if (n) n.focus(); };
    nav({ itemId: db.id });
  }

  const statusCol = (db) => db.columns.find((c) => c.type === 'status');
  const titleCol = (db) => db.columns.find((c) => c.type === 'title');
  const rowTitle = (db, row) => { const tc = titleCol(db); return (tc && row.cells[tc.id]) || ''; };

  function addRow(db, cells, focusIn) {
    const row = { id: uid(), cells: Object.assign({}, cells) };
    const sc = statusCol(db);
    if (sc && !row.cells[sc.id]) row.cells[sc.id] = 'Not started';
    db.rows.push(row);
    save();
    pendingFocus = () => {
      if (focusIn === 'board') {
        const card = $main.querySelector(`.card[data-row-id="${row.id}"]`);
        if (card) editCardTitle(db, row, card);
      } else {
        const inp = $main.querySelector(`tr[data-row-id="${row.id}"] .title-cell input`);
        if (inp) inp.focus();
      }
    };
    renderMain();
  }

  function renderDatabases(space, content) {
    const dbs = state.databases.filter((d) => d.spaceId === space.id);
    if (!dbs.length) {
      content.append(emptyState(`No databases in ${space.name} yet.`, 'New database', () => createDatabase(space)));
      return;
    }
    const db = dbs.find((d) => d.id === state.ui.itemId) || dbs[0];
    state.ui.itemId = db.id;

    const tabs = h('div', { class: 'db-tabs', role: 'tablist', 'aria-label': 'Databases' },
      dbs.map((d) => h('button', { class: 'chip', role: 'tab', 'data-db': d.id, 'aria-selected': String(d.id === db.id), onclick: () => nav({ itemId: d.id }) }, d.name || 'Untitled database')),
      h('button', { class: 'chip add', onclick: () => createDatabase(space) }, '+ New database'));

    const name = h('input', {
      class: 'db-name', value: db.name, placeholder: 'Untitled database', 'aria-label': 'Database name',
      oninput: (e) => {
        db.name = e.target.value; save();
        const tab = $main.querySelector(`.chip[data-db="${db.id}"]`);
        if (tab) tab.textContent = db.name || 'Untitled database';
      },
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    });
    const views = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' },
      ['table', 'board'].map((v) => h('button', { 'aria-pressed': String(db.view === v), onclick: () => { db.view = v; save(); renderMain(); } }, v === 'table' ? 'Table' : 'Board')));
    const del = h('button', {
      class: 'btn quiet', onclick: () => {
        askConfirm(`Delete "${db.name || 'Untitled database'}" and its ${db.rows.length} row${db.rows.length === 1 ? '' : 's'}?`, 'Delete database', () => {
          state.databases = state.databases.filter((d) => d.id !== db.id);
          nav({ itemId: null });
        });
      },
    }, 'Delete database');

    content.append(h('div', { class: 'panel wide' }, tabs, h('div', { class: 'db-head' }, name, views, del), db.view === 'board' ? renderBoard(db) : renderTable(db)));
  }

  function cellEditor(db, row, col) {
    const v = row.cells[col.id];
    const set = (val) => { row.cells[col.id] = val; save(); };
    if (col.type === 'status') {
      const sel = h('select', { 'aria-label': col.name, 'data-status': v || 'Not started' }, STATUSES.map((s) => h('option', { value: s }, s)));
      sel.value = v || 'Not started';
      sel.addEventListener('change', () => { set(sel.value); sel.dataset.status = sel.value; });
      return sel;
    }
    if (col.type === 'date') return h('input', { type: 'date', value: v || '', 'aria-label': col.name, onchange: (e) => set(e.target.value || null) });
    return h('input', {
      value: v || '', 'aria-label': col.name, placeholder: col.type === 'title' ? 'Untitled' : '',
      oninput: (e) => set(e.target.value),
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    });
  }

  function renderTable(db) {
    const addCol = h('select', { 'aria-label': 'Add column', title: 'Add column' },
      h('option', { value: '' }, '+'), h('option', { value: 'text' }, 'Text column'), h('option', { value: 'status' }, 'Status column'), h('option', { value: 'date' }, 'Date column'));
    addCol.addEventListener('change', () => {
      const type = addCol.value;
      if (!type) return;
      const col = { id: uid(), name: COLUMN_TYPES[type].label, type };
      db.columns.push(col);
      save();
      pendingFocus = () => { const inp = $main.querySelector(`th[data-col="${col.id}"] input`); if (inp) inp.select(); };
      renderMain();
    });

    const head = h('tr', {},
      db.columns.map((col) => h('th', { scope: 'col', 'data-col': col.id },
        h('div', { class: 'th' },
          h('span', { class: 'col-type', title: COLUMN_TYPES[col.type].label, 'aria-hidden': 'true' }, COLUMN_TYPES[col.type].glyph),
          h('input', { value: col.name, 'aria-label': `${COLUMN_TYPES[col.type].label} column name`, oninput: (e) => { col.name = e.target.value; save(); } }),
          col.type !== 'title' ? h('button', {
            class: 'icon-btn hover-reveal', 'aria-label': `Delete column ${col.name}`, title: 'Delete column',
            onclick: () => {
              askConfirm(`Delete the "${col.name}" column and its values?`, 'Delete column', () => {
                db.columns = db.columns.filter((c) => c.id !== col.id);
                db.rows.forEach((r) => delete r.cells[col.id]);
                save(); renderMain();
              });
            },
          }, '×') : null))),
      h('th', { class: 'add-col' }, addCol));

    const rows = db.rows.map((row) => h('tr', { 'data-row-id': row.id },
      db.columns.map((col) => h('td', { class: col.type === 'title' ? 'title-cell' : null }, cellEditor(db, row, col))),
      h('td', { class: 'row-actions' }, h('button', {
        class: 'icon-btn hover-reveal', 'aria-label': `Delete row ${rowTitle(db, row) || 'Untitled'}`, title: 'Delete row',
        onclick: () => { db.rows = db.rows.filter((r) => r.id !== row.id); save(); renderMain(); },
      }, '×'))));

    return h('div', { class: 'table-wrap' },
      h('table', { class: 'db' }, h('thead', {}, head), h('tbody', {}, rows)),
      h('button', { class: 'new-row', onclick: () => addRow(db, {}, 'table') }, '+ New row'));
  }

  function editCardTitle(db, row, card) {
    const tc = titleCol(db);
    const btn = card.querySelector('.card-title');
    const input = h('input', { class: 'card-input', value: row.cells[tc.id] || '', 'aria-label': 'Title', placeholder: 'Untitled' });
    let done = false;
    const commit = (keep) => {
      if (done) return; done = true;
      if (keep) { row.cells[tc.id] = input.value; save(); }
      renderMain();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commit(true);
      if (e.key === 'Escape') commit(false);
    });
    input.addEventListener('blur', () => commit(true));
    card.draggable = false;
    btn.replaceWith(input);
    input.focus();
    input.select();
  }

  function renderBoard(db) {
    const sc = statusCol(db);
    if (!sc) {
      return h('div', { class: 'empty', style: 'padding-left:0' },
        h('p', {}, 'Board view groups rows by status, and this database has no Status column.'),
        h('button', { class: 'btn', onclick: () => { db.columns.push({ id: uid(), name: 'Status', type: 'status' }); save(); renderMain(); } }, 'Add Status column'));
    }
    const tc = titleCol(db);
    const dc = db.columns.find((c) => c.type === 'date');

    const lanes = STATUSES.map((status) => {
      const rows = db.rows.filter((r) => (r.cells[sc.id] || 'Not started') === status);
      const cards = rows.map((row) => {
        const title = row.cells[tc.id] || '';
        const statusSel = h('select', { 'aria-label': `Status of ${title || 'Untitled'}`, 'data-status': status }, STATUSES.map((s) => h('option', { value: s }, s)));
        statusSel.value = status;
        statusSel.addEventListener('change', () => { row.cells[sc.id] = statusSel.value; save(); renderMain(); });
        const card = h('article', { class: 'card', draggable: 'true', 'data-row-id': row.id },
          h('button', { class: 'card-title' + (title ? '' : ' untitled'), title: 'Rename' }, title || 'Untitled'),
          h('div', { class: 'card-foot' }, h('span', {}, dc && row.cells[dc.id] ? fmtDue(row.cells[dc.id]) : ''), statusSel));
        card.querySelector('.card-title').addEventListener('click', () => editCardTitle(db, row, card));
        card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', row.id); e.dataTransfer.effectAllowed = 'move'; card.classList.add('dragging'); });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        return card;
      });
      const lane = h('section', { class: 'lane', 'data-status': status, 'aria-label': status },
        h('header', { class: 'lane-head' }, h('span', { class: 'pill', 'data-status': status }, status), h('span', { class: 'lane-count' }, rows.length)),
        cards,
        h('button', { class: 'lane-add', onclick: () => addRow(db, { [sc.id]: status }, 'board') }, '+ New'));
      lane.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; lane.classList.add('over'); });
      lane.addEventListener('dragleave', (e) => { if (!lane.contains(e.relatedTarget)) lane.classList.remove('over'); });
      lane.addEventListener('drop', (e) => {
        e.preventDefault();
        const row = db.rows.find((r) => r.id === e.dataTransfer.getData('text/plain'));
        if (row) { row.cells[sc.id] = status; save(); }
        renderMain();
      });
      return lane;
    });
    return h('div', { class: 'board' }, lanes);
  }

  /* ============================================================
     Confirmation dialog (in-page, so it also works where popups are blocked)
     ============================================================ */
  function askConfirm(message, actionLabel, onYes) {
    const returnFocus = document.activeElement;
    const close = () => { overlay.remove(); if (returnFocus && returnFocus.isConnected) returnFocus.focus(); };
    const cancel = h('button', { class: 'btn ghost', onclick: close }, 'Cancel');
    const yes = h('button', { class: 'btn danger', onclick: () => { overlay.remove(); onYes(); } }, actionLabel);
    const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === overlay) close(); } },
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-msg' },
        h('p', { id: 'confirm-msg' }, message),
        h('div', { class: 'dialog-actions' }, cancel, yes)));
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === yes ? cancel : yes).focus(); }
    });
    $layer.append(overlay);
    cancel.focus();
  }

  /* ============================================================
     Search
     ============================================================ */
  function snippet(text, i, len) {
    const start = Math.max(0, i - 40);
    return (start > 0 ? '…' : '') + text.slice(start, i + len + 70);
  }
  function highlight(text, q) {
    if (!q) return [text];
    const out = [];
    const lower = text.toLowerCase();
    let from = 0, i;
    while ((i = lower.indexOf(q, from)) !== -1) {
      if (i > from) out.push(text.slice(from, i));
      out.push(h('mark', {}, text.slice(i, i + q.length)));
      from = i + q.length;
    }
    out.push(text.slice(from));
    return out;
  }

  function searchAll(raw) {
    const q = raw.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const p of state.pages) {
      const title = p.title || 'Untitled';
      const body = p.blocks.map((b) => b.text).join('  ');
      const inTitle = title.toLowerCase().includes(q);
      const bi = body.toLowerCase().indexOf(q);
      if (inTitle || bi >= 0) out.push({
        kind: p.kind === 'note' ? 'Note' : 'Document', title, snip: bi >= 0 ? snippet(body, bi, q.length) : '', spaceId: p.spaceId, rank: inTitle ? 0 : 1, updated: p.updated,
        go: () => nav({ view: 'space', spaceId: p.spaceId, section: p.kind === 'note' ? 'notes' : 'docs', itemId: p.id }),
      });
    }
    for (const t of state.tasks) {
      if (!t.title.toLowerCase().includes(q)) continue;
      out.push({
        kind: 'Task', title: t.title, snip: (t.done ? 'Completed' : 'Open') + (t.due ? `, due ${fmtDue(t.due)}` : ''), spaceId: t.spaceId, rank: 0, updated: t.created,
        go: () => { pendingHighlight = t.id; nav({ view: 'space', spaceId: t.spaceId, section: 'tasks', itemId: null }); },
      });
    }
    for (const db of state.databases) {
      const dbName = db.name || 'Untitled database';
      if (dbName.toLowerCase().includes(q)) out.push({
        kind: 'Database', title: dbName, snip: `${db.rows.length} row${db.rows.length === 1 ? '' : 's'}`, spaceId: db.spaceId, rank: 0, updated: 0,
        go: () => nav({ view: 'space', spaceId: db.spaceId, section: 'databases', itemId: db.id }),
      });
      for (const row of db.rows) {
        const values = db.columns.map((c) => row.cells[c.id]).filter((v) => typeof v === 'string' && v);
        const hit = values.find((v) => v.toLowerCase().includes(q));
        if (!hit) continue;
        const title = rowTitle(db, row) || 'Untitled';
        out.push({
          kind: 'Row', title, snip: hit === title ? `In ${dbName}` : `In ${dbName}: ${hit}`, spaceId: db.spaceId, rank: 1, updated: 0,
          go: () => { pendingHighlight = row.id; nav({ view: 'space', spaceId: db.spaceId, section: 'databases', itemId: db.id }); },
        });
      }
    }
    return out.sort((a, b) => a.rank - b.rank || b.updated - a.updated).slice(0, 60);
  }

  function openSearch() {
    if (document.getElementById('search-overlay')) return;
    $app.classList.remove('side-open');
    closeSlash();
    const returnFocus = document.activeElement;
    const input = h('input', { class: 'search-input', type: 'search', placeholder: 'Search notes, documents, tasks and databases', 'aria-label': 'Search everything', autocomplete: 'off', 'aria-controls': 'search-results' });
    const results = h('div', { class: 'results', id: 'search-results', role: 'listbox', 'aria-label': 'Results' });
    let items = [], active = 0;

    const close = (restore = true) => { overlay.remove(); if (restore && returnFocus && returnFocus.focus) returnFocus.focus(); };
    const choose = (item) => { close(false); item.go(); };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { results.replaceChildren(h('p', { class: 'search-hint' }, 'Type to search every space.')); return; }
      if (!items.length) { results.replaceChildren(h('p', { class: 'search-hint' }, `Nothing matches "${input.value.trim()}".`)); return; }
      results.replaceChildren(...items.map((it, i) => {
        const space = spaceById(it.spaceId);
        return h('button', {
          class: 'result' + (i === active ? ' active' : ''), role: 'option', 'aria-selected': String(i === active), tabindex: '-1',
          onclick: () => choose(it), onmousemove: () => { if (active !== i) { active = i; draw(); } },
        },
          h('span', { class: 'r-title' }, highlight(it.title, q)),
          h('span', { class: 'r-kind', style: space ? `--c:${space.color}` : '' }, it.kind, space ? h('span', { class: 'dot', title: space.name }) : null, space ? space.name : ''),
          it.snip ? h('span', { class: 'r-snip' }, highlight(it.snip, q)) : null);
      }));
      const a = results.querySelector('.active');
      if (a) a.scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', () => { items = searchAll(input.value); active = 0; draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); active = (active + 1) % items.length; draw(); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); active = (active - 1 + items.length) % items.length; draw(); }
      else if (e.key === 'Enter' && items[active]) { e.preventDefault(); choose(items[active]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    const overlay = h('div', { class: 'overlay', id: 'search-overlay', onmousedown: (e) => { if (e.target === overlay) close(); } },
      h('div', { class: 'search', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Search' }, input, results));
    $layer.append(overlay);
    draw();
    input.focus();
  }

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  });

  render();
})();
