// Ready maps for the Brain: one Markdown outline for each exam in presets/. How to write one is in presets/HANDOFF.md.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const GROUPS = ['TGAT', 'TPAT', 'A-Level', 'Other'], MOST = 250; // topics in one preset; a module holds 300, so there is room to grow
const NEED = ['name', 'name_th', 'group', 'source', 'checked'], FIELDS = [...NEED, 'code', 'exam', 'format'], LONG = { name: 80, name_th: 80, format: 300 }, BIG = 200e3;

// the id of a preset the user brought: my- and the name of its file, which may be in Thai
export const ownId = f => { const s = f.replace(/\.md$/i, '').toLowerCase(), a = s.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, ''); return ['my', a, a === s ? '' : createHash('sha256').update(s).digest('hex').slice(0, 8)].filter(Boolean).join('-'); };

// -> { id, name: { en, th }, group, code, exam, format, source, checked, count, parts: [{ title: { en, th }, n: '15-17', topics: [{ title: { en, th }, about, kids }] }] }. Throws every mistake with its line.
// own = the user's own file: only name is needed, and a title in one language is used for both
export function readPreset(id, text, own = false) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/), bad = [], oops = (i, s) => bad.push(`line ${i + 1}: ${s}`), meta = {}, parts = [], seen = { en: new Map(), th: new Map() }, end = lines.indexOf('---', 1); let open = [], count = 0;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 60) oops(0, 'the file name needs small letters, numbers and dashes');
  if (lines[0] !== '---' || end < 0) throw new Error('line 1: the file starts with the fields between two --- lines');
  for (let i = 1; i < end; i++) {
    const s = lines[i], k = s.slice(0, s.indexOf(':')).trim(), v = s.slice(s.indexOf(':') + 1).trim(); if (!s.trim()) continue;
    if (!FIELDS.includes(k)) oops(i, `"${k || s}" is not a field`); else if (v.length > (LONG[k] ?? 200)) oops(i, `${k} is longer than ${LONG[k] ?? 200}`); else meta[k] = v;
  }
  if (own) { meta.name_th ||= meta.name; meta.group ||= 'Other'; }
  for (const k of own ? ['name'] : NEED) if (!meta[k]) oops(0, `${k} is missing`);
  if (meta.group && !GROUPS.includes(meta.group)) oops(0, `group is one of ${GROUPS.join(', ')}`);
  if (meta.source && !/^https:\/\/\S+$/.test(meta.source)) oops(0, 'source is a link that starts with https://');
  if (meta.checked && !/^\d{4}-\d\d-\d\d$/.test(meta.checked)) oops(0, 'checked is a day like 2027-01-31');
  for (let i = end + 1; i < lines.length; i++) {
    const s = lines[i].trimEnd(), m = s.match(/^(?:(#)|( *)-) +(\S.*)$/); if (!s) continue;
    if (!m) { oops(i, 'a line starts with "# " for a part or "- " for a topic'); continue; }
    const [en, th = own ? en : '', more = '', ...rest] = m[3].split(' | ').map(x => x.trim()), title = { en, th }, most = m[1] ? 50 : 120; if (!en || !th) { oops(i, 'English and Thai are both needed: Tautology | สัจนิรันดร์'); continue; }
    if (rest.length) oops(i, 'there are more than 3 fields'); if (en.length > most || th.length > most) oops(i, `a title is longer than ${most}`); if (/ > |\|/.test(en + th)) oops(i, 'a title cannot have > or | in it');
    if (m[1]) { if (more && !/^\d+(-\d+)?$/.test(more)) oops(i, 'the number of questions is like 20 or 15-17'); parts.push({ title, n: more, topics: [] }); open = []; continue; }
    const deep = m[2].length / 2; if (!parts.length) { oops(i, 'a part ("# ") comes before the first topic'); parts.push({ title, n: '', topics: [] }); }
    if (!Number.isInteger(deep) || deep > open.length || deep > 2) { oops(i, 'two spaces for each level, 3 levels at most'); continue; }
    if (more.length > 300) oops(i, 'the note is longer than 300');
    for (const l of ['en', 'th']) { const k = title[l].toLowerCase(), had = seen[l].get(k); if (had !== undefined) oops(i, `"${title[l]}" is there twice (line ${had + 1})`); else seen[l].set(k, i); }
    const t = { title, about: more, kids: [] }; (deep ? open[deep - 1].kids : parts.at(-1).topics).push(t); open = [...open.slice(0, deep), t]; count++;
  }
  if (!count) oops(end, 'there are no topics'); if (count > MOST) oops(end, `${count} topics is more than ${MOST}`);
  if (bad.length) throw new Error([...new Set(bad)].join('\n'));
  const { name, name_th, group, code = '', exam = '', format = '', source = '', checked = '' } = meta;
  return { id, name: { en: name, th: name_th }, group, code, exam, format, source, checked, count, parts, own };
}

export function readFile(path, id, own = false) { if (statSync(path).size > BIG) throw new Error('line 1: the file is too big for a preset'); return readPreset(id, readFileSync(path, 'utf8'), own); }

// every preset in the folder, in the order of the exams, and what is wrong with the others
export function listPresets(dir, own = false) {
  const list = [], bad = [];
  for (const f of (existsSync(dir) ? readdirSync(dir) : []).filter(f => /\.md$/i.test(f) && f !== 'HANDOFF.md')) try { list.push({ ...readFile(join(dir, f), own ? ownId(f) : f.slice(0, -3), own), file: f }); } catch (e) { bad.push(...e.message.split('\n').map(s => `presets/${f} ${s}`)); }
  return { list: list.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || (+a.code || 0) - (+b.code || 0) || a.id.localeCompare(b.id)), bad };
}

// a module that came from it, in the other language: what brain.edit needs. Topics you renamed or added yourself stay as they are
export function presetIn(p, m, lang) {
  const l = lang === 'th' ? 'th' : 'en', all = l => { const one = (t, part) => [{ title: t.title, part }, ...t.kids.flatMap(k => one(k, ''))]; return presetModule(p, l).topics.flatMap(t => one(t, t.part)); }, to = all(l), from = all(l === 'th' ? 'en' : 'th'), at = new Map(from.map((t, i) => [t.title.toLowerCase(), i]));
  return { lang: l, ...(m.name === p.name[l === 'th' ? 'en' : 'th'] ? { name: p.name[l] } : {}), topics: m.topics.flatMap(t => { const i = at.get(t.title.toLowerCase()); return i === undefined ? [] : [{ id: t.id, title: to[i].title, ...(t.part && t.part === from[i].part ? { part: to[i].part } : {}) }]; }) };
}

// as a new module for brain.create, in the language of the app
export function presetModule(p, lang) {
  const l = lang === 'th' ? 'th' : 'en', topic = t => ({ title: t.title[l], about: t.about, kids: t.kids.map(topic) });
  return { name: p.name[l], src: null, lang: l, preset: { id: p.id, exam: p.exam, format: p.format }, topics: p.parts.flatMap(x => { const part = x.title[l] + (x.n ? ` · ${x.n} ${l === 'th' ? 'ข้อ' : 'questions'}` : ''); return x.topics.map(t => ({ ...topic(t), part })); }) };
}
