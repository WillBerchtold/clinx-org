// Runs before the page is drawn. Light is the default; a reader's choice of dark is kept in this browser only.
try {
  if (localStorage.getItem('clinx-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('meta[name="theme-color"]').content = '#14172e';
    document.querySelector('meta[name="color-scheme"]').content = 'dark';
  }
} catch {
  // Storage is turned off: the page stays light.
}
