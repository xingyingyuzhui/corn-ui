/* Dialog: openers, closers, animated close, drag-safe optional backdrop close. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;
  var m = Corn._modal('data-corn-dialog-open', 'data-corn-dialog-close');
  Corn.closeDialog = m.close;
  Corn.define('dialog-open', '[data-corn-dialog-open]', m.opener);
  Corn.define('dialog', 'dialog.corn-dialog', m.panel);
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
