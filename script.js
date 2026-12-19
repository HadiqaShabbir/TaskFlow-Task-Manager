/* -- TaskFlow: app logic -- */
(() => {
  'use strict';

  // -- Constants --
  const STORE_KEY = 'taskflow-tasks';
  const THEME_KEY = 'taskflow-theme';
  const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
  const REPEATS = ['none', 'daily', 'weekly', 'monthly'];

  // -- State --
  let tasks = load();
  let filter = 'all';
  let sortMode = 'manual';
  let query = '';
  let editingId = null;
  let toastTimer = null;
  let lastDeleted = null;

  // -- DOM helpers --
  const $ = (id) => document.getElementById(id);
  const el = {
    list: $('task-list'), input: $('task-input'), notes: $('task-notes'), notesRow: $('notes-row'),
    notesBtn: $('notes-toggle-btn'), priority: $('priority-select'), category: $('category-select'),
    due: $('due-date'), time: $('due-time'), tags: $('task-tags'), subs: $('task-subtasks'), repeat: $('repeat-select'), search: $('search-input'), sort: $('sort-select'), toast: $('toast'),
    dialog: $('edit-dialog'), importFile: $('import-file')
  };

  // -- Storage --
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(tasks)); }
    catch (e) { showToast('Could not save: browser storage is full or blocked'); }
  }

  // -- Utilities --
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function todayStr() { return fmt(new Date()); }

  // -- Recurring tasks: find the next due date --
  function addInterval(date, repeat) {
    const d = new Date(date);
    if (repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
    else {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
    return d;
  }
  function nextDue(t) {
    let d = new Date((t.due || todayStr()) + 'T00:00:00');
    do { d = addInterval(d, t.repeat); } while (fmt(d) < todayStr());
    return fmt(d);
  }
  // -- Parse tags and checklist text from form fields --
  function parseTags(str) {
    const out = [];
    String(str).split(',').forEach((raw) => {
      const g = raw.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-').slice(0, 20);
      if (g && !out.includes(g)) out.push(g);
    });
    return out.slice(0, 8);
  }
  function parseLines(str, old = []) {
    return String(str).split('\n').map((l) => l.trim().slice(0, 100)).filter(Boolean).slice(0, 20).map((text) => {
      const prev = old.find((s) => s.text === text);
      return { text, done: prev ? prev.done : false };
    });
  }
  function uniqueId() {
    let id = Date.now();
    while (tasks.some((t) => t.id === id)) id += 1;
    return id;
  }
  function formatDate(str) {
    return new Date(str + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function formatTime(str) {
    return new Date('1970-01-01T' + str).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  // -- Overdue: past date, or today with a time that has already passed --
  function isOverdue(t) {
    if (t.done || !t.due) return false;
    const now = new Date();
    if (t.due !== todayStr()) return t.due < todayStr();
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return !!t.time && t.time < nowTime;
  }
  function plural(n, word) { return `${n} ${word}${n !== 1 ? 's' : ''}`; }

  // -- Toast (with optional action button) --
  function showToast(msg, actionLabel, onAction) {
    clearTimeout(toastTimer);
    el.toast.innerHTML = `<span>${esc(msg)}</span>`;
    if (actionLabel) {
      const b = document.createElement('button');
      b.textContent = actionLabel;
      b.onclick = () => { onAction(); el.toast.classList.remove('show'); };
      el.toast.appendChild(b);
    }
    el.toast.classList.add('show');
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), actionLabel ? 5000 : 2200);
  }

  // -- Filtering and sorting --
  function getVisible() {
    let list = tasks.filter((t) => {
      if (filter === 'active') return !t.done;
      if (filter === 'done') return t.done;
      if (filter === 'high') return t.priority === 'high';
      if (filter === 'overdue') return isOverdue(t);
      return true;
    });
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((t) => `${t.text} ${t.notes || ''} ${t.category} ${(t.tags || []).map((g) => '#' + g).join(' ')} ${(t.subtasks || []).map((s) => s.text).join(' ')}`.toLowerCase().includes(q));
    }
    const sorters = {
      manual: () => 0,
      newest: (a, b) => b.id - a.id,
      oldest: (a, b) => a.id - b.id,
      priority: (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
      alpha: (a, b) => a.text.localeCompare(b.text),
      due: (a, b) => ((a.due || '9999-99-99') + (a.time || '23:59')).localeCompare((b.due || '9999-99-99') + (b.time || '23:59'))
    };
    return list.sort(sorters[sortMode]);
  }

  // -- Render --
  function render() {
    // -- Category suggestions: defaults plus any custom ones in use --
    const cats = [...new Set(['General', 'Study', 'Work', 'Personal', 'Health', ...tasks.map((t) => t.category)])];
    $('category-list').innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join('');
    const list = getVisible();
    const canDrag = sortMode === 'manual' && filter === 'all' && !query;
    $('drag-hint').hidden = sortMode !== 'manual' || canDrag || tasks.length < 2;
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const left = total - done;
    const pct = total ? Math.round((done / total) * 100) : 0;

    $('stat-total').textContent = total;
    $('stat-done').textContent = done;
    $('stat-left').textContent = left;
    $('progress-fill').style.width = pct + '%';
    $('card-pct').textContent = pct + '%';
    $('card-sub').textContent = plural(total, 'task') + ' total';
    $('footer-info').textContent = plural(left, 'task') + ' remaining';

    const empty = $('empty-state');
    empty.style.display = list.length ? 'none' : 'block';
    $('empty-msg').textContent = total ? 'No tasks match' : 'No tasks yet';
    $('empty-sub').textContent = total ? 'Try a different filter or search term.' : 'Add your first task using the input above.';

    el.list.innerHTML = list.map((t) => {
      const od = isOverdue(t);
      return `
      <li class="task-item${t.done ? ' done' : ''}" data-id="${t.id}">
        ${canDrag ? `<button class="drag-handle" aria-label="Reorder task. Use arrow keys to move" title="Drag to reorder"><svg viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="3" r="1.4"/><circle cx="11" cy="3" r="1.4"/><circle cx="5" cy="8" r="1.4"/><circle cx="11" cy="8" r="1.4"/><circle cx="5" cy="13" r="1.4"/><circle cx="11" cy="13" r="1.4"/></svg></button>` : ''}
        <button class="task-check${t.done ? ' checked' : ''}" data-action="toggle" aria-label="Mark ${t.done ? 'active' : 'complete'}">
          <svg viewBox="0 0 12 12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="1.5,6 4.5,9 10.5,3"/></svg>
        </button>
        <div class="task-body">
          <div class="task-text">${esc(t.text)}</div>
          ${t.notes ? `<div class="task-note">${esc(t.notes)}</div>` : ''}
          ${t.subtasks && t.subtasks.length ? `<ul class="subtasks">${t.subtasks.map((s, i) => `<li class="${s.done ? 'sub-done' : ''}"><label><input type="checkbox" data-action="sub-toggle" data-sub="${i}" ${s.done ? 'checked' : ''}><span>${esc(s.text)}</span></label></li>`).join('')}</ul>` : ''}
          <div class="task-meta">
            <span class="priority-badge p-${t.priority}">${t.priority}</span>
            <span class="cat-badge">${esc(t.category)}</span>
            ${t.due ? `<span class="due-badge${od ? ' overdue' : ''}">${formatDate(t.due)}${t.time ? ', ' + formatTime(t.time) : ''}${od ? ' (overdue)' : ''}</span>` : ''}
            ${t.repeat && t.repeat !== 'none' ? `<span class="repeat-badge">Repeats ${t.repeat}</span>` : ''}
            ${t.subtasks && t.subtasks.length ? `<span class="sub-progress">${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} done</span>` : ''}
            ${(t.tags || []).map((g) => `<button class="tag-badge" data-action="tag" data-tag="${esc(g)}">#${esc(g)}</button>`).join('')}
          </div>
        </div>
        <div class="task-actions">
          <button class="icon-btn edit" data-action="edit">Edit</button>
          <button class="icon-btn" data-action="delete">Delete</button>
        </div>
      </li>`;
    }).join('');
  }

  // -- Task actions --
  function addTask() {
    const text = el.input.value.trim();
    if (!text) { el.input.focus(); showToast('Please enter a task first'); return; }
    tasks.unshift({
      id: Date.now(), text, done: false, priority: el.priority.value, category: el.category.value.trim().slice(0, 30) || 'General',
      due: el.due.value || '', notes: el.notes.value.trim(), repeat: el.repeat.value,
      time: el.due.value ? el.time.value : '',
      tags: parseTags(el.tags.value), subtasks: parseLines(el.subs.value), reminded: false
    });
    save();
    el.input.value = ''; el.due.value = ''; el.time.value = ''; el.tags.value = ''; el.subs.value = ''; el.notes.value = ''; el.repeat.value = 'none';
    setNotesOpen(false);
    render();
    showToast('Task added');
  }

  function toggleTask(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    let msg = t.done ? 'Task completed' : 'Task reopened';
    // -- Recurring task: create the next occurrence when completed --
    if (t.done && t.repeat && t.repeat !== 'none') {
      const next = {
        ...t, id: uniqueId(), done: false, due: nextDue(t), reminded: false,
        tags: [...(t.tags || [])], subtasks: (t.subtasks || []).map((s) => ({ ...s, done: false }))
      };
      tasks.splice(tasks.indexOf(t), 0, next);
      t.repeat = 'none';
      msg = `Done. Next one is due ${formatDate(next.due)}`;
    }
    save(); render();
    showToast(msg);
  }

  function deleteTask(id) {
    const idx = tasks.findIndex((x) => x.id === id);
    if (idx < 0) return;
    lastDeleted = { task: tasks[idx], idx };
    tasks.splice(idx, 1); save(); render();
    showToast('Task deleted', 'Undo', () => {
      tasks.splice(lastDeleted.idx, 0, lastDeleted.task); save(); render();
    });
  }

  function clearDone() {
    const count = tasks.filter((t) => t.done).length;
    if (!count) { showToast('No completed tasks to clear'); return; }
    if (!confirm(`Remove ${plural(count, 'completed task')}?`)) return;
    tasks = tasks.filter((t) => !t.done); save(); render();
    showToast(`Cleared ${plural(count, 'task')}`);
  }

  // -- Edit dialog --
  function openEdit(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    editingId = id;
    $('edit-text').value = t.text;
    $('edit-priority').value = t.priority;
    $('edit-category').value = t.category;
    $('edit-due').value = t.due || '';
    $('edit-time').value = t.time || '';
    $('edit-tags').value = (t.tags || []).join(', ');
    $('edit-subtasks').value = (t.subtasks || []).map((s) => s.text).join('\n');
    $('edit-repeat').value = t.repeat || 'none';
    $('edit-notes').value = t.notes || '';
    el.dialog.showModal();
  }
  $('edit-form').addEventListener('submit', () => {
    const t = tasks.find((x) => x.id === editingId);
    const text = $('edit-text').value.trim();
    if (!t || !text) return;
    const oldWhen = `${t.due}|${t.time || ''}`;
    Object.assign(t, {
      text, priority: $('edit-priority').value, category: $('edit-category').value.trim().slice(0, 30) || 'General',
      tags: parseTags($('edit-tags').value), subtasks: parseLines($('edit-subtasks').value, t.subtasks),
      due: $('edit-due').value || '', notes: $('edit-notes').value.trim(), repeat: $('edit-repeat').value,
      time: $('edit-due').value ? $('edit-time').value : ''
    });
    if (oldWhen !== `${t.due}|${t.time || ''}`) t.reminded = false;
    save(); render(); showToast('Task updated');
  });
  $('edit-cancel').addEventListener('click', () => el.dialog.close());

  // -- Notes toggle on the new task form --
  function setNotesOpen(open) {
    el.notesRow.classList.toggle('open', open);
    el.notesBtn.classList.toggle('active', open);
    if (open) el.notes.focus();
  }
  el.notesBtn.addEventListener('click', () => setNotesOpen(!el.notesRow.classList.contains('open')));

  // -- Export and import --
  $('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `taskflow-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup downloaded');
  });
  $('import-btn').addEventListener('click', () => el.importFile.click());
  el.importFile.addEventListener('change', () => {
    const file = el.importFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error('bad format');
        const known = new Set(tasks.map((t) => t.id));
        const fresh = data
          .filter((t) => t && typeof t.text === 'string' && !known.has(t.id))
          .map((t) => ({
            id: Number(t.id) || Date.now() + Math.random(), text: t.text.slice(0, 200), done: !!t.done,
            priority: PRIORITY_ORDER[t.priority] !== undefined ? t.priority : 'medium',
            category: String(t.category || 'General'), due: t.due || '', notes: String(t.notes || '').slice(0, 500),
            repeat: REPEATS.includes(t.repeat) ? t.repeat : 'none',
            time: /^\d{2}:\d{2}$/.test(t.time) ? t.time : '',
            tags: Array.isArray(t.tags) ? parseTags(t.tags.join(',')) : [],
            subtasks: Array.isArray(t.subtasks)
              ? t.subtasks.filter((s) => s && typeof s.text === 'string').slice(0, 20).map((s) => ({ text: s.text.slice(0, 100), done: !!s.done }))
              : []
          }));
        tasks = tasks.concat(fresh); save(); render();
        showToast(`Imported ${plural(fresh.length, 'task')}`);
      } catch (e) { showToast('Import failed: not a valid TaskFlow backup'); }
      el.importFile.value = '';
    };
    reader.readAsText(file);
  });

  // -- Theme --
  function applyTheme(theme) { document.documentElement.setAttribute('data-theme', theme); }
  const savedTheme = localStorage.getItem(THEME_KEY) ||
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme);
  $('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* storage unavailable */ }
  });

  // -- Event wiring --
  $('add-btn').addEventListener('click', addTask);
  $('clear-btn').addEventListener('click', clearDone);
  el.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTask(); });
  el.search.addEventListener('input', () => { query = el.search.value.trim(); render(); });
  el.sort.addEventListener('change', () => { sortMode = el.sort.value; render(); });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      render();
    });
  });

  // -- Event delegation for task buttons --
  el.list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    const li = e.target.closest('.task-item');
    if (!btn || !li) return;
    const id = Number(li.dataset.id);
    if (btn.dataset.action === 'toggle') toggleTask(id);
    else if (btn.dataset.action === 'edit') openEdit(id);
    else if (btn.dataset.action === 'delete') deleteTask(id);
    else if (btn.dataset.action === 'sub-toggle') {
      // -- Tick a subtask without re-rendering the whole list --
      const t = tasks.find((x) => x.id === id);
      const s = t && t.subtasks[Number(btn.dataset.sub)];
      if (!s) return;
      s.done = btn.checked; save();
      btn.closest('li').classList.toggle('sub-done', s.done);
      const prog = li.querySelector('.sub-progress');
      if (prog) prog.textContent = `${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length} done`;
    } else if (btn.dataset.action === 'tag') {
      // -- Click a tag to filter by it --
      el.search.value = '#' + btn.dataset.tag; query = el.search.value; render();
    }
  });

  // -- Keyboard shortcut: "/" focuses search --
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement.tagName;
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) { e.preventDefault(); el.search.focus(); }
  });

  // -- Drag and drop reordering (pointer events: mouse, touch and pen) --
  el.list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.drag-handle');
    if (!handle || e.button > 0) return;
    const li = handle.closest('.task-item');
    const others = [...el.list.children].filter((x) => x !== li);
    const startY = e.clientY;
    let target = null;
    handle.setPointerCapture(e.pointerId);
    li.classList.add('dragging');

    const clearMarks = () => others.forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    const onMove = (ev) => {
      li.style.transform = `translateY(${ev.clientY - startY}px)`;
      clearMarks();
      target = others.find((x) => {
        const r = x.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      }) || null;
      const mark = target || others[others.length - 1];
      if (mark) mark.classList.add(target ? 'drop-before' : 'drop-after');
    };
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      clearMarks();
      li.classList.remove('dragging');
      li.style.transform = '';
      const ids = others.map((x) => Number(x.dataset.id));
      const at = target ? ids.indexOf(Number(target.dataset.id)) : ids.length;
      ids.splice(at, 0, Number(li.dataset.id));
      tasks.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      save(); render();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  });

  // -- Keyboard reordering: arrow keys on the drag handle --
  el.list.addEventListener('keydown', (e) => {
    const handle = e.target.closest('.drag-handle');
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const id = Number(handle.closest('.task-item').dataset.id);
    const i = tasks.findIndex((t) => t.id === id);
    const j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= tasks.length) return;
    [tasks[i], tasks[j]] = [tasks[j], tasks[i]];
    save(); render();
    const h = el.list.querySelector(`[data-id="${id}"] .drag-handle`);
    if (h) h.focus();
  });

  // -- PWA: service worker, install button and offline notice --
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    $('install-btn').hidden = false;
  });
  $('install-btn').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    $('install-btn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('install-btn').hidden = true; showToast('TaskFlow installed'); });
  window.addEventListener('offline', () => showToast('You are offline. TaskFlow still works.'));

  // -- Browser reminders (Notifications API) --
  const REMIND_KEY = 'taskflow-reminders';
  const notifSupported = 'Notification' in window;
  function remindersOn() {
    let pref = null;
    try { pref = localStorage.getItem(REMIND_KEY); } catch (e) { /* storage unavailable */ }
    return notifSupported && Notification.permission === 'granted' && pref === 'on';
  }
  function setReminderPref(v) { try { localStorage.setItem(REMIND_KEY, v); } catch (e) { /* storage unavailable */ } }
  function updateReminderBtn() {
    const b = $('reminder-btn');
    if (!notifSupported) { b.hidden = true; return; }
    b.textContent = remindersOn() ? 'Reminders: On' : 'Reminders: Off';
    b.classList.toggle('active', remindersOn());
  }
  function notify(t) {
    const title = 'Task due: ' + t.text;
    const opts = { body: t.time ? `Due at ${formatTime(t.time)}` : 'Due today', icon: 'assets/icon-192.png', tag: 'task-' + t.id };
    const fallback = () => { try { new Notification(title, opts); } catch (e) { /* not supported */ } };
    if (navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then((r) => (r ? r.showNotification(title, opts) : fallback())).catch(fallback);
    } else fallback();
  }
  function checkReminders() {
    if (!remindersOn()) return;
    const now = Date.now();
    let changed = false;
    tasks.forEach((t) => {
      if (t.done || !t.due || t.reminded) return;
      // -- Tasks without a time are reminded at 9:00 AM --
      const at = new Date(`${t.due}T${t.time || '09:00'}:00`).getTime();
      if (now >= at && now - at < 24 * 60 * 60 * 1000) { notify(t); t.reminded = true; changed = true; }
    });
    if (changed) save();
  }
  $('reminder-btn').addEventListener('click', async () => {
    if (remindersOn()) { setReminderPref('off'); updateReminderBtn(); showToast('Reminders turned off'); return; }
    if (Notification.permission === 'denied') { showToast('Notifications are blocked. Allow them in your browser settings.'); return; }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') { setReminderPref('on'); showToast('Reminders on. Keep TaskFlow open to get them.'); checkReminders(); }
    else showToast('Permission not granted');
    updateReminderBtn();
  });
  updateReminderBtn();
  setInterval(checkReminders, 30000);
  checkReminders();

  render();
})();
