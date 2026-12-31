/**
 * The light and dark button in the header. Every page opens in light; dark is the reader's choice, kept in
 * this browser under one name (`clinx-theme`) and put back before the first paint by public/theme.js. Going
 * back to light removes it. The button is drawn only here, so a page with scripts off shows no dead button.
 * A drawing that holds its own colours listens for `clinx-theme` on the document.
 */

export {};

const KEY = 'clinx-theme';
const root = document.documentElement;
const button = document.querySelector<HTMLButtonElement>('[data-theme-switch]');
const isDark = (): boolean => root.dataset['theme'] === 'dark';

function show(dark: boolean): void {
  if (dark) root.dataset['theme'] = 'dark';
  else delete root.dataset['theme'];
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? '#14172e' : '#fbfbfe';
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content = dark ? 'dark' : 'light';
  button?.setAttribute('aria-pressed', String(dark));
  document.dispatchEvent(new Event(KEY));
}

if (button) {
  button.setAttribute('aria-pressed', String(isDark()));
  button.hidden = false;
  button.addEventListener('click', () => {
    const dark = !isDark();
    show(dark);
    try {
      if (dark) localStorage.setItem(KEY, 'dark');
      else localStorage.removeItem(KEY);
    } catch {
      // Storage is turned off: the choice lasts for this page.
    }
  });
  // The same choice in the reader's other open pages.
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) show(event.newValue === 'dark');
  });
}
