// The Brain's rules: no page and no files, so check/brain.check.mjs can run them alone.
// A module is a folder in the work folder's brain/ with a module.json: { v, id, name, at, lang, src: { key, name } | null (its PDF), preset: { id, exam, format } when it came from presets/, topics }.
// A topic is { id, title, about, part, up (the topic it grew out of, or ''), file (its lesson, a Markdown file), seen, known, due, step, runs: [{ at, right, total }], again: [questions missed last], links: [{ to: "Math > Trigonometry", why }] (topics of other subjects it goes with) }.
export const PASS = 0.8, LEAST = 3; // only a quiz with this share right, and at least this many questions, makes a topic Known
const DAY = 864e5, BACK = [3, 7, 14, 30, 60]; // days until a Known topic is asked again, longer each time it is passed when due
export const STATES = { new: 'Unexplored', exploring: 'Exploring', review: 'Review', known: 'Known' };

const words = (v, most) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const when = v => Number.isFinite(v) && v > 0 ? v : null;
export const ID = /^[0-9a-f]{32}$/, TID = /^[\w-]{1,40}$/;
const plain = s => words(s, 200).toLowerCase();
const run = r => r && Number.isInteger(r.right) && Number.isInteger(r.total) && r.total > 0 && r.right >= 0 && r.right <= r.total ? { at: +r.at || 0, right: r.right, total: r.total } : null;

// module.json is the user's own file: whatever is in it comes out as a whole topic, or null
export function readTopic(t) {
  if (!t || typeof t !== 'object' || !TID.test(t.id) || !words(t.title, 120)) return null;
  return { id: t.id, title: words(t.title, 120), about: words(t.about, 300), part: words(t.part, 80), up: TID.test(t.up ?? '') ? t.up : '', file: typeof t.file === 'string' ? t.file : '',
    seen: when(t.seen), known: when(t.known), due: when(t.due), step: Math.min(BACK.length - 1, Math.max(0, Math.trunc(+t.step) || 0)), runs: (Array.isArray(t.runs) ? t.runs : []).map(run).filter(Boolean).slice(-30), again: (Array.isArray(t.again) ? t.again : []).filter(s => typeof s === 'string').map(s => words(s, 300)).slice(0, 20),
    links: (Array.isArray(t.links) ? t.links : []).map(l => ({ to: words(l?.to, 210), why: words(l?.why, 160) })).filter(l => / > ./.test(l.to)).slice(0, 4) };
}
export function readModule(m) {
  if (!m || typeof m !== 'object' || !ID.test(m.id) || !words(m.name, 80) || !Array.isArray(m.topics)) return null;
  const ids = new Set(), topics = m.topics.map(readTopic).filter(t => t && !ids.has(t.id) && (ids.has(t.up) || (t.up = '') === '') && ids.add(t.id)); // a topic grows out of an earlier one, so there is never a loop
  return { v: 1, id: m.id, name: words(m.name, 80), at: +m.at || 0, lang: m.lang === 'th' ? 'th' : 'en', src: m.src && /^[0-9a-f]{8,64}$/i.test(m.src.key) ? { key: m.src.key, name: words(m.src.name, 300) } : null, ...(/^[a-z0-9-]{1,60}$/.test(m.preset?.id ?? '') ? { preset: { id: m.preset.id, exam: words(m.preset.exam, 200), format: words(m.preset.format, 300) } } : {}), topics };
}

// the topics the AI suggests, or a list typed by hand: new ones only. A wrong value throws words the AI can act on
export function checkTopics(list, have = []) {
  if (!Array.isArray(list) || !list.length || list.length > 40) throw new Error('topics must be a list of 1 to 40');
  const was = new Set(have.map(t => plain(t.title))), out = [];
  list.forEach((x, i) => {
    const title = words(typeof x === 'string' ? x : x?.title, 120); if (!title) throw new Error(`topic ${i + 1}: title is missing`);
    if (was.has(plain(title))) return; was.add(plain(title)); out.push({ title, about: words(x?.about, 300), part: words(x?.part, 80) });
  });
  if (!out.length) throw new Error('The module already has all of these topics');
  return out;
}

// what the AI suggests from other subjects -> { found: topic id -> its links, unknown: topics that are not here }. own = the topic the chat is about
export function checkLinks(list, m, own = '') {
  if (!Array.isArray(list) || !list.length || list.length > 20) throw new Error('links must be a list of 1 to 20'); const found = new Map(), unknown = [];
  for (const x of list) {
    const title = words(x?.title, 120).replaceAll(' > ', ' '), subject = words(x?.subject, 80).replaceAll(' > ', ' '), from = words(x?.topic, 120), t = from ? m.topics.find(t => plain(t.title) === plain(from)) : m.topics.find(t => t.id === own);
    if (!title || !subject) throw new Error('each link needs a subject and a title'); if (plain(subject) === plain(m.name)) throw new Error(`${title}: links go to another subject than ${m.name}; use add_topics for this one`);
    if (!t) { unknown.push(from || title); continue; } const l = found.get(t.id) ?? [...t.links], to = `${subject} > ${title}`; if (l.length < 4 && !l.some(y => plain(y.to) === plain(to))) l.push({ to, why: words(x?.why, 160) }); found.set(t.id, l);
  }
  return { found, unknown };
}

export const stateOf = (t, now) => t.known ? t.due && t.due <= now ? 'review' : 'known' : t.seen || t.runs.length ? 'exploring' : 'new';
// a weak spot: the last quiz left questions missed, or was not passed. A clean pass, or ticking it by hand, clears it
export const isWeak = t => { const r = t.runs.at(-1); return t.again.length > 0 || !t.known && !!r && r.total >= LEAST && r.right / r.total < PASS; };
// a quiz on the topic is done. Passed = Known, and it comes back later; what was missed brings it back sooner. Not passed = Exploring again, and due now
export function score(t, { right, total, missed = [] }, now) {
  const runs = [...t.runs, { at: now, right, total }].slice(-30), again = missed.map(s => words(s, 300)).slice(0, 20), next = { ...t, seen: t.seen ?? now, runs, again };
  if (total < LEAST) return { ...next, ...(again.length ? { due: now } : {}) }; // too short to say anything about the whole topic
  if (right / total < PASS) return { ...next, known: null, step: 0, due: now };
  const step = !t.known ? 0 : t.due && t.due <= now ? Math.min(t.step + 1, BACK.length - 1) : t.step; // passing it twice in a row does not push it away
  return { ...next, known: now, step, due: now + (again.length ? 1 : BACK[step]) * DAY };
}
// ticked by hand on the map
export const setKnown = (t, now) => ({ ...t, seen: t.seen ?? now, known: now, due: now + BACK[0] * DAY, step: 0, again: [] });
export const startOver = t => ({ ...t, seen: null, known: null, due: null, step: 0, runs: [], again: [] });

// the topics under this one, all the way down
export const under = (m, id) => { const all = new Set([id]); for (const t of m.topics) if (all.has(t.up)) all.add(t.id); all.delete(id); return m.topics.filter(t => all.has(t.id)); };
// in the order of the map, each with how deep it is and how many are under it: [{ t, deep, kids }]
export function tree(m, up = '', deep = 0) { return m.topics.filter(t => t.up === up).flatMap(t => { const kids = tree(m, t.id, deep + 1); return [{ t, deep, kids: kids.length }, ...kids]; }); }

export const tally = (m, now) => { const n = { new: 0, exploring: 0, review: 0, known: 0 }; for (const t of m.topics) n[stateOf(t, now)]++; return n; };
// a module renamed, its topics renamed, moved under another one (up) or into another part: { name, topics: [{ id, title, part, up }] }, only what changes.
// taken = the names of the other modules. -> { m, moved: [[what it was called, what it is called now]] }, for what points at it in words
export function editModule(old, { name, lang, topics = [] }, taken = []) {
  const m = { ...old, topics: old.topics.map(t => ({ ...t })) }, clean = (v, n) => words(v, n).replaceAll(' > ', ' ');
  if (lang === 'en' || lang === 'th') m.lang = lang;
  if (name !== undefined) { m.name = clean(name, 80); if (!m.name) throw new Error('A module needs a name'); if (taken.some(n => plain(n) === plain(m.name))) throw new Error(`There is another module called ${m.name}`); }
  for (const x of topics) {
    const t = m.topics.find(t => t.id === x.id); if (!t) throw new Error('That topic is not in the module any more');
    if (x.title !== undefined) { t.title = clean(x.title, 120); if (!t.title) throw new Error('A topic needs a title'); }
    if (x.up !== undefined) { if (x.up && (!m.topics.some(y => y.id === x.up) || x.up === t.id || under(m, t.id).some(y => y.id === x.up))) throw new Error(`${t.title} cannot go under itself or a topic below it`); t.up = x.up; }
    if (x.part !== undefined) t.part = words(x.part, 80); if (t.up) t.part = '';
    m.topics = tree(m).map(x => x.t); // the one above always comes first
  }
  for (const x of topics) { const t = m.topics.find(t => t.id === x.id); if (x.title !== undefined && m.topics.some(y => y !== t && plain(y.title) === plain(t.title))) throw new Error(`The module has another topic called ${t.title}`); }
  return { m, moved: [[relOf(old), relOf(m)], ...old.topics.map(t => [relOf(old, t), relOf(m, m.topics.find(y => y.id === t.id))])].filter(([a, b]) => a !== b) };
}
// those names, in a list of places
export const renamed = (list, moved) => { const to = new Map(moved.map(([a, b]) => [plain(a), b])); return list.map(s => to.get(plain(s)) ?? s); };
// what to study now: [{ m, t }], the longest overdue first
export const reviewOf = (mods, now) => mods.flatMap(m => m.topics.filter(t => t.due && t.due <= now).map(t => ({ m, t }))).sort((a, b) => a.t.due - b.t.due);
// which topics a file is about, in words, so its context file can be read anywhere: "Physics M.5 > Wave speed", or only the module
export const relOf = (m, t) => t ? `${m.name} > ${t.title}` : m.name;
export const places = mods => new Map(mods.flatMap(m => [[plain(relOf(m)), { m, t: null }], ...m.topics.map(t => [plain(relOf(m, t)), { m, t }])]));
export const placeOf = (map, s) => map.get(plain(s)) ?? null;
// what the AI wrote, as places that are on the map. A bare topic is fine too -> { topics, unknown }
export function checkPlaces(list, mods) {
  if (!Array.isArray(list)) throw new Error('topics must be a list'); const map = places(mods), topics = new Set(), unknown = [];
  for (const x of list.slice(0, 40)) { const s = words(x, 250), p = placeOf(map, s) ?? [...map.values()].find(p => p.t && plain(p.t.title) === plain(s)); if (p) topics.add(relOf(p.m, p.t)); else if (s) unknown.push(s); }
  return { topics: [...topics], unknown };
}
// what the AI may know of a module: its topics and how well the user knows each. In a big one, like a preset, the topics nobody touched yet are only names under the one above
export const infoOf = (m, now) => {
  const ups = new Set(m.topics.map(t => t.up)), quiet = new Set(m.topics.length > 60 ? m.topics.filter(t => t.up && !ups.has(t.id) && !t.links.length && stateOf(t, now) === 'new') : []), names = id => m.topics.filter(t => t.up === id && quiet.has(t)).map(t => t.title);
  return { module: m.name, ...(m.src ? { pdf: m.src.name } : {}), ...(m.preset?.format ? { exam: `${m.preset.exam} ${m.preset.format}`.trim() } : {}), topics: m.topics.filter(t => !quiet.has(t)).map(t => ({ title: t.title, ...(t.part ? { part: t.part } : {}), ...(t.up ? { under: m.topics.find(x => x.id === t.up)?.title } : {}), state: STATES[stateOf(t, now)], ...(t.runs.length ? { lastQuiz: `${t.runs.at(-1).right} of ${t.runs.at(-1).total}` } : {}), ...(t.again.length ? { missed: t.again } : {}), ...(t.links.length ? { goesWith: t.links.map(l => l.to) } : {}), ...(names(t.id).length ? { unexploredUnder: names(t.id) } : {}) })) };
};

// a lesson file: the part between --- lines on top, then the words
export function readLesson(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), f = s.match(/^---\n([\s\S]*?)\n---(?:\n|$)/), meta = {};
  if (f) for (const l of f[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return { title: words(meta.title, 120), summary: words(meta.summary, 400), body: f ? s.slice(f[0].length).trim() : s.trim() };
}
export const LESSON_MAX = 60000;
export function makeLesson(title, { summary, text }) {
  const body = String(text ?? '').replace(/\r\n/g, '\n').trim(); if (body.length < 200) throw new Error('text is too short for a lesson');
  if (body.length > LESSON_MAX) throw new Error(`text can be at most ${LESSON_MAX} characters`); if (!/^## /m.test(body)) throw new Error('text needs ## headings');
  return `---\ntitle: ${words(title, 120)}\nsummary: ${words(summary, 400)}\n---\n\n${readLesson(body).body}\n`;
}
