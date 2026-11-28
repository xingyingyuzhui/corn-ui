/* Opt-in sorting for a table with a single row of column headers. */
(function (Corn) {
  'use strict';
  if (!Corn || typeof document === 'undefined') return;

  Corn.define('table-sort', 'table[data-corn-sortable]', function (table) {
    if (!table.tHead || table.tHead.rows.length !== 1) return;
    var headers = Array.from(table.tHead.rows[0].cells).filter(function (cell) {
      return cell.hasAttribute('data-sort');
    });
    var collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

    function sortRows(header, ascending) {
      var numeric = header.dataset.sort === 'number';
      Array.from(table.tBodies).forEach(function (body) {
        var entries = Array.from(body.rows).map(function (row) {
          var cell = row.cells[header.cellIndex];
          var raw = cell ? (cell.dataset.sortValue !== undefined ? cell.dataset.sortValue : cell.textContent).trim() : '';
          var value = numeric ? Number(raw) : raw;
          return { row: row, value: value, missing: raw === '' || (numeric && !Number.isFinite(value)) };
        });
        entries.sort(function (left, right) {
          if (left.missing || right.missing) return Number(left.missing) - Number(right.missing);
          var result = numeric ? left.value - right.value : collator.compare(left.value, right.value);
          return ascending ? result : -result;
        });
        Corn.flip(body, function () {
          entries.forEach(function (entry, index) {
            var previous = body.rows[index];
            if (previous === entry.row) return;
            if (body.moveBefore) body.moveBefore(entry.row, previous);
            else body.insertBefore(entry.row, previous);
          });
        });
      });
    }

    function activate(event) {
      var header = event.currentTarget.parentElement;
      var ascending = header.getAttribute('aria-sort') !== 'ascending';
      sortRows(header, ascending);
      headers.forEach(function (cell) { cell.removeAttribute('aria-sort'); });
      header.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
    }

    var buttons = headers.map(function (header) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'corn-table-sort';
      while (header.firstChild) button.appendChild(header.firstChild);
      header.appendChild(button);
      button.addEventListener('click', activate);
      return button;
    });
    return function () {
      buttons.forEach(function (button) {
        button.removeEventListener('click', activate);
        button.replaceWith(...button.childNodes);
      });
    };
  });
})(typeof window !== 'undefined' ? window.Corn : null);
