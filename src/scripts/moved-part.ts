/**
 * Sends on an address of the Data page that names a part of the data dictionary, which has its own page.
 * Every part kept its address there: a file's section, a heading inside one, a table. An address whose part
 * is still on this page stays. With scripts off the address of a file's section lands on the row of this
 * page that links to it.
 */

export {};

const DICTIONARY = '/data/dictionary/';

function sendOn(): void {
  let id: string;
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return; // not a part of any page: #%E0%A4%A
  }
  if (id === '') return;
  const part = document.getElementById(id);
  if (part === null || part.matches('#data-dictionary li')) location.replace(DICTIONARY + location.hash);
}
window.addEventListener('hashchange', sendOn);
sendOn();
