/**
 * Copying sample wording, and printing the guide. Each block marked data-copy holds one or more pieces of
 * text marked data-copy-text; its button copies them, numbered when there are several. The buttons are
 * hidden in the markup and shown here, so nothing is offered that cannot work. Without this script the
 * text is selected and copied by hand.
 */
export {};

if (navigator.clipboard) {
  document.querySelectorAll<HTMLElement>('[data-copy]').forEach((block) => {
    const button = block.querySelector<HTMLButtonElement>('[data-copy-button]');
    const said = block.querySelector<HTMLElement>('[data-copy-said]');
    const parts = Array.from(block.querySelectorAll('[data-copy-text]'), (p) => (p.textContent ?? '').trim());
    if (!button || parts.length === 0) return;
    const text = parts.length === 1 ? (parts[0] ?? '') : parts.map((p, i) => `${i + 1}. ${p}`).join('\n');
    let timer = 0;
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(text).then(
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
  });
}

const print = document.querySelector<HTMLButtonElement>('[data-print]');
if (print) {
  print.addEventListener('click', () => window.print());
  print.hidden = false;
}
