/**
 * Opens the closed row that holds the part an address names (#table-5), then brings that part into view.
 * Many browsers do this on their own; this keeps a link into a closed table working in the others.
 */

export {};

function open(): void {
  const id = decodeURIComponent(location.hash.slice(1));
  const target = id === '' ? null : document.getElementById(id);
  const row = target?.closest('details');
  if (!target || !row || row.open) return;
  row.open = true;
  target.scrollIntoView();
}
window.addEventListener('hashchange', open);
open();
