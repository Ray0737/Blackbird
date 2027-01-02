// Quizzes and flashcards: no page, no files, so check/study.check.mjs can run it alone.
// A set is { id, type: 'quiz' | 'cards', title, at, from (the chat's key), src: { key, name } | null, items, runs: [{ at, right, total }] }.
// A quiz item is { id, q, choices?, answer, accept?, why, page? }; a card is { id, front, back, page?, src?, box, due }: box 0 to 5, due = when it comes back.
export const TUTOR_KEY = 'f11e5c4a'; // the key of the chats in Notebook that have no PDF, where a PDF has its hash
export const MISSED = 'missed';      // the one set that collects every quiz question you got wrong
const MIN = 6e4, DAY = 864e5, STEPS = [0, 1, 3, 7, 14, 30]; // days until a card in box n comes back
const line = (v, what, most) => { const s = String(v ?? '').trim(); if (!s || s.length > most) throw new Error(`${what} must be 1 to ${most} characters`); return s; };
const pageOf = p => Number.isInteger(p) && p > 0 ? { page: p } : {};
const list = (v, what, most) => { if (!Array.isArray(v) || !v.length || v.length > most) throw new Error(`${what} must be a list of 1 to ${most}`); return v; };
// small differences never make an answer wrong: capitals, spaces, a full stop at the end
const plain = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[“”"'‘’]/g, '').replace(/\s+/g, '').replace(/[.,;:!?]+$/, '');

// what the AI sends, as the items of a set; a wrong value throws words the AI can act on
export function checkQuiz(questions) {
  return list(questions, 'questions', 30).map((x, i) => {
    const n = `question ${i + 1}`, q = line(x?.q, `${n}: q`, 1000), answer = line(x.answer, `${n}: answer`, 600), why = String(x.why ?? '').trim().slice(0, 1000);
    if (!x.choices?.length) return { id: 'q' + (i + 1), q, answer, ...(Array.isArray(x.accept) && x.accept.length ? { accept: x.accept.map(String).slice(0, 10) } : {}), why, ...pageOf(x.page) };
    const choices = list(x.choices, `${n}: choices`, 6).map(c => line(c, `${n}: a choice`, 400));
    if (choices.length < 2 || new Set(choices).size !== choices.length) throw new Error(`${n}: give 2 to 6 different choices`);
    const near = choices.filter(c => plain(c) === plain(answer)), hit = choices.includes(answer) ? answer : near.length === 1 && near[0]; if (!hit) // 12 and "12" are two choices, so a near match counts only when it is the only one
       throw new Error(`${n}: answer must be one of its choices, word for word`);
    return { id: 'q' + (i + 1), q, choices, answer: hit, why, ...pageOf(x.page) };
  });
}
export const checkCards = (cards, now) => list(cards, 'cards', 100).map((x, i) => ({ id: 'c' + (i + 1), front: line(x?.front, `card ${i + 1}: front`, 600), back: line(x.back, `card ${i + 1}: back`, 1000), ...pageOf(x.page), box: 0, due: now }));
export const makeSet = (type, { title, questions, cards }, { id, from = null, src = null, now }) =>
  ({ id, type, title: line(title, 'title', 120), at: now, from, src, items: type === 'quiz' ? checkQuiz(questions) : checkCards(cards, now), runs: [] });
// a saved file's sets; one that cannot be used is left out
export const readSets = a => (Array.isArray(a) ? a : []).filter(s => s && typeof s.id === 'string' && ['quiz', 'cards'].includes(s.type) && typeof s.title === 'string' && Array.isArray(s.items)).map(s => ({ ...s, runs: Array.isArray(s.runs) ? s.runs : [] }));

// the last 5 runs of a quiz and the last 3 of a set of cards stay, and every saved one; the best score of those that go is remembered
export function keepRuns(s) {
  const most = s.type === 'quiz' ? 5 : 3, stay = new Set(s.runs.filter(r => !r.saved).slice(-most)), gone = s.runs.filter(r => !r.saved && !stay.has(r));
  if (gone.length) { s.best = Math.max(s.best ?? 0, ...gone.map(r => r.right)); s.runs = s.runs.filter(r => !gone.includes(r)); }
}

export const isRight = (item, given) => !!plain(given) && [item.answer, ...(item.accept ?? [])].some(a => plain(a) === plain(given));
// known = one box up, so it comes back later; forgotten = back to the first box, and again in ten minutes
export const mark = (card, knew, now) => { const box = knew ? Math.min(card.box + 1, STEPS.length - 1) : 0; return { ...card, box, due: now + (knew ? STEPS[box] * DAY : 10 * MIN) }; };
export const dueOf = (sets, now) => sets.filter(s => s.type === 'cards').flatMap(s => s.items.filter(c => c.due <= now).map(card => ({ set: s, card }))).sort((a, b) => a.card.due - b.card.due);
// the questions you got wrong, as cards in the Missed set (made the first time); a question missed again starts over
export function addMissed(sets, quiz, items, now) {
  let m = sets.find(s => s.id === MISSED); if (!m) sets.push(m = { id: MISSED, type: 'cards', title: 'Missed questions', at: now, from: null, src: null, items: [], runs: [] });
  for (const x of items) {
    const old = m.items.findIndex(c => c.front === x.q), card = { id: old >= 0 ? m.items[old].id : 'm' + now.toString(36) + x.id, front: x.q, back: x.answer + (x.why ? '\n\n' + x.why : ''), ...pageOf(x.page), ...(quiz.src ? { src: quiz.src } : {}), from: quiz.title, box: 0, due: now + 10 * MIN };
    if (old >= 0) m.items[old] = card; else m.items.push(card);
  }
  return m;
}

// ---- the weak topics in the AI notes: one "- " line each under their own heading, at most 20, newest last
const HEAD = '## Weak topics';
const split = text => { const t = String(text ?? ''), i = t.indexOf(HEAD); if (i < 0) return [t.trimEnd(), [], '']; const rest = t.slice(i + HEAD.length), j = rest.search(/\n#/); return [t.slice(0, i).trimEnd(), (j < 0 ? rest : rest.slice(0, j)).split('\n').map(l => l.trim()).filter(Boolean), j < 0 ? '' : rest.slice(j).trim()]; };
// notes the AI sent without that part: the old one is put back, so a rewrite never loses it
export const keepWeak = (was, now) => { const l = split(was)[1]; return !l.length || now.includes(HEAD) ? now : [now.trimEnd(), HEAD + '\n' + l.join('\n')].filter(Boolean).join('\n\n'); };
export function weakTopics(text, add = [], drop = []) {
  const one = s => '- ' + String(s).replace(/\s+/g, ' ').trim().slice(0, 140), [pre, lines, post] = split(text), off = new Set([...add, ...drop].map(one));
  const now = [...lines.filter(l => !off.has(l)), ...new Set(add.map(one))].slice(-20);
  return [pre, now.length ? HEAD + '\n' + now.join('\n') : '', post].filter(Boolean).join('\n\n');
}
