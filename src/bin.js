// Blackbird's own recycle bin, in the data folder: bin/index.json says what is in it, bin/<id>/0, 1... are copies of the files it had.
// An item: { id, kind, title, at, data (what the page needs to put it back), files: [where each copy came from] }. Kept for 30 days.
// ponytail: a module is copied with everything in its folder; if big PDFs in there get slow, move them instead of copying
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const KEEP = 30 * 864e5;
const ID = /^[0-9a-f]{16}$/;

export function createBin(dir) {
  const index = join(dir, 'index.json');
  const read = () => { try { const l = JSON.parse(readFileSync(index, 'utf8')); return Array.isArray(l) ? l.filter(x => ID.test(x?.id) && Array.isArray(x.files)) : []; } catch { return []; } };
  const write = l => { mkdirSync(dir, { recursive: true }); writeFileSync(index + '.tmp', JSON.stringify(l)); renameSync(index + '.tmp', index); };
  const drop = ids => { const l = read(), gone = l.filter(x => ids.includes(x.id)); if (!gone.length) return; write(l.filter(x => !gone.includes(x))); for (const x of gone) rmSync(join(dir, x.id), { recursive: true, force: true }); };
  return {
    list: () => read().map(({ id, kind, title, at }) => ({ id, kind, title, at })).sort((a, b) => b.at - a.at),
    // call it before the thing itself is deleted
    put(items, now = Date.now()) {
      const l = read();
      for (const { kind, title, data = null, files = [] } of items) {
        const id = randomBytes(8).toString('hex'), from = files.filter(existsSync); from.forEach((p, i) => { mkdirSync(join(dir, id), { recursive: true }); cpSync(p, join(dir, id, String(i)), { recursive: true }); });
        l.push({ id, kind, title: String(title ?? '').slice(0, 300), at: now, data, files: from });
      }
      write(l);
    },
    // its files go back where they were; the item stays until drop(), so nothing is lost when the rest fails
    back(id) {
      const x = read().find(x => x.id === id); if (!x) throw new Error('That is not in the recycle bin any more');
      const there = x.files.find(existsSync); if (there) throw new Error(`There is a file in its place already: ${there}`);
      x.files.forEach((p, i) => { mkdirSync(dirname(p), { recursive: true }); cpSync(join(dir, id, String(i)), p, { recursive: true }); });
      return { kind: x.kind, title: x.title, data: x.data };
    },
    drop,
    tidy: (now = Date.now()) => drop(read().filter(x => now - x.at > KEEP).map(x => x.id)),
  };
}
