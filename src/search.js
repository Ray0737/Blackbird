// One search over everything in Blackbird: chats, plans, the Brain, exercises and the work folder. Only words, no page and no files of its own.
// -> [{ name, items: [{ kind, title, text (where the word is), ...what opens it }] }], only the groups that have something
// ponytail: reads every chat and lesson each time; fine for hundreds, upgrade = an index
const MOST = 30;
export function searchAll(word, { chats = [], plans = [], sets = [], mods = [], read = () => ({}), files = [], designs = [] }) {
  const w = String(word ?? '').replace(/\s+/g, ' ').trim().toLowerCase(); if (w.length < 2) return [];
  const has = s => String(s ?? '').toLowerCase().includes(w);
  const near = s => { const t = String(s).replace(/\s+/g, ' ').trim(), i = t.toLowerCase().indexOf(w), a = i < 40 ? 0 : t.indexOf(' ', i - 32) + 1, from = a > i || a <= 0 ? Math.max(0, i < 40 ? 0 : i - 20) : a; return (from ? '…' : '') + t.slice(from, from + 120) + (t.length > from + 120 ? '…' : ''); };
  // title first; else the first text that has it. null = not here
  const hit = (title, texts) => { const t = texts.find(has); return has(title) ? { title, text: t ? near(t) : '' } : t ? { title, text: near(t) } : null; };
  const all = (name, l, f) => ({ name, items: l.flatMap(x => f(x) ?? []).sort((a, b) => has(b.title) - has(a.title)).slice(0, MOST) });
  return [
    all('Chats', chats, ({ log, ...h }) => { const r = hit(h.title, [...log.filter(x => x.kind === 'you' || x.kind === 'text').map(x => x.text), ...h.files.map(f => f.name)]); return r && { kind: 'chat', ...r, chat: h }; }),
    all('Calendar', plans, p => { const r = hit(p.title, [p.note, ...(p.tasks ?? []).map(t => t.text)]); return r && { kind: 'plan', ...r, id: p.id, date: p.date }; }),
    all('Brain', mods, m => [...(has(m.name) ? [{ kind: 'topic', title: m.name, text: '', m: m.id, t: null }] : []), ...m.topics.flatMap(t => { const x = read(m.id, t.id), r = hit(t.title, [x.lesson, x.notes]); return r ? [{ kind: 'topic', ...r, text: r.text || m.name, m: m.id, t: t.id }] : []; })]),
    all('Exercises', sets, s => { const r = hit(s.title, s.items.flatMap(x => [x.q, x.front, x.back, x.why])); return r && { kind: 'set', ...r, id: s.id, type: s.type }; }),
    all('Files', [...designs.map(d => ({ kind: 'design', title: d.name, id: d.id })), ...files.filter(f => !f.rel.startsWith('brain/')).map(f => ({ kind: f.kind, title: f.title ?? f.rel.split('/').pop(), rel: f.rel, id: f.id }))], f => has(f.title) || has(f.rel) ? { ...f, text: f.rel ?? '' } : null),
  ].filter(g => g.items.length);
}
