// Everything Blackbird keeps, as one file to take to another PC: lines, chats, handwriting, plans, exercises, the AI's notes, designs, rules and settings.
// And the other way: wipeData() deletes all of it except the chats.
// Chats are in the file as a record only: an import leaves them out (their AI sessions live on the old PC) and keeps the chats that are here.
// Not in it: API keys (Windows encrypts them for this PC only), the PDFs themselves and the work folder (the user's own files).
// ponytail: one JSON text, so about 500 MB at most; upgrade = a zip, if someone's designs hold that many pictures
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const JSONS = /^(?:docs\/[0-9a-f]{8,64}|designs\/[0-9a-f]{32}|design-chats\/[0-9a-f]{32}|handwriting|plans|exercises)\.json$/; // the only names ever read or written here
const NOTE = /^notes\/(?:about|[0-9a-f]{8,64})\.md$/, LISTS = ['plans.json', 'exercises.json'];
const PREF = /^bb-(?!last$)[a-z-]{1,30}$/; // bb-last = the open tabs, which point at this PC's files
const prefsOf = p => Object.fromEntries(Object.entries(p ?? {}).filter(([k, v]) => PREF.test(k) && typeof v === 'string' && v.length < 1e6));

export function makeBackup(dir, { prefs, ai = {}, handwriting, version = '' } = {}) {
  const files = {}, take = rel => { const f = join(dir, rel); if (JSONS.test(rel) && existsSync(f)) files[rel] = readFileSync(f, 'utf8'); };
  for (const d of ['docs', 'designs', 'design-chats']) if (existsSync(join(dir, d))) readdirSync(join(dir, d)).forEach(n => take(`${d}/${n}`));
  const nd = join(dir, 'notes'); if (existsSync(nd)) for (const n of readdirSync(nd)) if (NOTE.test('notes/' + n)) files['notes/' + n] = readFileSync(join(nd, n), 'utf8');
  LISTS.forEach(take); take('handwriting.json'); if (handwriting) files['handwriting.json'] ??= handwriting; // one still read from Downloads
  const rules = join(dir, 'rules.md'); if (existsSync(rules)) files['rules.md'] = readFileSync(rules, 'utf8');
  return JSON.stringify({ app: 'blackbird', backup: 1, version, at: Date.now(), prefs: prefsOf(prefs), ai: { openaiBase: ai.openaiBase, openaiModels: ai.openaiModels }, files });
}

// the text of a backup -> its parts, or an error in plain words. Nothing is written yet
export function readBackup(text) {
  let b; try { b = JSON.parse(text); } catch {}
  if (b?.app !== 'blackbird' || !b.backup || typeof b.files !== 'object' || !b.files) throw new Error('That is not a Blackbird backup');
  if (b.backup !== 1) throw new Error('This backup is from a newer Blackbird. Update Blackbird first');
  for (const [rel, t] of Object.entries(b.files)) {
    if (typeof t !== 'string' || !(rel === 'rules.md' ? t.length <= 20000 : NOTE.test(rel) ? t.length <= 4000 : JSONS.test(rel))) throw new Error('This backup holds a file that does not belong in it');
    if (rel.endsWith('.md')) continue;
    let o; try { o = JSON.parse(t); } catch {}
    if (!o || typeof o !== 'object' || LISTS.includes(rel) !== Array.isArray(o)) throw new Error('This backup is damaged');
  }
  // chat history stays out: a record with only chats is dropped, one with lines or pages loses its chats
  const files = {};
  for (const [rel, t] of Object.entries(b.files)) {
    if (rel.startsWith('design-chats/')) continue;
    if (!/^(docs|designs)\//.test(rel)) { files[rel] = t; continue; }
    const { chats, cid, session, path, ...o } = JSON.parse(t); // path = where the PDF was on the old PC
    if (rel.startsWith('designs/') || o.lines?.length) files[rel] = JSON.stringify(o);
  }
  const n = d => Object.keys(files).filter(k => k.startsWith(d)).length;
  return { ai: b.ai, files, prefs: prefsOf(b.prefs), count: { at: +b.at || 0, docs: n('docs/'), designs: n('designs/'), plans: JSON.parse(files['plans.json'] ?? '[]').length, handwriting: 'handwriting.json' in files } };
}

// writes a read backup over what is here; files it does not have stay, and so do the chats
export function writeBackup(dir, b) {
  const put = (rel, t) => { const f = join(dir, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.tmp', t); renameSync(f + '.tmp', f); };
  for (const [rel, t] of Object.entries(b.files)) {
    let old = null; if (/^(docs|designs)\//.test(rel)) try { old = JSON.parse(readFileSync(join(dir, rel), 'utf8')); } catch {}
    put(rel, old?.chats ? JSON.stringify({ ...JSON.parse(t), chats: old.chats, cid: old.cid ?? null }) : t);
  }
}

// Settings, Delete my data: everything Blackbird keeps except the chats. The user's own files (PDFs, the work folder, exports) are not here, so they stay.
// A document keeps its chats, name and place; a design keeps its chats and name with no pages, so the chats still open
export function wipeData(dir) {
  const json = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } }, recent = [].concat(json(join(dir, 'recent.json')) ?? []);
  const each = (d, keep) => {
    if (existsSync(join(dir, d))) for (const n of readdirSync(join(dir, d))) {
      const f = join(dir, d, n), s = JSONS.test(`${d}/${n}`) ? json(f) : null;
      if (!s?.chats?.length) { rmSync(f, { force: true }); continue; }
      writeFileSync(f + '.tmp', JSON.stringify(keep(s, n.slice(0, -5)))); renameSync(f + '.tmp', f);
    }
  };
  each('docs', (s, key) => { const r = recent.find(r => r.key === key), name = s.name ?? r?.name, path = s.path ?? r?.path; return { lines: [], chats: s.chats, cid: s.cid ?? null, ...(name ? { name } : {}), ...(path ? { path } : {}) }; });
  each('designs', s => ({ name: s.name, format: s.format, pages: [], chats: s.chats, cid: s.cid ?? null, at: s.at }));
  rmSync(join(dir, 'notes'), { recursive: true, force: true });
  for (const n of readdirSync(dir)) if (/^(handwriting|plans|exercises|settings|ai|recent|work|before-import)\.json(\.tmp|\.\d+\.bad)?$|^rules\.md$/.test(n)) rmSync(join(dir, n), { force: true });
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ wiped: true })); // a handwriting export still in Downloads is not picked up again by itself
}
