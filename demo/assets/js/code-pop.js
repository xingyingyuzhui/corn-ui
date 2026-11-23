/* Code popover (desktop) & 75svh Bottom Sheet (<=640px): shows the exact
   source from build <template>s, remembers last preferred tab via
   sessionStorage, supports one-click copy and Blob URL preview on 整页 tab. */
(function () {
  'use strict';
  var pop = document.getElementById('code-pop');
  if (!pop) return;
  var demo = window.CornDemo || {};
  var backdrop = document.getElementById('code-pop-backdrop');
  var titleEl = pop.querySelector('#code-pop-title');
  var tabsEl = pop.querySelector('.code-pop-tabs');
  var codeEl = pop.querySelector('.code-pop-code code');
  var preEl = pop.querySelector('.code-pop-code');
  var metaEl = pop.querySelector('.code-pop-meta');
  var noteEl = pop.querySelector('.code-pop-note');
  var statusEl = pop.querySelector('.code-pop-status');
  var copyBtn = pop.querySelector('[data-pop-copy]');
  var copyLabel = pop.querySelector('.code-pop-copy-label');
  var previewBtn = pop.querySelector('[data-pop-preview]');
  var TAB_KEY = 'corn-code-tab';
  var KINDS = [
    ['html', 'HTML', 'codeHtml'], ['css', 'CSS', 'codeCss'],
    ['js', 'JS', 'codeJs'], ['deps', '引入', 'codeDeps'], ['page', '整页', 'codePage']
  ];
  var trigger = null;
  var current = { text: '', kind: '', ok: false };
  var resetTimer = 0;
  var lastBlobUrl = '';

  function isSheet() {
    return !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
  }
  function getSavedTab() {
    try { return sessionStorage.getItem(TAB_KEY) || ''; } catch (e) { return ''; }
  }
  function saveTab(kind) {
    try { sessionStorage.setItem(TAB_KEY, kind); } catch (e) { /* blocked */ }
  }
  function readTemplate(id) {
    var tpl = id && document.getElementById(id);
    if (!tpl || !tpl.content) return null;
    return {
      text: tpl.content.textContent,
      lang: tpl.getAttribute('data-lang') || 'html',
      note: tpl.getAttribute('data-note') || ''
    };
  }
  function setStatus(msg, tone) {
    statusEl.textContent = msg;
    if (tone) statusEl.setAttribute('data-tone', tone); else statusEl.removeAttribute('data-tone');
  }
  function resetCopy() {
    clearTimeout(resetTimer);
    copyBtn.removeAttribute('data-state');
    copyLabel.textContent = '复制代码';
    setStatus('');
  }

  function show(kind, label, src, persist) {
    resetCopy();
    if (persist) saveTab(kind);
    tabsEl.querySelectorAll('[role="tab"]').forEach(function (t) {
      var on = t.getAttribute('data-kind') === kind;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on) preEl.setAttribute('aria-labelledby', t.id);
    });
    noteEl.textContent = src ? src.note : '';
    noteEl.hidden = !noteEl.textContent;
    if (!src) {
      current = { text: '', kind: kind, ok: false };
      codeEl.textContent = '找不到这段代码的源（模板缺失），请刷新页面或检查构建。';
      metaEl.textContent = '';
      copyBtn.disabled = true;
      if (previewBtn) previewBtn.hidden = true;
      setStatus('代码源缺失', 'error');
      return;
    }
    current = { text: src.text, kind: kind, ok: true };
    copyBtn.disabled = false;
    if (previewBtn) previewBtn.hidden = kind !== 'page';
    if (demo.highlight) demo.highlight(codeEl, src.text, src.lang); else codeEl.textContent = src.text;
    codeEl.style.animation = 'none';
    void codeEl.offsetWidth;
    codeEl.style.animation = '';
    var lines = src.text.replace(/\n$/, '').split('\n').length;
    metaEl.textContent = label + ' · ' + lines + ' 行';
    preEl.scrollTop = 0;
    place();
  }

  function buildTabs(btn) {
    tabsEl.replaceChildren();
    var first = null;
    var byKind = {};
    KINDS.forEach(function (k) {
      var id = btn.dataset[k[2]];
      if (!id) return;
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'code-pop-tab';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('data-kind', k[0]);
      tab.id = 'code-pop-tab-' + k[0];
      tab.setAttribute('aria-controls', 'code-pop-panel');
      tab.textContent = k[1];
      tab.addEventListener('click', function () { show(k[0], k[1], readTemplate(id), true); });
      tabsEl.appendChild(tab);
      var run = function () { show(k[0], k[1], readTemplate(id), false); };
      byKind[k[0]] = run;
      if (!first) first = run;
    });
    var pref = getSavedTab();
    var initial = (pref && byKind[pref]) || first;
    if (initial) initial();
  }

  var sheetLocked = false;
  var savedScrollY = 0;

  function setSheetModal(on) {
    pop.setAttribute('aria-modal', on ? 'true' : 'false');
    if (on === sheetLocked) return;
    sheetLocked = on;
    if (on) {
      savedScrollY = window.scrollY;
      document.documentElement.setAttribute('data-code-pop-locked', '');
      document.body.style.top = -savedScrollY + 'px';
    } else {
      document.documentElement.removeAttribute('data-code-pop-locked');
      document.body.style.top = '';
      window.scrollTo(0, savedScrollY);
    }
  }

  function place() {
    if (!trigger) return;
    if (isSheet()) {
      pop.setAttribute('data-mode', 'sheet');
      setSheetModal(true);
      pop.style.top = '';
      pop.style.left = '';
      pop.style.maxHeight = '';
      pop.style.removeProperty('--pop-origin');
      return;
    }
    pop.removeAttribute('data-mode');
    setSheetModal(false);
    var r = trigger.getBoundingClientRect();
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh) {
      close(pop.contains(document.activeElement));
      return;
    }
    var w = pop.offsetWidth;
    var gap = 8;
    pop.style.maxHeight = '';
    var h = pop.offsetHeight;
    var below = r.bottom + gap + h <= vh - gap;
    var above = r.top - gap - h >= gap;
    var top;
    if (below) top = r.bottom + gap;
    else if (above) top = r.top - gap - h;
    else {
      var aboveRoom = r.top - 2 * gap;
      var belowRoom = vh - r.bottom - 2 * gap;
      pop.style.maxHeight = Math.max(160, Math.max(aboveRoom, belowRoom)) + 'px';
      h = pop.offsetHeight;
      top = aboveRoom >= belowRoom ? r.top - gap - h : r.bottom + gap;
    }
    top = Math.max(gap, Math.min(top, vh - h - gap));
    var left = Math.max(gap, Math.min(r.right - w, vw - w - gap));
    pop.style.top = Math.round(top) + 'px';
    pop.style.left = Math.round(left) + 'px';
    pop.style.setProperty('--pop-origin', (top < r.top ? 'bottom' : 'top') + ' right');
  }

  function open(btn) {
    if (trigger) close(false);
    trigger = btn;
    titleEl.textContent = btn.getAttribute('data-code-title') || '代码';
    buildTabs(btn);
    if (backdrop) backdrop.hidden = false;
    pop.hidden = false;
    pop.setAttribute('data-state', 'open');
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', 'code-pop');
    place();
    var selected = tabsEl.querySelector('[aria-selected="true"]');
    (selected || pop).focus({ preventScroll: true });
  }

  function close(returnFocus) {
    if (!trigger) return;
    var btn = trigger;
    trigger = null;
    setSheetModal(false);
    if (backdrop) backdrop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    pop.setAttribute('data-state', 'closing');
    var done = function () {
      if (trigger) return;
      pop.hidden = true;
      pop.removeAttribute('data-state');
    };
    if (window.Corn && window.Corn.afterAnimation) window.Corn.afterAnimation(pop, done); else done();
    if (returnFocus) btn.focus({ preventScroll: true });
  }

  function buildPreviewHtml(raw) {
    var link = document.querySelector('link[href*="assets/corn/corn.css"]');
    if (!link) return raw;
    var base = link.href.replace(/corn\.css(?:\?.*)?$/, '');
    return raw
      .replace(/href="corn-tokens\.css"/g, 'href="' + base + 'corn-tokens.css"')
      .replace(/href="corn\.css"/g, 'href="' + base + 'corn.css"')
      .replace(/src="corn\.js"/g, 'src="' + base + 'corn.js"');
  }

  if (previewBtn) {
    previewBtn.addEventListener('click', function () {
      if (!current.ok || current.kind !== 'page') return;
      if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
      var blob = new Blob([buildPreviewHtml(current.text)], { type: 'text/html;charset=utf-8' });
      lastBlobUrl = URL.createObjectURL(blob);
      pop.__lastPreviewUrl = lastBlobUrl;
      var win = window.open(lastBlobUrl, '_blank', 'noopener');
      setStatus(win ? '已在新标签打开预览' : '请允许弹出窗口以预览', win ? 'ok' : 'error');
    });
  }

  copyBtn.addEventListener('click', function () {
    if (!current.ok) return;
    var copy = demo.copy || function () { return Promise.resolve(false); };
    copy(current.text).then(function (ok) {
      clearTimeout(resetTimer);
      if (ok) {
        copyBtn.setAttribute('data-state', 'ok');
        copyLabel.textContent = '已复制 ✓';
        setStatus('已复制到剪贴板', 'ok');
      } else {
        var range = document.createRange();
        range.selectNodeContents(codeEl);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        setStatus('复制失败：已选中代码，请按 Ctrl/⌘ + C', 'error');
      }
      resetTimer = setTimeout(resetCopy, 2200);
    });
  });

  tabsEl.addEventListener('keydown', function (e) {
    var tabs = [].slice.call(tabsEl.querySelectorAll('[role="tab"]'));
    var i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    var next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    var t = tabs[(next + tabs.length) % tabs.length];
    t.focus();
    t.click();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.code-trigger');
    if (btn) {
      if (btn === trigger) close(true); else open(btn);
      return;
    }
    if (e.target.closest('[data-pop-close]')) close(true);
  });
  document.addEventListener('pointerdown', function (e) {
    if (trigger && !pop.contains(e.target) && !e.target.closest('.code-trigger')) close(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && trigger) {
      e.preventDefault();
      close(true);
    }
  });
  document.addEventListener('focusin', function (e) {
    if (trigger && !pop.contains(e.target) && e.target !== trigger) close(false);
  });
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, { passive: true });
})();
