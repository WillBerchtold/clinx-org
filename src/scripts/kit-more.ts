/**
 * The small progressive layer of the kit's reading parts.
 *
 * KCode: shows the Copy button (hidden in the markup) and copies the block's text. Without this
 * script the text is selected and copied by hand, as on any page.
 *
 * KMore and the passage of a KEntries entry: before printing, opens every disclosure so the paper holds what the page holds, and closes
 * the ones it opened afterwards.
 */

export {};

function copyButton(button: HTMLButtonElement): void {
  const figure = button.closest<HTMLElement>('[data-k-part="code"]');
  const code = figure?.querySelector('code');
  const said = figure?.querySelector<HTMLElement>('[data-k-copied]');
  if (!figure || !code || !navigator.clipboard) return;
  let timer = 0;
  button.addEventListener('click', () => {
    void navigator.clipboard.writeText(code.textContent ?? '').then(
      () => {
        button.textContent = 'Copied';
        if (said) said.textContent = 'Copied.';
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          button.textContent = 'Copy';
          if (said) said.textContent = '';
        }, 2400);
      },
      () => {
        if (said) said.textContent = 'Could not copy. Select the text and copy it.';
      },
    );
  });
  button.hidden = false;
}

const marked = document.documentElement;
if (!marked.hasAttribute('data-k-more')) {
  marked.setAttribute('data-k-more', '');
  document.querySelectorAll<HTMLButtonElement>('button[data-k-copy]').forEach(copyButton);

  let opened: HTMLDetailsElement[] = [];
  window.addEventListener('beforeprint', () => {
    opened = Array.from(document.querySelectorAll<HTMLDetailsElement>('details:is(.k-more, .k-entry-more):not([open])'));
    opened.forEach((d) => (d.open = true));
  });
  window.addEventListener('afterprint', () => {
    opened.forEach((d) => (d.open = false));
    opened = [];
  });
}
