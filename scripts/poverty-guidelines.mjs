// The federal poverty guidelines that Sliding Fee reads: one file a year in src/data/poverty-guidelines/,
// each beside a saved copy of the notice it was typed from. This script holds every figure of a year's file
// to the words of that notice. `npm run check:data` runs it.
//
// To add a year, about the middle of January:
//   1. Find the notice "Annual Update of the HHS Poverty Guidelines" at govinfo.gov, in the Federal Register.
//      Save its text page and its PDF to an empty folder.
//   2. node scripts/poverty-guidelines.mjs --text <the saved text page> > src/data/poverty-guidelines/2027-notice.txt
//   3. Copy 2026.json to 2027.json and type the new year's figures, dates and addresses into it.
//   4. node scripts/poverty-guidelines.mjs
//      It names every figure, date or quotation that is not in the saved notice.
//   5. Build, then node scripts/claims-drift.mjs: it brings the page's claims table to the new figures, to be read.
// No code changes. The page takes the newest file, and offers both years while a clinic changes over.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GUIDELINES_DIR = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'src', 'data', 'poverty-guidelines');
/** The three tables, by the words the notice sets over each. */
const TABLES = { states: 'the 48 Contiguous States and the District of Columbia', alaska: 'Alaska', hawaii: 'Hawaii' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const comma = (n) => n.toLocaleString('en-US');
/** "2026-01-13" as the notice writes it: "January 13, 2026". */
const written = (day) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}, ${day.slice(0, 4)}`;

/**
 * The words of a Federal Register text page from govinfo.gov: its one <pre>, without tags. The part on whom to
 * ask names a person with a telephone number, and no figure rests on it, so the copy leaves it out and says so.
 */
export function noticeText(page) {
  const body = /<pre>([\s\S]*?)<\/pre>/i.exec(page);
  if (!body) throw new Error('the saved page has no <pre>: save the notice’s text page (its address ends in .htm)');
  const text = body[1].replace(/<[^>]*>/g, '').replace(/&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = text.replace(/\r/g, '').split('\n').map((line) => line.trimEnd()).join('\n').trim();
  const [from, to] = [lines.indexOf('FOR FURTHER INFORMATION CONTACT:'), lines.indexOf('SUPPLEMENTARY INFORMATION:')];
  if (from < 0 || to < from) throw new Error('the notice is not laid out as expected: read it, and leave out the part on whom to ask by hand');
  return `${lines.slice(0, from)}FOR FURTHER INFORMATION CONTACT: [Left out of this copy: names, telephone numbers and addresses.]\n\n${lines.slice(to)}\n`;
}

/** The notice as one run of words, with its quotation marks as the printed page has them and no page break in the middle. */
export function runOf(text) {
  return text.replace(/\[\[Page \d+\]\]/g, ' ').replaceAll('``', '“').replaceAll("''", '”').replace(/\s+/g, ' ');
}

/** One table of the notice: the figures for 1 to 8 people and the amount for each person more. */
export function tableIn(text, year, title) {
  const run = runOf(text);
  const start = run.indexOf(`${year} Poverty Guidelines for ${title} ---`);
  if (start < 0) return null;
  const end = /For families\/households with more than 8 persons, add \$([\d,]+) for each additional person\./.exec(run.slice(start));
  if (!end) return null;
  const rows = [...run.slice(start, start + end.index).matchAll(/ (\d+)\.{5,} *\$?([\d,]+)/g)];
  const number = (s) => Number(s.replaceAll(',', ''));
  return { people: rows.map((r) => Number(r[1])), figures: rows.map((r) => number(r[2])), more: number(end[1]) };
}

/** What is wrong with one year's file, held to the saved notice. Nothing wrong gives an empty list. */
export function yearProblems(year, notice) {
  const problems = [];
  const run = runOf(notice);
  const needs = (words, what) => {
    if (!run.includes(words)) problems.push(`${what} is not in the saved notice: ${words}`);
  };
  for (const [place, title] of Object.entries(TABLES)) {
    const said = tableIn(notice, year.year, title);
    const typed = year.places?.[place];
    if (!said || said.people.join() !== '1,2,3,4,5,6,7,8') {
      problems.push(`${place}: the saved notice has no ${year.year} table for 1 to 8 people`);
      continue;
    }
    if (typed?.figures?.length !== 8) problems.push(`${place}: the file needs 8 figures`);
    said.figures.forEach((figure, i) => {
      if (typed?.figures?.[i] !== figure) problems.push(`${place}, ${i + 1} in the family: the file says ${typed?.figures?.[i]}, the notice ${comma(figure)}`);
    });
    if (typed?.more !== said.more) problems.push(`${place}, each person more: the file says ${typed?.more}, the notice ${comma(said.more)}`);
  }
  for (const [place, table] of Object.entries(year.places ?? {})) {
    if (!(place in TABLES)) problems.push(`${place}: the notice has no such table`);
    // A family of 9 follows from the last figure of the table, so the figures must rise.
    if (!table.figures.every((figure, i) => i === 0 || figure > table.figures[i - 1])) problems.push(`${place}: a larger family has no larger figure`);
  }
  needs(`Effective Date: ${written(year.effective)}`, 'the effective date');
  needs(`, ${written(year.published)})]`, 'the day of publication');
  needs(`[FR Doc No: ${year.document}]`, 'the document number');
  const [volume, page] = year.citation.split(' FR ');
  needs(`[Federal Register Volume ${volume},`, 'the volume of the citation');
  if (!new RegExp(`\\[Pages? ${page}\\b`).test(run)) problems.push(`the page of the citation is not in the saved notice: ${page}`);
  for (const [name, words] of Object.entries(year.quotes)) needs(words, `the quotation "${name}"`);
  if (!year.url.includes(year.document) || !year.pdf.includes(year.document)) problems.push('an address does not name the document');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(year.checked) || year.checked < year.published) problems.push('the day it was checked is missing, or before the notice');
  return problems;
}

/** Every year in the folder, held to its notice and to the fingerprint of its saved copy. */
export function guidelineProblems(dir = GUIDELINES_DIR) {
  const names = readdirSync(dir);
  const years = names.filter((name) => /^\d{4}\.json$/.test(name)).sort();
  const problems = years.length === 0 ? ['no year in src/data/poverty-guidelines/'] : [];
  for (const name of years) {
    const year = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    const where = `src/data/poverty-guidelines/${name}`;
    if (`${year.year}.json` !== name) problems.push(`${where}: holds the year ${year.year}`);
    if (!names.includes(year.copy.file)) {
      problems.push(`${where}: its saved notice, ${year.copy.file}, is missing`);
      continue;
    }
    const notice = readFileSync(join(dir, year.copy.file));
    if (sha256(notice) !== year.copy.sha256) problems.push(`${where}: ${year.copy.file} is not the copy its hash was taken from (it is ${sha256(notice)})`);
    problems.push(...yearProblems(year, notice.toString('utf8')).map((p) => `${where}: ${p}`));
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--text');
  if (at > 0) process.stdout.write(noticeText(readFileSync(process.argv[at + 1], 'utf8')));
  else {
    const problems = guidelineProblems();
    for (const p of problems) console.error(`poverty-guidelines: ${p}`);
    if (problems.length > 0) process.exit(1);
    console.log('poverty-guidelines: every figure, date and quotation is in its saved notice.');
  }
}
