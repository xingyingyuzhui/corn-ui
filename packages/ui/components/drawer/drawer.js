/* Drawer: [data-corn-drawer-open], Corn.closeDrawer, drag-safe backdrop close. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var m = Corn._modal('data-corn-drawer-open', 'data-corn-drawer-close');
  Corn.closeDrawer = m.close;
  Corn.define('drawer-open', '[data-corn-drawer-open]', m.opener);
  Corn.define('drawer', 'dialog.corn-drawer', m.panel);
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
