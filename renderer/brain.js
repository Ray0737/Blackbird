// The Brain: modules you choose, each a list of topics marked Unexplored, Exploring, Review or Known. Opening a topic has the AI write its lesson,
// beside your own notes and its tutor; only a passed quiz makes it Known. Everything is files in the work folder (src/brain.js); the rules are in brain-rules.js.
import { ask, icon, menu, toast } from './ui.js';
import { createProgress } from './notes.js';
import { lessonHTML } from './lesson.js';
import { checkTopics, infoOf, makeLesson, nextOf, readLesson, reviewOf, score, startOver, stateOf, STATES, tally } from './brain-rules.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const why = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), bad = e => toast(why(e), true);
const LAST = 'bb-brain', lang = () => document.documentElement.lang === 'th' ? 'th' : 'en';
const day = at => new Date(at).toLocaleDateString(lang() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
const dot = s => `<i class="bdot ${s}" title="${STATES[s]}"></i>`;
// what is sent to the tutor for you, in the language of the module
const ASKS = {
  en: { topics: n => `Suggest topics for ${n}`, more: n => `Suggest more topics for ${n}`, lesson: t => `Write the lesson: ${t}`, quiz: t => `Quiz me on ${t}`, cards: t => `Make flashcards on ${t}` },
  th: { topics: n => `แนะนำหัวข้อสำหรับ ${n}`, more: n => `แนะนำหัวข้อเพิ่มสำหรับ ${n}`, lesson: t => `เขียนบทเรียน: ${t}`, quiz: t => `ออกข้อสอบเรื่อง ${t}`, cards: t => `ทำแฟลชการ์ดเรื่อง ${t}` },
};

// main = the view, side = its list in the sidebar, notesBox = your notes, in the chat's column. chats = its own notebook.js.
// pickPdf() -> { key, name } | null. openFolder() opens a work folder. onLayout() after another page is shown. nameOf(key): see createProgress
export function createBrainView({ main, side, notesBox, chats, pickPdf, openFolder, onLayout, nameOf }) {
  let mods = null, on = false, at = { m: null, t: null }, text = { lesson: '', notes: '', rel: '' }; // at = what is on screen: nothing (home), a module, or a topic of it
  let draft = null; // a module that is not made yet: { id, name, src, lang }
  let picks = null; // topics the AI suggested, waiting for you: { m, topics: [{ title, about, part, on }] }
  const now = () => Date.now(), modOf = id => mods?.find(m => m.id === id) ?? null, here = () => modOf(at.m), topic = () => here()?.topics.find(t => t.id === at.t) ?? null;
  const last = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch { return null; } };
  const askOf = m => ASKS[m.lang] ?? ASKS.en;

  main.innerHTML = '<div class="mbar bbar"></div><div class="cal brain"><div class="bpage"></div><section class="prog"></section></div>';
  const bar = main.querySelector('.bbar'), view = main.querySelector('.cal'), page = main.querySelector('.bpage'), prog = main.querySelector('.prog');
  const progress = createProgress(prog, key => { const m = modOf(key); return m ? { name: m.name } : nameOf(key); });

  // ---- reading the folder: at the start, when it changes on disk, and after every change made here
  let reading = null;
  async function load() { const l = await bb.brain(); mods = l; if (at.m && !here() && at.m !== draft?.id) at = { m: null, t: null }; else if (at.t && !topic()) at.t = null; return l; }
  async function reload() { // another program may have changed the files: the lesson on screen is read again, your notes only when you are not in them
    if (!on) { mods = null; return; }
    await (reading ??= (async () => { const was = JSON.stringify([mods, text.lesson, at]); await load(); if (at.t) { const x = await bb.brainRead(at.m, at.t).catch(() => null); if (x) { text = { ...x, notes: text.notes }; if (!noteT && document.activeElement !== noteBox) noteBox.value = text.notes = x.notes; } } if (was !== JSON.stringify([mods, text.lesson, at])) paint(); else paintSide(); })().finally(() => { reading = null; }));
  }

  // ---- going somewhere
  async function home() { await saveNote(); at = { m: null, t: null }; picks = null; draft = null; await load(); paint(true); }
  async function chatOn(b, files) { const id = chats.newest(b); if (id && await chats.pick(id)) return; const c = chats.now; if (c && !c.log.length && c.brain?.m === b.m && c.brain?.t === b.t) return; await chats.fresh(files, null, b); }
  const filesOf = m => m.src ? [{ kind: 'pdf', key: m.src.key, name: m.src.name }] : [];
  async function openModule(id) { await saveNote(); if (!modOf(id)) await load(); const m = modOf(id); if (!m) return home(); at = { m: id, t: null }; if (picks?.m !== id) picks = null; draft = null; await chatOn({ m: id, t: null }, filesOf(m)); paint(true); }
  // opening an unexplored topic starts it: with no lesson yet, the tutor writes one
  async function openTopic(id, tid, write = true) {
    await saveNote(); if (!modOf(id)) await load(); const m = modOf(id), t = m?.topics.find(t => t.id === tid); if (!t) return m ? openModule(id) : home();
    at = { m: id, t: tid }; draft = null; text = await bb.brainRead(id, tid).catch(e => { bad(e); return { lesson: '', notes: '', rel: '' }; }); if (at.t !== tid) return;
    noteBox.value = text.notes; noteSaid.textContent = ''; localStorage.setItem(LAST, JSON.stringify(at));
    if (!t.seen) await mark(id, { ...t, seen: now() });
    await chatOn({ m: id, t: tid }, filesOf(m)); paint(true);
    if (write && !t.has && !readLesson(text.lesson).body) writeLesson();
  }
  const mark = async (id, t) => { const m = modOf(id), i = m?.topics.findIndex(x => x.id === t.id) ?? -1; if (i < 0) return; m.topics[i] = t; try { await bb.brainMark(id, t); } catch (e) { bad(e); } };
  const say = s => { const c = chats.now; if (!c) return false; if (!c.ui.say(s)) { toast('The AI is still answering. Try again when it is done.'); return false; } paint(); return true; };
  const writeLesson = () => say(askOf(here()).lesson(topic().title));
  const busy = () => !!chats.now?.turn;

  // ---- a new module: a name or a PDF, the AI's topics, then only the ones you keep
  async function begin(name, src = null) {
    name = name.replace(/\s+/g, ' ').trim().slice(0, 80); if (!name) return;
    draft = { id: chats.newId(), name, src, lang: lang(), topics: [] }; picks = null; at = { m: draft.id, t: null };
    await chats.fresh(filesOf(draft), null, { m: draft.id, t: null }); paint(true); say(askOf(draft).topics(name));
  }
  async function keep() { // the ticked topics go into the module
    const list = picks.topics.filter(t => t.on).map(({ on, ...t }) => t), { m } = picks; if (!list.length) return;
    try { if (draft?.id === m) await bb.brainNew({ ...draft, topics: list }); else await bb.brainAdd(m, list); } catch (e) { return bad(e); }
    picks = null; draft = null; await load(); paint(true);
  }

  // ---- painting
  const crumbs = (...l) => l.map(([t, go, own], i) => `${i ? icon('next', 'bsep') : ''}${go ? `<button type="button" class="bcr" data-b="${go}"><span${own ? '' : ' class="pt"'}>${esc(t)}</span></button>` : `<b${own ? '' : ' class="pt"'}>${esc(t)}</b>`}`).join('');
  const strip = m => `<span class="bstrip" aria-hidden="true">${m.topics.slice(0, 60).map(t => `<i class="bdot ${stateOf(t, now())}"></i>`).join('')}</span>`;
  const infoRow = t => { const s = stateOf(t, now()), r = t.runs.at(-1); return [`<span>${STATES[s]}</span>`, r ? `<span>Last quiz ${r.right} of ${r.total}</span>` : '', s === 'known' && t.due ? `<span>Review on ${day(t.due)}</span>` : ''].filter(Boolean).join(''); };
  const row = (m, t, more = '') => `<button type="button" class="brow" data-b="topic" data-m="${m.id}" data-t="${esc(t.id)}">${dot(stateOf(t, now()))}<span class="pb"><span class="pt">${esc(t.title)}</span>${t.about && !more ? `<small class="pt">${esc(t.about)}</small>` : ''}</span><small class="binfo">${more || infoRow(t)}</small></button>`;

  function homeHTML() {
    if (!mods) return `<div class="cdown"><h1>Your Brain lives in your work folder</h1><p>Pick a folder first. Each module becomes a folder in it, and each lesson a file you can open anywhere.</p></div><button type="button" class="btn primary" data-b="folder">${icon('open')}Open a folder</button>`;
    const go = nextOf(mods, last(), now()), due = reviewOf(mods, now()).filter(x => x.t !== go?.t);
    return `${mods.length ? '' : '<div class="cdown"><h1>What do you want to know?</h1><p>Add a module. You pick its topics, and the AI writes a short lesson when you open one.</p></div>'}
      ${go ? `<button type="button" class="bgo" data-b="topic" data-m="${go.m.id}" data-t="${esc(go.t.id)}"><span><small>${go.t.seen ? 'Continue' : 'Start with'}</small><span class="pt">${esc(go.t.title)}</span><small class="pt">${esc(go.m.name)}</small></span>${icon('arrow')}</button>` : ''}
      ${due.length ? `<h2>Review today</h2>${due.slice(0, 8).map(({ m, t }) => row(m, t, `<span class="pt">${esc(m.name)}</span>`)).join('')}` : ''}
      ${mods.length ? `<h2>Modules</h2><div class="bmods">${mods.map(m => { const n = tally(m, now()); return `<button type="button" class="bmod" data-b="module" data-m="${m.id}"><span class="pt">${esc(m.name)}</span>${strip(m)}<small>${`${n.known + n.review} of ${m.topics.length} known`}</small></button>`; }).join('')}</div>
      <div class="legend blegend">${Object.entries(STATES).map(([k, n]) => `<span><i class="bdot ${k}"></i><span>${n}</span></span>`).join('')}</div><h2>Add a module</h2>` : ''}
      <form class="badd"><input maxlength="80" placeholder="e.g. Physics M.5, Python, Linear algebra" aria-label="What you want to learn" autocomplete="off" spellcheck="false"><button class="btn primary">Suggest topics</button></form>
      <p class="bsub"><span>Or start from</span> <button type="button" class="link" data-b="pdf">a PDF</button> <span>or</span> <button type="button" class="link" data-b="coder">your Coder chapters</button></p>`;
  }
  const parts = (list, draw) => { let part = null; return list.map((t, i) => { const head = (t.part || '') !== part && (t.part || part) ? `<h2 class="pt">${esc(t.part || '…')}</h2>` : ''; part = t.part || ''; return head + draw(t, i); }).join(''); };
  function picksHTML() {
    const n = picks.topics.filter(t => t.on).length;
    return `<div class="cdown"><h1>Which topics do you want?</h1><p>Untick what you do not need. Ask in the chat for other ones.</p></div><div class="bpicks">${parts(picks.topics, (t, i) => `<label class="task bpick"><input type="checkbox" data-pick="${i}"${t.on ? ' checked' : ''}><span class="pb"><span class="pt">${esc(t.title)}</span>${t.about ? `<small class="pt">${esc(t.about)}</small>` : ''}</span></label>`)}</div>
      <form class="badd bown"><input maxlength="120" placeholder="Add a topic of your own" aria-label="Add a topic of your own" autocomplete="off"><button class="btn">Add</button></form>
      <div class="row bfoot"><button type="button" class="btn primary" data-b="keep"${n ? '' : ' disabled'}>${draft ? 'Make the module' : 'Add to the module'}</button><button type="button" class="btn ghost" data-b="nokeep">Cancel</button><span class="pn">${n} of ${picks.topics.length} picked</span></div>`;
  }
  function moduleHTML(m) {
    const n = tally(m, now());
    return `<div class="cdown"><h1 class="pt">${esc(m.name)}</h1><p><span>${`${n.known + n.review} of ${m.topics.length} known`}</span>${m.src ? ` · <span class="pt">${esc(m.src.name)}</span>` : m.coder ? ' · <span>From your Coder chapters</span>' : ''}</p></div>${strip(m)}<div class="blist">${parts(m.topics, t => row(m, t))}</div>
      ${m.topics.length ? '' : '<p class="bsub">No topics yet.</p>'}<div class="row bfoot"><button type="button" class="btn" data-b="more">${icon('spark')}Suggest more topics</button></div>`;
  }
  function topicHTML(m, t) {
    const s = stateOf(t, now()), l = readLesson(text.lesson), i = m.topics.indexOf(t), nx = m.topics[i + 1];
    const from = m.src ? 'Written by AI from your PDF. Boxes marked as not from it may need a check.' : t.url ? '' : 'Written by AI with no source, so check anything important. You can edit the file.';
    return `<article class="blesson"><h1 class="pt">${esc(t.title)}</h1>${l.summary ? `<p class="bsum pt">${esc(l.summary)}</p>` : ''}<p class="bstate">${dot(s)}${infoRow(t)}</p>
      ${t.again.length ? `<div class="bagain"><span>Missed last time</span><ul class="pt">${t.again.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
      ${l.body ? `<div class="ai lesson">${lessonHTML(l.body, { lang: m.lang, url: t.url })}</div>${from ? `<p class="bsub bfrom">${from}</p>` : ''}
        <div class="bend"><p>${s === 'known' ? 'You know this one. It comes back for a quick review.' : 'Get 80% in a quiz to mark this as Known.'}</p><div class="row"><button type="button" class="btn primary" data-b="quiz">${icon('exam')}Quiz me</button>${nx ? `<button type="button" class="btn" data-b="topic" data-m="${m.id}" data-t="${esc(nx.id)}"><span>Next:</span> <span class="pt">${esc(nx.title)}</span></button>` : ''}</div></div>`
      : busy() ? '<div class="bwait"><p class="busy">Writing the lesson…</p></div>' : `<div class="bwait"><p class="bsub">No lesson yet.</p><button type="button" class="btn primary" data-b="write">Write the lesson</button></div>`}</article>`;
  }
  let was = '';
  function paint(top = false) {
    if (!on) return; const m = here() ?? (draft?.id === at.m ? draft : null), t = topic(), full = !m, picking = picks?.m === at.m && !t && !!m;
    bar.innerHTML = full ? '<b>Brain</b>' : `${crumbs(['Brain', 'home', true], ...(t ? [[m.name, 'module'], [t.title]] : [[m.name]]))}<span class="grow"></span>${t && readLesson(text.lesson).body ? '<button type="button" class="btn ghost" data-b="quiz">Quiz me</button><button type="button" class="btn ghost" data-b="cards">Flashcards</button>' : ''}${draft ? '' : `<button type="button" class="btn ghost sq" data-b="menu" title="More" aria-label="More" aria-haspopup="menu">${icon('dots')}</button>`}`;
    const html = full ? homeHTML() : picking ? picksHTML() : t ? topicHTML(m, t) : draft ? `<div class="cdown"><h1 class="pt">${esc(draft.name)}</h1><p>${busy() ? 'Looking for topics…' : 'No topics yet. Ask for them in the chat.'}</p></div>${busy() ? '' : '<button type="button" class="btn" data-b="again">Suggest topics</button>'}` : moduleHTML(m);
    const typed = full ? page.querySelector('.badd input')?.value : ''; // what you were typing stays
    if (html !== was || top) { was = html; page.innerHTML = html; if (typed && page.querySelector('.badd input')) page.querySelector('.badd input').value = typed; }
    prog.hidden = !full; progress.show(full); if (top) view.scrollTop = 0; paintSide(); onLayout();
  }
  function paintSide() {
    side.innerHTML = (mods ?? []).map(m => `<div class="tab${m.id === at.m && !at.t ? ' on' : ''}" data-b="module" data-m="${m.id}" role="button" tabindex="0">${icon(m.id === at.m ? 'down' : 'next')}<span>${esc(m.name)}</span></div>${m.id === at.m ? m.topics.map(t => `<div class="tab btab${t.id === at.t ? ' on' : ''}" data-b="topic" data-m="${m.id}" data-t="${esc(t.id)}" role="button" tabindex="0" title="${esc(t.title)}">${dot(stateOf(t, now()))}<span>${esc(t.title)}</span></div>`).join('') : ''}`).join('') || `<p class="none">${mods ? 'No modules yet' : 'No folder open'}</p>`;
    side.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest' });
  }

  // ---- your notes on the topic: a file beside the lesson, saved as you type
  notesBox.innerHTML = '<textarea class="bnotes" aria-label="Your notes" placeholder="Your own notes on this topic. The tutor can read them too." spellcheck="false"></textarea><span class="nsaved" aria-live="polite"></span>';
  const noteBox = notesBox.querySelector('textarea'), noteSaid = notesBox.querySelector('.nsaved'); let noteT = 0;
  async function saveNote() { if (!noteT) return; clearTimeout(noteT); noteT = 0; const { m, t } = at, v = noteBox.value; if (!t) return; text.notes = v; try { await bb.brainNote(m, t, v); noteSaid.textContent = 'Saved'; } catch (e) { bad(e); } }
  noteBox.oninput = () => { noteSaid.textContent = ''; clearTimeout(noteT); noteT = setTimeout(saveNote, 500); };

  // ---- the chapters of the Coder site, as ready modules
  async function coder() {
    const d = document.createElement('dialog'); d.className = 'pop xpop'; d.innerHTML = '<form method="dialog"><h1>Your Coder chapters</h1><p class="lead">Ready lessons from your site. Diagrams that move open there.</p><div class="setlist bcoder"><p class="bsub">Loading…</p></div><div class="row end"><button class="btn" value="">Done</button></div></form>';
    document.body.append(d); d.showModal(); d.addEventListener('close', () => d.remove(), { once: true }); const box = d.querySelector('.bcoder');
    try { const list = await bb.coder(), have = new Set((mods ?? []).map(m => m.coder)), sec = (l) => l.map(c => `<div class="sr"><div class="st"><b class="pt">${esc(c.name)}</b><p>${c.n === 1 ? '1 chapter' : `${c.n} chapters`}</p></div><button type="button" class="btn soft" data-c="${esc(c.key)}"${have.has(c.key) ? ' disabled' : ''}>${have.has(c.key) ? 'Added' : 'Add'}</button></div>`).join('');
      box.innerHTML = sec([...list.filter(c => c.school), ...list.filter(c => !c.school)]);
    } catch (e) { box.innerHTML = `<p class="xerr">${esc(why(e))}</p>`; }
    box.onclick = async e => { const b = e.target.closest('[data-c]'); if (!b || b.disabled) return; b.disabled = true; b.textContent = 'Adding…'; try { await bb.coderAdd(b.dataset.c, lang()); b.textContent = 'Added'; await load(); paint(); } catch (err) { b.disabled = false; b.textContent = 'Add'; bad(err); } };
  }

  // ---- clicks
  async function act(b) {
    const { m, t } = b.dataset, M = here();
    switch (b.dataset.b) {
      case 'home': return home(); case 'module': return openModule(m ?? at.m); case 'topic': return openTopic(m, t);
      case 'folder': return openFolder(); case 'coder': return coder(); case 'keep': return keep();
      case 'pdf': { const f = await pickPdf(); return f && begin(f.name.replace(/\.pdf$/i, ''), f); }
      case 'nokeep': picks = null; return draft ? home() : paint(true);
      case 'again': return say(askOf(draft).topics(draft.name)); case 'more': return say(askOf(M).more(M.name));
      case 'write': return writeLesson(); case 'quiz': return say(askOf(M).quiz(topic().title)); case 'cards': return say(askOf(M).cards(topic().title));
      case 'menu': return topic() ? menu(b, [{ v: 'write', name: text.lesson ? 'Write the lesson again' : 'Write the lesson', icon: 'refresh' }, { v: 'file', name: 'Show the file', icon: 'export' }, { v: 'over', name: 'Start over', icon: 'reset' }, { v: 'drop', name: 'Remove this topic', icon: 'trash' }], doTopic)
        : menu(b, [{ v: 'file', name: 'Show the folder', icon: 'export' }, { v: 'drop', name: 'Remove this module', icon: 'trash' }], doModule);
    }
  }
  async function doTopic(v) {
    const M = here(), t = topic(); if (!t) return;
    if (v === 'file') return bb.showFile(text.lesson ? text.rel : `brain/${M.dir}`).catch(bad);
    if (v === 'write') { if (text.lesson && !await ask({ title: 'Write the lesson again', text: 'The AI replaces this lesson, with any changes you made in it. Your own notes stay.', ok: 'Write again' })) return; return writeLesson(); }
    if (v === 'over') { if (!await ask({ title: 'Start over', text: 'This topic goes back to Unexplored and its quiz results are cleared. The lesson and your notes stay.', ok: 'Start over' })) return; await mark(M.id, startOver(t)); return openModule(M.id); }
    if (!await ask({ title: 'Remove this topic', text: `<b class="pt">${esc(t.title)}</b>: its lesson and your notes on it go to the recycle bin.`, ok: 'Remove', danger: true })) return;
    clearTimeout(noteT); noteT = 0; try { await bb.brainDrop(M.id, t.id); } catch (e) { bad(e); } await load(); return openModule(M.id);
  }
  async function doModule(v) {
    const M = here(); if (v === 'file') return bb.showFile(`brain/${M.dir}`).catch(bad);
    if (!await ask({ title: 'Remove this module', text: `<b class="pt">${esc(M.name)}</b>: its folder, with every lesson and your notes, goes to the recycle bin.`, ok: 'Remove', danger: true })) return;
    try { await bb.brainDrop(M.id); } catch (e) { bad(e); } return home();
  }
  const click = e => { const b = e.target.closest('[data-b]'); if (b) act(b); };
  bar.addEventListener('click', click); side.addEventListener('click', click); side.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.tab')) { e.preventDefault(); act(e.target); } });
  page.addEventListener('click', e => { const a = e.target.closest('.lesson a'); if (a) { e.preventDefault(); return bb.openLink(a.getAttribute('href')).catch(bad); } click(e); });
  page.addEventListener('change', e => { const i = e.target.dataset.pick; if (i !== undefined) { picks.topics[i].on = e.target.checked; const n = picks.topics.filter(t => t.on).length; page.querySelector('[data-b="keep"]').disabled = !n; page.querySelector('.pn').textContent = `${n} of ${picks.topics.length} picked`; } });
  page.addEventListener('submit', e => {
    e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return i.focus();
    if (!e.target.matches('.bown')) return begin(v);
    try { picks.topics.push({ ...checkTopics([v], [...picks.topics, ...(here()?.topics ?? [])])[0], part: picks.topics.at(-1)?.part ?? '', on: true }); paint(); page.querySelector('.bown input').focus(); } catch { toast('That topic is there already'); }
  });

  return {
    chats, reload, flush: () => Promise.all([saveNote(), progress.flush()]),
    get topic() { return on ? topic() : null; }, get wide() { return !at.m; }, get at() { return at; }, get mods() { return mods; },
    async show(v) {
      if (v === on) return; on = v; if (!v) { saveNote(); progress.show(false); return; }
      if (!draft || at.m !== draft.id) await load(); if (on) paint(); if (on) reload();
    },
    openTopic, openModule, home,
    // a past chat from History -> false when its module or topic is not in the open folder
    async openChat(h) { const l = await load(), m = l && modOf(h.brain.m); if (!m || h.brain.t && !m.topics.some(t => t.id === h.brain.t)) return false; if (h.brain.t) await openTopic(m.id, h.brain.t, false); else await openModule(m.id); return chats.pick(h.id); },
    // what goes with a message, for the AI only
    context(c) {
      const m = modOf(c.brain.m) ?? (draft?.id === c.brain.m ? draft : null), t = m?.topics.find(t => t.id === c.brain.t); if (!m) return { files: c.files, note: null, line: '', brain: { m: c.brain.m, name: '' } };
      const line = `Module "${m.name.replace(/"/g, "'")}"${t ? `, topic "${t.title.replace(/"/g, "'")}" (${STATES[stateOf(t, now())]}${t.about ? `; it covers: ${t.about}` : ''})` : draft === m ? ', new, with no topics yet' : ''}. Write in ${m.lang === 'th' ? 'Thai' : 'English'}.${m.src ? ` Its PDF is "${m.src.name}".` : ''}`;
      return { files: c.files, note: null, line, brain: { m: m.id, name: m.name } };
    },
    // for the tutor in Notebook: every module; for the one here: its own
    async info(c) { const l = modOf(c?.brain?.m) ? mods : await bb.brain(); if (!l?.length) return { modules: [], note: 'The user has no modules in their Brain yet' }; const m = c?.brain && l.find(m => m.id === c.brain.m); return m ? infoOf(m, now()) : { modules: l.slice(0, 20).map(m => infoOf(m, now())) }; },
    async tool(c, name, a) {
      const m = modOf(c.brain.m) ?? (draft?.id === c.brain.m ? draft : null); if (!m) throw new Error('That module is not in the open folder any more');
      if (name === 'suggest_topics') { const topics = checkTopics(a.topics, m.topics).map(t => ({ ...t, on: true })); if (at.m !== m.id) return { note: 'The user left this module, so nothing was shown' }; picks = { m: m.id, topics }; if (at.t) { at.t = null; } paint(true); return { shown: topics.length, note: 'The user is picking from them now.' }; }
      if (draft === m) throw new Error('The module has no topics yet: suggest_topics first');
      const t = name === 'read_topic' && a.title ? m.topics.find(t => t.title.toLowerCase() === String(a.title).trim().toLowerCase()) : m.topics.find(t => t.id === c.brain.t); if (!t) throw new Error(a.title ? `This module has no topic called ${a.title}: see brain_info` : 'No topic is open in this chat');
      if (name === 'read_topic') { if (at.t === t.id) await saveNote(); const x = await bb.brainRead(m.id, t.id), l = readLesson(x.lesson); return { title: t.title, state: STATES[stateOf(t, now())], lesson: l.body || 'not written yet', userNotes: x.notes || 'none', ...(t.again.length ? { missed: t.again } : {}) }; }
      if (name === 'write_lesson') { const s = makeLesson(t.title, a); await bb.brainWrite(m.id, t.id, s); t.has = true; if (at.t === t.id) { text.lesson = s; paint(true); } return { saved: true, note: 'The lesson is on screen now.' }; }
      throw new Error(`Unknown tool ${name}`);
    },
    // a quiz on a topic is finished
    async scored({ m, t }, r) { if (!modOf(m)) await load(); const x = modOf(m)?.topics.find(x => x.id === t); if (!x) return; const before = stateOf(x, now()), y = score(x, r, now()), after = stateOf(y, now()); await mark(m, y); if (after === 'known' && before !== 'known') toast('You know this one now.'); paint(); },
    turned: () => { if (on) paint(); }, // an answer started or ended
  };
}
