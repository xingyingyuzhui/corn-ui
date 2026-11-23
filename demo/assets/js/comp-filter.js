/* Component directory filter: keyword / class search + group select +
   CSS/JS mode pills, synced with URL query (?q=&group=&mode=). */
(function () {
  'use strict';
  var root = document.querySelector('[data-comp-filter]');
  if (!root) return;
  var form = root.querySelector('[data-comp-filter-form]');
  var q = form.elements.q;
  var sel = form.elements.group;
  var modesEl = root.querySelector('.comp-filter-modes');
  var modeBtns = [].slice.call(root.querySelectorAll('[data-comp-mode]'));
  var status = root.querySelector('[data-comp-filter-status]');
  var empty = document.querySelector('[data-comp-filter-empty]');
  var cards = [].slice.call(document.querySelectorAll('.comp-card[data-component]'));
  var groups = [].slice.call(document.querySelectorAll('.comp-group[data-group]'));
  var mode = '';
  root.hidden = false;

  function norm(s) { return (s || '').normalize('NFKC').toLowerCase(); }

  function syncSelect() {
    sel.dispatchEvent(new Event('corn:sync'));
  }

  function syncSegmented() {
    if (modesEl && window.Corn && window.Corn.destroy && window.Corn.init) {
      window.Corn.destroy(modesEl);
      window.Corn.init(modesEl);
    }
  }

  function syncModeButtons(refresh) {
    modeBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-comp-mode') === mode));
    });
    if (refresh) syncSegmented();
  }

  function readQuery() {
    var sp = new URLSearchParams(window.location.search);
    q.value = sp.get('q') || '';
    var g = sp.get('group') || '';
    var hasOpt = [].some.call(sel.options, function (o) { return o.value === g; });
    sel.value = hasOpt ? g : '';
    syncSelect();
    var m = sp.get('mode') || '';
    mode = (m === 'css' || m === 'js') ? m : '';
    syncModeButtons(true);
  }

  function writeQuery() {
    if (!window.history || !window.history.replaceState) return;
    var sp = new URLSearchParams();
    var qv = q.value.trim();
    if (qv) sp.set('q', qv);
    if (sel.value) sp.set('group', sel.value);
    if (mode) sp.set('mode', mode);
    var qs = sp.toString();
    var next = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    if (next !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.replaceState(null, '', next);
    }
  }

  function apply(pushUrl) {
    var terms = norm(q.value).split(/\s+/).filter(Boolean);
    var gid = sel.value, shown = 0;
    cards.forEach(function (card) {
      var hay = norm(card.getAttribute('data-search'));
      var ok = (!gid || card.getAttribute('data-group') === gid) &&
        (!mode || card.getAttribute('data-mode') === mode) &&
        terms.every(function (t) { return hay.indexOf(t) !== -1; });
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    groups.forEach(function (g) {
      g.hidden = ![].some.call(g.querySelectorAll('.comp-card'), function (c) { return !c.hidden; });
    });
    status.textContent = '显示 ' + shown + ' / ' + cards.length + ' 个组件';
    if (empty) empty.hidden = shown !== 0;
    if (pushUrl !== false) writeQuery();
  }

  modeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-comp-mode') || '';
      syncModeButtons(false);
      apply(true);
    });
  });
  if (modesEl) {
    modesEl.addEventListener('corn:change', function () {
      var cur = modesEl.querySelector('[aria-pressed="true"]');
      var next = cur ? (cur.getAttribute('data-comp-mode') || '') : '';
      if (next !== mode) { mode = next; apply(true); }
    });
  }

  q.addEventListener('input', function () { apply(true); });
  sel.addEventListener('change', function () { apply(true); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('reset', function () {
    mode = '';
    syncModeButtons(true);
    setTimeout(function () { syncSelect(); apply(true); }, 0);
  });
  if (empty) empty.querySelector('[data-comp-filter-clear]').addEventListener('click', function () {
    q.value = '';
    sel.value = '';
    syncSelect();
    mode = '';
    syncModeButtons(true);
    apply(true);
    q.focus();
  });
  window.addEventListener('popstate', function () {
    readQuery();
    apply(false);
  });
  readQuery();
  apply(false);
})();
