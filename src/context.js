// What every AI model knows about the work, as files in the brain folder, so whichever one answers next carries on where the last one stopped:
//   brain/HANDOFF.md            for everything: ## Working on, ## Decided, ## Next (and any other part you add)
//   brain/context/<name>.md     the same for one PDF, design, file, module or chat, and the topics it is about
// The lines between --- on top say what it belongs to and who wrote it last. Any other program, or an AI outside Blackbird, can read and change them.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileName } from './work.js';
import { dayOf, sortPlans } from '../renderer/plans.js';
import { stateOf } from '../renderer/brain-rules.js';
import { dueOf } from '../renderer/study.js';

const TOP = 'brain', DIR = `${TOP}/context`, HAND = `${TOP}/HANDOFF.md`, KINDS = new Set(['pdf', 'design', 'file', 'module', 'chat', 'calendar']);
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
export const fileKey = rel => createHash('sha256').update('file\0' + rel).digest('hex').slice(0, 32); // a file that is no PDF or design is known by its path

export function readMd(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), f = s.match(/^---\n([\s\S]*?)\n---(?:\n|$)/), meta = {};
  if (f) for (const l of f[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return { meta, text: (f ? s.slice(f[0].length) : s).trim() };
}
const makeMd = (meta, text) => `---\n${Object.entries(meta).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${text.trim()}\n`;

// HANDOFF.md in its parts. Each one can change without touching the others
export const PARTS = { working: 'Working on', decided: 'Decided', next: 'Next' };
export function readHandoff(text) {
  const out = { working: '', decided: '', next: '', rest: '' }, by = new Map(Object.entries(PARTS).map(([k, n]) => [n.toLowerCase(), k])); let at = 'rest';
  for (const l of String(text ?? '').split('\n')) { const h = l.match(/^##\s+(.+?)\s*$/); if (h) at = by.get(h[1].toLowerCase()) ?? 'rest'; if (h && at !== 'rest') continue; out[at] += l + '\n'; }
  for (const k in out) out[k] = out[k].trim(); return out;
}
// words in front of the first heading stay in front, so they never become part of the last one
export const writeHandoff = h => { const r = h.rest || '', i = r.search(/^## /m), lead = i < 0 ? r : r.slice(0, i), more = i < 0 ? '' : r.slice(i); return [lead.trim(), ...Object.entries(PARTS).map(([k, n]) => `## ${n}\n${h[k] || ''}`.trim()), more.trim()].filter(Boolean).join('\n\n'); };

// what the other parts of the app know, the same few lines for the AI in every chat: the Calendar, Exercises and the map
export function nowPage({ plans = [], sets = [], mods = [] }, at = new Date()) {
  const out = [`Today is ${at.toLocaleDateString('en-GB', { weekday: 'long' })} ${dayOf(at)}`], now = +at, names = l => l.slice(0, 6).map(t => line(t.title, 60)).join(', ') + (l.length > 6 ? ` and ${l.length - 6} more` : '');
  const coming = sortPlans(plans, at).coming.slice(0, 5); out.push(`Calendar: ${coming.map(({ p, day, left }) => `${line(p.title, 60)} on ${day}${p.time ? ' ' + p.time : ''} (${left ? `${left} day${left > 1 ? 's' : ''} left` : 'today'}${p.tasks?.length ? `, ${p.tasks.filter(t => t.done).length} of ${p.tasks.length} steps done` : ''})`).join('; ') || 'nothing planned'}`);
  const quiz = sets.filter(s => s.type === 'quiz' && s.runs.length).map(s => ({ s, r: s.runs.at(-1) })).sort((a, b) => (b.r.at ?? 0) - (a.r.at ?? 0))[0], due = dueOf(sets, now).length; out.push(`Exercises: ${due} card${due === 1 ? '' : 's'} to review${quiz ? `; last quiz "${line(quiz.s.title, 60)}", ${quiz.r.right} of ${quiz.r.total} right` : ''}`);
  for (const m of mods.slice(0, 12)) { const by = s => m.topics.filter(t => stateOf(t, now) === s), r = by('review'), e = by('exploring'), k = by('known'); out.push(`Map, ${line(m.name, 60)}: ${m.topics.length ? `${k.length + r.length} of ${m.topics.length} topics known` : 'no topics yet'}${e.length ? `; exploring ${names(e)}` : ''}${r.length ? `; to review ${names(r)}` : ''}`); }
  return out;
}

// most = the characters one of them may have: they go with every message
export function createContext(work, most) {
  const put = (rel, text) => { const p = work.pathOf(rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p + '.tmp', text); renameSync(p + '.tmp', p); };
  const get = rel => { const p = work.pathOf(rel); return existsSync(p) && statSync(p).size < 2e6 ? { ...readMd(readFileSync(p, 'utf8')), at: statSync(p).mtimeMs } : null; };
  function list() {
    if (!work.root || !existsSync(work.pathOf(DIR))) return []; const out = [], seen = new Set();
    for (const f of readdirSync(work.pathOf(DIR), { withFileTypes: true })) {
      if (!f.isFile() || !/\.md$/i.test(f.name) || f.name.startsWith('.')) continue; const x = get(`${DIR}/${f.name}`); if (!x) continue;
      const { meta } = x, file = line(meta.file, 400) || f.name.slice(0, -3), key = /^[0-9a-f]{8,64}$/i.test(meta.key) ? meta.key : fileKey(file); if (seen.has(key)) continue; seen.add(key);
      out.push({ key, file, name: file.split('/').pop(), kind: KINDS.has(meta.kind) ? meta.kind : 'file', topics: (meta.topics ?? '').split(';').map(s => s.trim()).filter(Boolean).slice(0, 40), by: line(meta.by, 80), text: x.text.slice(0, most), at: x.at, rel: `${DIR}/${f.name}` });
    }
    return out.sort((a, b) => b.at - a.at);
  }
  // a PDF that was changed has a new key: it is still the same file by its name
  const find = (key, file, kind) => { const l = list(); return l.find(x => x.key === key) ?? (kind === 'pdf' && file ? l.find(x => x.kind === 'pdf' && x.file === file) : undefined); };
  return {
    list, find,
    // only what is given changes: { file, kind, topics, text, by }
    set(key, { file, kind, topics, text, by }) {
      const was = find(key, file, kind), x = { file: was?.file ?? line(file, 400), kind: was?.kind ?? kind, topics: topics ?? was?.topics ?? [], text: text ?? was?.text ?? '', by: by ?? was?.by };
      if (!x.file) throw new Error('That file has no name'); if (typeof x.text !== 'string' || x.text.length > most) throw new Error(`A context can be at most ${most} characters: shorten it`);
      let rel = was?.rel; if (!rel) { const base = fileName(x.file.split('/').pop().replace(/\.(blackbird\.json|md)$/i, ''), 'file'); let n = 1; do rel = `${DIR}/${base}${n > 1 ? ' ' + n : ''}.md`; while (existsSync(work.pathOf(rel)) && ++n); }
      put(rel, makeMd({ file: x.file, kind: x.kind, key, topics: x.topics.map(t => line(t, 250).replace(/;/g, ',')).join('; '), by: line(x.by, 80) }, x.text));
    },
    pathOf: key => { const x = find(key); return x ? work.pathOf(x.rel) : null; },
    handoff: () => { const x = work.root ? get(HAND) : null; return x && { text: x.text.slice(0, most), by: line(x.meta.by, 80), at: x.at }; },
    setHandoff: (text, by) => put(HAND, makeMd({ by: line(by, 80) }, text)),
  };
}
