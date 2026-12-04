/**
 * A dollar figure as its source filed it ("28,553,467" -> "$28,553,467", "$181,432,809.78" unchanged): the
 * dollar sign and the commas between thousands are the page's, no decimals are added, and a figure filed
 * with more than two decimals is rounded to two, half up, on its digits. Anything that is not a plain
 * figure ("$812.9M", words) is returned as filed.
 */
export function filedUsd(raw: string): string {
  const m = /^(-?)\$?(-?)(\d[\d,]*)(?:\.(\d+))?$/.exec(raw.trim());
  if (!m) return raw;
  let whole = m[3]!.replaceAll(',', '');
  let decimals = m[4];
  if (decimals !== undefined && decimals.length > 2) {
    const scaled = BigInt(whole + decimals.slice(0, 2)) + (decimals.charCodeAt(2) >= 53 ? 1n : 0n);
    const digits = scaled.toString().padStart(3, '0');
    whole = digits.slice(0, -2);
    decimals = digits.slice(-2);
  }
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${m[1] || m[2] ? '-' : ''}$${grouped}${decimals === undefined ? '' : `.${decimals}`}`;
}
