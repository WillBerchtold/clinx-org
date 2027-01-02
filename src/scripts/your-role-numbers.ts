// The reader's own health center on a role page, and the sums they ask for. The choice stays in the page's address so it follows them from job to job. Nothing is saved or sent.
import { wide } from '../lib/your-role-scale';
import { centersAddress, load, zipsAddress, type CentersFile, type ZipsFile } from '../lib/your-role-shared';
import type { ZipRow } from '../lib/your-role-zips';
import { aloneFrom, amountOf, barsOf, briefOf, caseOf, exact, gapOn, owedOn, resultsOf, worthOf, type Late } from './your-role-results';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', name = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; return e; };
const longDay = (t: number): string => { const d = new Date(t); return `${d.getUTCDate()} ${d.toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${d.getUTCFullYear()}`; };
const part = (name: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-nu-${name}]`);
const box = part('pick');
if (box) {
  const role = box.dataset.role!, st = box.dataset.st!, select = box.querySelector('select')!, name = part('name')!, where = part('where')!, record = part('record') as HTMLAnchorElement;
  const first = { name: name.textContent, where: where.textContent, record: record.textContent, href: record.getAttribute('href')! };
  // Where a health center's patients come from, in place of the state's list.
  const zips = document.querySelector<HTMLElement>('[data-zi]');
  let lists: Record<string, ZipRow[]> | null = null, file: CentersFile | null = null;
  const zipsFirst = [...(zips?.children ?? [])], zipsHead = document.querySelector<HTMLElement>('[data-zi-head]'), headFirst = zipsHead?.textContent ?? '';
  const drawZips = (key: string): void => {
    const rows = lists?.[key];
    if (!zips || !zipsHead) return;
    zipsHead.textContent = rows ? 'Where your patients live' : headFirst;
    if (!rows) { zips.replaceChildren(...zipsFirst); return; }
    const most = rows[0]![2];
    zips.replaceChildren(...rows.map(([zip, town, people, none, low]) => {
      const li = make('li'), name = make('span', town || '');
      name.prepend(make('b', zip));
      li.append(name, make('i', '', wide((people / most) * 100)), make('strong', people.toLocaleString('en-US')), make('small', [none === null ? '' : `${none}% of people there have no insurance`, low === null ? '' : `${low}% have a low income`].filter(Boolean).join('; ')));
      return li;
    }));
  };
  const draw = (key: string, { centers, state, rules }: CentersFile): void => {
    const c = centers.find((x) => x.k === key) ?? null;
    name.textContent = c ? c.n : first.name;
    where.textContent = c ? `${c.c}, in ${rules.year}` : first.where;
    record.textContent = c ? 'Its full record' : first.record;
    record.href = c ? `${first.href}${c.k.toLowerCase()}/` : first.href;
    part('results')!.replaceChildren(...resultsOf(role, c, state, rules).map((r) => { const li = make('li'); li.append(make('strong', r.big), make('span', r.say)); return li; }));
    part('bars')!.replaceChildren(...barsOf(c, state).filter((b) => b.here !== null).map((b) => {
      const li = make('li');
      li.append(make('span', b.name), make('i', '', wide(b.here! / 10)), make('b', `${Math.round(b.here! / 10)}%`));
      if (b.state !== null) li.append(make('small', `${rules.name} ${Math.round(b.state / 10)}%`));
      return li;
    }));
    part('bars')!.parentElement!.hidden = part('bars')!.childElementCount === 0;
    const brief = part('brief');
    if (brief) brief.textContent = (role === 'grants' ? caseOf : briefOf)(c, state, rules);
    drawZips(key);
    const here = new URL(location.href);
    if (c) here.searchParams.set('at', c.k); else here.searchParams.delete('at');
    history.replaceState(null, '', here);
    for (const a of document.querySelectorAll<HTMLAnchorElement>('#rb-jobs a, .rb-over')) a.search = c ? `?at=${c.k}` : '';
  };
  /** The state's file is asked for once a health center is picked. If it does not load, the page stays on the state and says so. */
  const show = async (key: string): Promise<boolean> => {
    try {
      [file, lists] = [file ?? await load<CentersFile>(centersAddress(st)), lists ?? (zips ? (await load<ZipsFile>(zipsAddress(st))).zips : null)];
    } catch { where.textContent = 'That center’s figures did not load. Pick it again.'; select.value = ''; return false; }
    if (select.value === key) draw(key, file);
    return true;
  };
  {
    box.hidden = false;
    const asked = new URLSearchParams(location.search).get('at') ?? '';
    if (asked && [...select.options].some((o) => o.value === asked)) { select.value = asked; void show(asked); }
    select.addEventListener('change', async () => { if (await show(select.value) && select.value) document.getElementById('numbers')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  }

  const fieldOf = (form: HTMLElement, field: string): HTMLInputElement | null => form.querySelector<HTMLInputElement>(`[name="${field}"]`);
  const tool = (name: string, answer: (typed: (field: string) => number | null, form: HTMLElement) => string | null): void => {
    const form = part(name);
    if (!form) return;
    form.hidden = false;
    const out = form.querySelector('output')!, was = out.textContent;
    form.addEventListener('input', () => { const said = answer((field) => amountOf(fieldOf(form, field)!.value), form); out.textContent = said ?? was; out.classList.toggle('has', said !== null); });
  };
  tool('gap', (typed) => { const rate = typed('rate'), paid = typed('paid'), visits = typed('visits'); return rate === null || paid === null || visits === null ? null : rate <= paid ? 'No gap: the plan paid your full rate.' : exact(gapOn(rate, paid, visits)); });
  tool('change', (typed, form) => { const rate = typed('rate'); return rate === null ? null : `${exact((rate * Number(form.dataset.percent)) / 100)} a visit`; });
  tool('worth', (typed) => { const paid = typed('paid'), cost = typed('cost'), fills = typed('fills'); return paid === null || cost === null || fills === null ? null : paid <= cost ? 'It costs you more than it brings in.' : `$${Math.round(worthOf(paid, cost, fills)).toLocaleString('en-US')} a year`; });
  tool('alone', (typed, form) => {
    const start = Date.parse(fieldOf(form, 'day')!.value), hours = fieldOf(form, 'hours') ? typed('hours') : 40;
    return Number.isNaN(start) || !hours || hours > 168 ? null : longDay(aloneFrom(start, Number(form.dataset.count), form.dataset.unit!, hours));
  });
  const copy = part('copy');
  if (copy) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(part('brief')!.textContent!); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select the words to copy'; }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
    });
  }
}

// What a late insurer owes, beside the payment clock.
const ask = document.querySelector<HTMLElement>('[data-ck-ask]'), owes = document.querySelector<HTMLElement>('[data-ck-owes]');
if (ask?.dataset.law && owes) {
  const law = JSON.parse(ask.dataset.law) as Late & { says: string; note: string };
  const amount = ask.querySelector<HTMLInputElement>('[data-ck-amount]'), day = ask.querySelector<HTMLInputElement>('[data-ck-start]')!;
  const days = (n: number): string => `${n.toLocaleString('en-US')} day${n === 1 ? '' : 's'}`;
  const tell = (): void => {
    const got = Date.parse(day.value), now = new Date(), sum = amount ? amountOf(amount.value) : null;
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    owes.hidden = Number.isNaN(got) || got > today;
    if (owes.hidden) return;
    const o = owedOn(sum, got, today, law);
    if (o.kind === 'before') owes.replaceChildren(make('strong', 'Older rule'), ` This rule covers claims from ${longDay(Date.parse(law.from!))}.`);
    else if (o.kind === 'early') owes.replaceChildren(make('strong', o.left === 0 ? 'Due today' : `${days(o.left)} left`), ' for the insurer to pay or deny.');
    else if (o.owes === null) owes.replaceChildren(make('strong', `${days(o.days)} late`), law.rate === null ? ` ${law.note}` : ' Type the claim amount to see the interest.');
    else owes.replaceChildren(make('strong', `About ${exact(o.owes)}`), ` in interest so far: ${days(o.days)} late, at ${law.says}, if no days are left out of the count.`);
  };
  for (const input of [amount, day]) input?.addEventListener('input', tell);
}
