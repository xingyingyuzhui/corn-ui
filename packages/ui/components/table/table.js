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
      var groups = Array.from(table.tBodies).map(function (body) {
        var entries = Array.from(body.rows).map(function (row) {
          var cell = row.cells[header.cellIndex];
          var raw = cell ? (cell.dataset.sortValue !== undefined ? cell.dataset.sortValue : cell.textContent).trim() : '';
          var value = numeric ? Number(raw) : raw;
          return { row: row, value: value, missing: raw === '' || (numeric && !Number.isFinite(value)),
            fixed: !body.moveBefore && Boolean(row.querySelector('iframe')) };
        });
        var fixed = entries.filter(function (entry) { return entry.fixed; });
        entries.sort(function (left, right) {
          if (left.missing || right.missing) return Number(left.missing) - Number(right.missing);
          var result = numeric ? left.value - right.value : collator.compare(left.value, right.value);
          return ascending ? result : -result;
        });
        return { body: body, entries: entries, fixed: fixed };
      });
      // Legacy DOM moves reload embedded documents. Only move other rows around them.
      if (groups.some(function (group) {
        var next = 0;
        return group.entries.some(function (entry) { return entry.fixed && entry !== group.fixed[next++]; });
      })) return false;
      groups.forEach(function (group) {
        var body = group.body;
        Corn.flip(body, function () {
          if (group.fixed.length) {
            var next = null;
            group.entries.slice().reverse().forEach(function (entry) {
              if (!entry.fixed && entry.row.nextElementSibling !== next) body.insertBefore(entry.row, next);
              next = entry.row;
            });
            return;
          }
          group.entries.forEach(function (entry, index) {
            var previous = body.rows[index];
            if (previous === entry.row) return;
            if (body.moveBefore) body.moveBefore(entry.row, previous);
            else body.insertBefore(entry.row, previous);
          });
        });
      });
      return true;
    }

    function activate(event) {
      var header = event.currentTarget.parentElement;
      var ascending = header.getAttribute('aria-sort') !== 'ascending';
      if (!sortRows(header, ascending)) return;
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
