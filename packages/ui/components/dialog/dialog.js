/* Dialog: openers, closers, animated close, drag-safe optional backdrop close. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  function animateClose(dialog, value) {
    if (!dialog.open || dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    Corn.afterAnimation(dialog, function () {
      dialog.removeAttribute('data-closing');
      dialog.close(value);
    });
  }
  Corn.closeDialog = animateClose;

  Corn.define('dialog-open', '[data-corn-dialog-open]', function (btn) {
    btn.setAttribute('aria-haspopup', 'dialog');
    function onClick() {
      var dialog = document.getElementById(btn.getAttribute('data-corn-dialog-open'));
      if (!dialog || typeof dialog.showModal !== 'function') {
        console.warn('[corn] dialog: target missing or <dialog> unsupported', btn);
        return;
      }
      if (!dialog.open) {
        dialog._cornOpener = btn; // engines that don't restore focus get help below
        dialog.showModal();
      }
    }
    btn.addEventListener('click', onClick);
    return function () { btn.removeEventListener('click', onClick); };
  });

  Corn.define('dialog', 'dialog.corn-dialog', function (dialog) {
    var downOnBackdrop = false;
    function onCancel(e) {
      e.preventDefault();
      animateClose(dialog, '');
    }
    function onPointerDown(e) {
      downOnBackdrop = e.target === dialog;
    }
    function onClick(e) {
      var closer = e.target.closest('[data-corn-dialog-close]');
      var fromBackdrop = downOnBackdrop;
      downOnBackdrop = false;
      if (closer) {
        animateClose(dialog, closer.value || closer.getAttribute('data-corn-dialog-close') || '');
      } else if (fromBackdrop && e.target === dialog && dialog.hasAttribute('data-backdrop-close')) {
        animateClose(dialog, '');
      }
    }
    function onClose() {
      downOnBackdrop = false;
      var opener = dialog._cornOpener;
      dialog._cornOpener = null;
      if (opener && opener.isConnected && !opener.disabled) opener.focus();
      Corn.emit(dialog, 'close', { value: dialog.returnValue });
    }
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('click', onClick);
    dialog.addEventListener('close', onClose);
    return function () {
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('click', onClick);
      dialog.removeEventListener('close', onClose);
    };
  });
})(typeof globalThis !== 'undefined' ? globalThis.Corn : typeof window !== 'undefined' ? window.Corn : null);
