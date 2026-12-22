// What is on the desk: splitting, joining, moving, turning, removing, undoing and naming.
import { describe, expect, it } from 'vitest';
import * as D from '../../src/scripts/fax-desk/desk';

/** A desk written short: "a0 a1 | b0" is two files to save, with pages of the opened files a and b. */
const say = (desk: D.Desk): string => desk.map((s) => s.pages.map((p) => `${p.file}${p.index}${p.turn ? `@${p.turn}` : ''}`).join(' ')).join(' | ');
const keys = (...pages: string[]) => new Set(pages.map((p) => D.pageKey(p[0]!, Number(p.slice(1)))));
const key = (page: string) => [...keys(page)][0]!;
function start(...files: [string, number][]): D.History {
  const history = new D.History();
  for (const [file, count] of files) history.addFile(file, count);
  return history;
}

describe('splitting and joining', () => {
  it('starts a new file at a page, and leaves the page that leads a file', () => {
    const one = start(['a', 5]).desk;
    const two = D.cutAt(one, key('a2'));
    expect(say(two)).toBe('a0 a1 | a2 a3 a4');
    expect(say(D.cutAt(two, key('a4')))).toBe('a0 a1 | a2 a3 | a4');
    expect(D.cutAt(two, key('a2'))).toEqual(two);
    expect(two.map((s) => s.name)).toEqual(['document-1', 'document-2']);
  });
  it('joins files in the order they stand', () => {
    const desk = start(['a', 2], ['b', 1], ['c', 2]).desk;
    expect(say(D.joinToAbove(desk, desk[1]!.id))).toBe('a0 a1 b0 | c0 c1');
    expect(say(D.joinAll(D.moveStack(desk, desk[2]!.id, -1)))).toBe('a0 a1 c0 c1 b0');
    expect(D.joinToAbove(desk, desk[0]!.id)).toBe(desk);
  });
});

describe('moving', () => {
  const desk = D.cutAt(start(['a', 5]).desk, key('a3'));
  it('moves one place at a time, and over the edge of a file into the one beside it', () => {
    expect(say(D.moveBy(desk, keys('a1'), 1))).toBe('a0 a2 a1 | a3 a4');
    expect(say(D.moveBy(desk, keys('a2'), 1))).toBe('a0 a1 | a2 a3 a4');
    expect(say(D.moveBy(desk, keys('a3'), -1))).toBe('a0 a1 a2 a3 | a4');
    expect(say(D.moveBy(desk, keys('a0'), -1))).toBe('a0 a1 a2 | a3 a4');
    expect(say(D.moveBy(desk, keys('a0', 'a1'), 1))).toBe('a2 a0 a1 | a3 a4');
    expect(say(D.moveBy(desk, keys('a3', 'a4'), -1))).toBe('a0 a1 a2 a3 a4');
  });
  it('drops pages where they are put, together and in order', () => {
    const [one, two] = [desk[0]!.id, desk[1]!.id];
    expect(say(D.moveTo(desk, keys('a4', 'a0'), one, key('a2')))).toBe('a1 a0 a4 a2 | a3');
    expect(say(D.moveTo(desk, keys('a1', 'a2'), one, key('a2')))).toBe('a0 a1 a2 | a3 a4');
    expect(say(D.moveTo(desk, keys('a0'), two, null))).toBe('a1 a2 | a3 a4 a0');
    expect(say(D.moveTo(desk, keys('a3', 'a4'), one, null))).toBe('a0 a1 a2 a3 a4');
    expect(say(D.moveToNew(desk, keys('a1', 'a4')))).toBe('a0 a2 | a3 | a1 a4');
    expect(say(D.moveToNew(desk, keys('a3', 'a4')))).toBe('a0 a1 a2 | a3 a4');
  });
  it('never loses or doubles a page, whatever is done', () => {
    let seed = 7;
    const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    let now: D.Desk = start(['a', 9], ['b', 4]).desk;
    const all = D.pagesOf(now).map((p) => p.key).sort();
    for (let i = 0; i < 3000; i++) {
      const pages = D.pagesOf(now);
      const some = new Set(pages.filter(() => next(3) === 0).map((p) => p.key));
      const one = pages[next(pages.length)]!.key;
      const stack = now[next(now.length)]!;
      now = [
        () => D.cutAt(now, one),
        () => D.joinToAbove(now, stack.id),
        () => D.moveBy(now, some, next(2) ? 1 : -1),
        () => D.moveTo(now, some, stack.id, next(4) ? stack.pages[next(stack.pages.length)]!.key : null),
        () => D.moveToNew(now, some),
        () => D.moveStack(now, stack.id, next(2) ? 1 : -1),
      ][next(6)]!();
      expect(D.pagesOf(now).map((p) => p.key).sort()).toEqual(all);
      expect(now.every((s) => s.pages.length > 0)).toBe(true);
      expect(new Set(now.map((s) => s.id)).size).toBe(now.length);
    }
  });
});

describe('turning, removing and undoing', () => {
  it('turns both ways and comes back round', () => {
    let desk = D.turn(start(['a', 2]).desk, keys('a1'), -90);
    expect(say(desk)).toBe('a0 a1@270');
    for (let i = 0; i < 3; i++) desk = D.turn(desk, keys('a1'), -90);
    expect(say(desk)).toBe('a0 a1');
  });
  it('drops a file when its last page goes, and undo brings it back with the name typed since', () => {
    const history = start(['a', 3]);
    history.take(D.cutAt(history.desk, key('a2')));
    history.take(D.remove(history.desk, keys('a2')));
    expect(say(history.desk)).toBe('a0 a1');
    history.rename(history.desk[0]!.id, 'Referral');
    history.undo();
    expect(say(history.desk)).toBe('a0 a1 | a2');
    expect(history.desk[0]!.name).toBe('Referral');
    history.redo();
    expect(say(history.desk)).toBe('a0 a1');
    expect(history.take(D.turn(history.desk, new Set(), 90))).toBe(false);
  });
  it('keeps a file opened later when earlier steps are undone, and forgets one taken off', () => {
    const history = start(['a', 2]);
    history.take(D.remove(history.desk, keys('a0')));
    history.addFile('b', 2);
    history.undo();
    expect(say(history.desk)).toBe('a0 a1 | b0 b1');
    expect(new Set(history.desk.map((s) => s.id)).size).toBe(2);
    history.dropFile('a');
    history.redo();
    expect(say(history.desk)).toBe('b0 b1');
    history.clear();
    expect([history.desk.length, history.canUndo, history.canRedo]).toEqual([0, false, false]);
  });
});

describe('names', () => {
  it('writes a name any system can save', () => {
    expect(D.safeName('Smith: labs 12/01.pdf', 'x')).toBe('Smith- labs 12-01');
    expect(D.safeName('  ..  ', 'document-4')).toBe('document-4');
    expect(D.safeName('CON', 'x')).toBe('CON-file');
    expect(D.safeName('José\u202egpj.exe', 'x')).toBe('Joségpj.exe');
    expect(D.safeName('a'.repeat(300), 'x')).toHaveLength(120);
  });
  it('numbers a name that comes twice', () => {
    let desk = start(['a', 1], ['b', 1], ['c', 1]).desk;
    for (const [i, name] of ['Referral', 'referral.pdf', ''].entries()) desk = D.rename(desk, desk[i]!.id, name);
    expect(D.fileNames(desk)).toEqual(['Referral.pdf', 'referral (2).pdf', 'document-3.pdf']);
  });
  it('says pages as a person would', () => {
    expect(D.sayPages([0])).toBe('1');
    expect(D.sayPages([4, 0, 1, 2])).toBe('1 to 3 and 5');
    expect(D.sayPages([0, 1])).toBe('1 and 2');
    expect(D.sayPages([0, 1, 5, 8])).toBe('1, 2, 6 and 9');
  });
});

describe('pages that share a picture', () => {
  const uses = [[1], [1, 2], [], [2]];
  it('names the other pages of the file that hold a part of the same picture', () => {
    expect([0, 1, 2, 3].map((i) => D.sharing(uses, i))).toEqual([[1], [0, 3], [], [1]]);
  });
  it('finds the files to save that hold only some of them', () => {
    const whole = start(['a', 4], ['b', 1]).desk;
    const all = new Map([['a', uses], ['b', [[]]]]);
    expect(D.parted(whole, all)).toEqual([]);
    expect(D.parted(D.cutAt(whole, key('a2')), all)).toEqual([0, 1]);
    expect(D.parted(D.cutAt(D.moveBy(whole, keys('a2'), 1), key('a2')), all)).toEqual([]);
    // Taking a page out leaves its half of the picture in the file that keeps the other.
    expect(D.parted(D.remove(whole, keys('a0')), all)).toEqual([0]);
  });
});
