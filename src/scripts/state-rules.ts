// The picked state's own rules, under the steps. Without this file the page links to the same rules on a page of their own.
import { joined, type RuleSet } from '../lib/patient-rule-sets';
import { load, rulesAddress, type RulesFile } from '../lib/your-role-shared';
import { telHref } from '../lib/patient-types';

const box = document.querySelector<HTMLElement>('[data-rules]'), select = document.querySelector<HTMLSelectElement>('#wh-state');
if (box && select) {
  const links = box.querySelector<HTMLElement>('[data-rules-links]')!, here = box.querySelector<HTMLElement>('[data-rules-here]')!;
  const make = (tag: string, text = '', name = ''): HTMLElement => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; return e; };
  const link = (href: string, text: string): HTMLElement => { const a = document.createElement('a'); a.href = href; a.textContent = text; return a; };
  const within = (tag: string, name: string, ...parts: (HTMLElement | string)[]): HTMLElement => { const e = make(tag, '', name); e.append(...parts); return e; };
  let drawn = '';
  const draw = async (): Promise<void> => {
    const st = select.value, reached = document.querySelector('#g1:checked') && document.querySelector('[data-own]:checked');
    if (!st || !reached || st === drawn) return;
    links.hidden = false; here.hidden = true; drawn = '';
    try {
      const { name, sets } = await load<RulesFile>(rulesAddress(st));
      if (select.value !== st) return;
      const r = joined(sets, box.dataset.rules!.split(' ') as RuleSet[], box.dataset.leaving === 'true');
      const form = links.querySelector<HTMLAnchorElement>(`[data-form="${st}"]`);
      const told = r.told.map((t) => {
        const h = make('h4');
        if (t.federal) h.append(make('b', 'Federal'), ' ');
        h.append(t.ask);
        return within('div', '', h, make('p', t.say), ...(t.more ? [make('p', t.more)] : []),
          ...(t.tel ?? []).map((c) => within('p', 'wh-ring', ...(c.who ? [make('span', c.who)] : []), link(telHref(c.n), c.n))),
          ...(t.form && form ? [within('p', '', link(form.href, 'Complain online'))] : []));
      });
      here.replaceChildren(make('h3', `${name}’s own rules`), make('p', 'If your employer pays claims itself, federal rules apply. Ask your benefits office which kind you have.', 'wh-own-who'), within('div', 'wh-told', ...told),
        ...(r.later.length > 0 ? [within('div', 'wh-next', make('h4', 'Dates to know'), ...r.later.map((x) => make('p', x)))] : []),
        within('details', 'wh-more', make('summary', 'The laws behind this'), within('ul', 'wh-cites', ...r.laws.map((l) => within('li', '', l.href ? link(l.href, l.cite) : l.cite)))));
      links.hidden = true; here.hidden = false; drawn = st;
    } catch { /* The link stays. */ }
  };
  document.querySelector('.wh-ask')!.addEventListener('change', () => { void draw(); });
  void draw();
}
