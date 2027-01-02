// The Brain on disk, inside the work folder, so it is the user's own: open it in any editor, back it up, put it on another PC.
//   brain/<module>/module.json          its topics and how far you are (renderer/brain-rules.js says what is in it)
//   brain/presets/                      presets the user brought (src/presets.js)
//   brain/HANDOFF.md, brain/context/    what the AI models tell each other (src/context.js)
//   brain/<module>/<topic>.md           the lesson            brain/<module>/<topic>.notes.md   your own notes on it
// Nothing is written before the user said that this folder is the one (home and use below).
// A .md file you put in a module's folder yourself becomes a topic. Every path goes through work.pathOf, so nothing outside the folder is touched.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { fileName } from './work.js';
import { editModule, ID, readLesson, readModule, readTopic, renamed, under } from '../renderer/brain-rules.js';

const TOP = 'brain', META = 'module.json', NOTES = '.notes.md', MAX = 400e3; // characters in one lesson or note
const hash = (s, n) => createHash('sha256').update(s).digest('hex').slice(0, n), isLesson = n => /\.md$/i.test(n) && !n.toLowerCase().endsWith(NOTES) && !n.startsWith('.');

// file = where the folders the user chose are kept
export function createBrain(work, file) {
  const homes = () => { try { const l = JSON.parse(readFileSync(file, 'utf8')).homes; return Array.isArray(l) ? l.filter(p => typeof p === 'string') : []; } catch { return []; } };
  const dirs = new Map(); // module id -> its folder's name
  const put = (rel, text) => { const p = work.pathOf(rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p + '.tmp', text); renameSync(p + '.tmp', p); };
  const get = rel => { const p = work.pathOf(rel); if (!existsSync(p)) return ''; if (statSync(p).size > MAX * 4) throw new Error(`${rel} is too big to be a lesson`); return readFileSync(p, 'utf8').slice(0, MAX); };
  const names = rel => { const p = work.pathOf(rel); return existsSync(p) ? readdirSync(p, { withFileTypes: true }) : []; };
  const notesFile = f => f.replace(/\.md$/i, '') + NOTES;

  function readDir(dir) {
    let raw; try { raw = JSON.parse(get(`${TOP}/${dir}/${META}`)); } catch { return null; }
    const m = readModule(raw); if (!m) return null;
    const files = names(`${TOP}/${dir}`).filter(f => f.isFile() && isLesson(f.name)).map(f => f.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), there = new Set(files), used = new Set(m.topics.map(t => t.file));
    for (const f of files) if (!used.has(f)) { const { title } = readLesson(get(`${TOP}/${dir}/${f}`)), t = readTopic({ id: 'f' + hash(f, 12), title: title || f.slice(0, -3), file: f }); if (t && !m.topics.some(x => x.id === t.id)) m.topics.push(t); }
    return { ...m, dir, topics: m.topics.map(t => ({ ...t, file: isLesson(t.file) && !/[\\/]/.test(t.file) ? t.file : '', has: there.has(t.file) })) };
  }
  // the modules in the open folder, oldest first. A folder without a module.json that can be read is left alone
  function list() {
    dirs.clear(); if (!work.root) return null; const out = [];
    for (const d of names(TOP)) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue; const m = readDir(d.name); if (!m) continue;
      if (dirs.has(m.id)) m.id = hash(d.name, 32); // a copied folder is a module of its own
      dirs.set(m.id, d.name); out.push(m);
    }
    return out.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
  }
  function find(id) {
    if (!dirs.has(id)) list(); const dir = dirs.get(id), m = dir && readDir(dir); if (!m) throw new Error('That module is not in the open folder'); m.id = id; return m;
  }
  const topicOf = (m, tid) => { const t = m.topics.find(t => t.id === tid); if (!t) throw new Error('That topic is not in the module any more'); return t; };
  const save = ({ dir, topics, ...m }) => put(`${TOP}/${dir}/${META}`, JSON.stringify({ ...m, topics: topics.map(({ has, ...t }) => t) }, null, 2) + '\n');
  // a new topic's file: 03 Free fall.md, in the order they were added
  function adding(m, list, up = '') { // x.kids = the ones under it, as in a preset
    const used = new Set(m.topics.map(t => t.file.toLowerCase()));
    for (const x of list) {
      const t = readTopic({ ...x, up, id: 't' + randomBytes(6).toString('hex') }); if (!t) continue;
      const base = `${String(m.topics.length + 1).padStart(2, '0')} ${fileName(t.title, 'topic').slice(0, 60).trim()}`; let n = 1, f; do f = `${base}${n > 1 ? ' ' + n : ''}.md`; while (used.has(f.toLowerCase()) && ++n); used.add(f.toLowerCase());
      m.topics.push({ ...t, file: f }); if (Array.isArray(x.kids) && x.kids.length) adding(m, x.kids, t.id);
    }
  }

  return {
    list,
    // the open work folder, and whether the Brain may write in it: the user chose it, or it has modules already
    home() { const root = work.root; return root ? { name: basename(root), path: root, ok: homes().includes(root) || !!list().length } : null; },
    use() { if (!work.root) throw new Error('No folder is open'); const l = homes(); if (!l.includes(work.root)) writeFileSync(file, JSON.stringify({ homes: [...l, work.root].slice(-50) })); },
    create(x) {
      const m = readModule({ ...x, id: ID.test(x?.id) ? x.id : randomBytes(16).toString('hex'), at: Date.now(), topics: [] }); if (!m) throw new Error('A module needs a name');
      const size = l => l.reduce((n, t) => n + 1 + (Array.isArray(t?.kids) ? size(t.kids) : 0), 0); if (!Array.isArray(x.topics) || size(x.topics) > 300) throw new Error('That is too many topics for one module');
      if (work.root && !this.home().ok) throw new Error('Choose the folder for your Brain first');
      if (!dirs.size) list(); if (dirs.has(m.id)) throw new Error('That module is already there');
      const base = fileName(m.name, 'module').replace(/^(context|presets)$/i, '$& module'); let n = 1, dir; do dir = base + (n > 1 ? ' ' + n : ''); while (existsSync(work.pathOf(`${TOP}/${dir}`)) && ++n);
      m.dir = dir; adding(m, x.topics); save(m); dirs.set(m.id, dir); return m.id;
    },
    // -> the ids of the new topics; up = the topic they grow out of
    add(id, topics, up = '') { const m = find(id), had = m.topics.length; if (up) topicOf(m, up); if (!Array.isArray(topics) || m.topics.length + topics.length > 300) throw new Error('That is too many topics for one module'); adding(m, topics, up); save(m); return m.topics.slice(had).map(t => t.id); },
    // names and places (editModule); folders and files keep their names. Branches from other subjects follow. -> moved
    edit(id, x) {
      const { m, moved } = editModule(find(id), x, list().filter(o => o.id !== id).map(o => o.name)); save(m);
      if (moved.length) for (const o of list()) { const l = o.topics.map(t => renamed(t.links.map(l => l.to), moved)); if (o.topics.some((t, i) => t.links.some((k, j) => k.to !== l[i][j]))) save({ ...o, topics: o.topics.map((t, i) => ({ ...t, links: t.links.map((k, j) => ({ ...k, to: l[i][j] })) })) }); }
      return moved;
    },
    // how far you are in a topic; its file and name stay
    mark(id, t) { const m = find(id), i = m.topics.indexOf(topicOf(m, t?.id)), { seen, known, due, step, runs, again } = t; m.topics[i] = { ...readTopic({ ...m.topics[i], seen, known, due, step, runs, again }), file: m.topics[i].file }; save(m); },
    // the topics of other subjects it goes with
    link(id, tid, links) { const m = find(id), t = topicOf(m, tid); t.links = readTopic({ ...t, links }).links; save(m); },
    read(id, tid) { const m = find(id), f = topicOf(m, tid).file; return f ? { lesson: get(`${TOP}/${m.dir}/${f}`), notes: get(`${TOP}/${m.dir}/${notesFile(f)}`), rel: `${TOP}/${m.dir}/${f}` } : { lesson: '', notes: '', rel: '' }; },
    write(id, tid, text) { const m = find(id), t = topicOf(m, tid); if (typeof text !== 'string' || text.length > MAX) throw new Error('That lesson is too long'); if (!t.file) throw new Error('That topic has no file'); put(`${TOP}/${m.dir}/${t.file}`, text); },
    note(id, tid, text) {
      const m = find(id), t = topicOf(m, tid); if (typeof text !== 'string' || text.length > MAX) throw new Error('Those notes are too long'); if (!t.file) throw new Error('That topic has no file');
      const rel = `${TOP}/${m.dir}/${notesFile(t.file)}`; if (text.trim()) return put(rel, text); const p = work.pathOf(rel); if (existsSync(p)) unlinkSync(p);
    },
    // topics from the recycle bin, in their old places; their files are back already
    putBack(id, topics) { const m = find(id); for (const x of topics) { const t = readTopic(x), i = m.topics.findIndex(y => y.id === x?.id || y.file && y.file === x?.file); if (!t) continue; if (i >= 0) m.topics.splice(i, 1); m.topics.push({ ...t, up: m.topics.some(y => y.id === t.up) ? t.up : '' }); } save(m); },
    // takes a topic with everything under it, or the whole module without tid, off the list; -> the files that are left, for the recycle bin
    drop(id, tid) {
      const m = find(id); if (!tid) { dirs.delete(id); return [work.pathOf(`${TOP}/${m.dir}`)]; }
      const gone = [topicOf(m, tid), ...under(m, tid)]; m.topics = m.topics.filter(t => !gone.includes(t)); save(m);
      return gone.filter(t => t.file).flatMap(t => [t.file, notesFile(t.file)]).map(f => work.pathOf(`${TOP}/${m.dir}/${f}`)).filter(existsSync);
    },
  };
}
