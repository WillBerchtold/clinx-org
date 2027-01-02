// Names the last day once the patient gives the day of the letter. The page works without this file, and it saves and sends nothing.
const DAY = 864e5;
const say = (t: number): string => { const d = new Date(t); return `${d.toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
/** The same day so many months on, or the month's last day where it has no such day. */
const months = (from: number, n: number): number => {
  const d = new Date(from), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
};
for (const sheet of document.querySelectorAll<HTMLElement>('[data-due]')) {
  const part = (name: string): HTMLElement => sheet.querySelector<HTMLElement>(`[data-due-${name}]`)!;
  const input = part('ask').querySelector('input')!, figure = part('figure'), left = part('left');
  const was = figure.textContent!, count = Number(sheet.dataset.due), unit = sheet.dataset.unit;
  part('ask').hidden = false;
  input.addEventListener('input', () => {
    const from = Date.parse(input.value), now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    // A year half typed is no date yet, and a day still to come is a slip, so neither names a last day.
    const typed = from >= Date.UTC(2000, 0, 1), ahead = typed && from > today, known = typed && !ahead;
    left.hidden = !typed;
    left.classList.toggle('is-ahead', ahead);
    part('by').hidden = part('early').hidden = !known;
    if (ahead) { left.classList.remove('is-over'); left.querySelector('b')!.textContent = 'That date hasn’t come yet. Check the year'; }
    part('from').hidden = known;
    if (!known) { figure.textContent = was; return; }
    const end = unit === 'day' ? from + count * DAY : months(from, unit === 'month' ? count : count * 12);
    const days = Math.round((end - today) / DAY), all = Math.round((end - from) / DAY);
    figure.textContent = say(end);
    left.querySelector('i')!.style.width = `${Math.min(100, Math.max(0, ((all - days) / all) * 100))}%`;
    left.querySelector('b')!.textContent = days < 0 ? 'This day has passed. Ask today if you can still appeal' : days === 0 ? 'Today is the last day' : `${days} day${days === 1 ? '' : 's'} left`;
    left.classList.toggle('is-over', days < 0);
  });
}
