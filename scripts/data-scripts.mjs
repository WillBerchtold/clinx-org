// The script files of the site that are data: "export default" and one JSON value, so a file holds no code and can call
// nothing. Two kinds print the addresses of their sources, each at one exact path. scripts/check-dist.mjs refuses an
// outside address in any other script.

/** The JSON value of a file that is nothing but data, or null. */
function dataOf(js) {
  const body = /^export default (\{[^]*\});\n$/.exec(js);
  if (!body) return null;
  try { return JSON.parse(body[1]); } catch { return null; }
}

/** The data of a health center's Word draft, which prints the addresses of its sources. */
export const isDraftData = (name, js) => /^\/health-centers\/picture\/[0-9a-z]+\.draft\.js$/.test(name) && dataOf(js) !== null;

const ADDRESS = /[a-z][a-z0-9+.-]*:\/\//i;
/** Every address in the value is the whole https link of a law: the "href" of an item in a "laws" list. */
function onlyLawLinks(value, key = '', list = '') {
  if (typeof value === 'string') return !ADDRESS.test(value) || (key === 'href' && list === 'laws' && /^https:\/\/[^\s"'<>\\]+$/.test(value));
  if (Array.isArray(value)) return value.every((v) => onlyLawLinks(v, '', key));
  if (value && typeof value === 'object') return Object.entries(value).every(([k, v]) => !ADDRESS.test(k) && onlyLawLinks(v, k, list));
  return true;
}
/** One state's insurance rules for the patient pages (src/pages/data/patients/state-rules/), which link each law. */
export function isStateRulesData(name, js) {
  const value = /^\/data\/patients\/state-rules\/[a-z]{2}\.js$/.test(name) ? dataOf(js) : null;
  return value !== null && onlyLawLinks(value);
}
