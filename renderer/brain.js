// The Brain: a map of what you want to know, like the Roadmap of the Coder site. You type a title and it is on the map; clicking it drops down what you can do:
// talk with the AI beside the map, or explore more, and new topics grow under it. The marks (Unexplored, Exploring, Review, Known) are in brain-rules.js.
// Everything is files in the folder you chose first (src/brain.js). A lesson is only written when you ask for one.
import { ask, icon, menu, toast } from './ui.js';
import { createProgress } from './notes.js';
import { lessonHTML } from './lesson.js';
import { checkTopics, infoOf, makeLesson, nextOf, readLesson, reviewOf, score, setKnown, startOver, stateOf, STATES, tally, tree, under } from './brain-rules.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const why = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), bad = e => toast(why(e), true);
const LAST = 'bb-brain', FOLD = 'bb-brain-fold', COLORS = ['#f9e2af', '#8fb8e0', '#7cc8a4', '#e0a58f', '#c3a6e0', '#8fd0d0'], lang = () => document.documentElement.lang === 'th' ? 'th' : 'en';
const day = at => new Date(at).toLocaleDateString(lang() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
const dot = s => `<i class="bdot ${s}" title="${STATES[s]}"></i>`;
// what is sent to the tutor for you, in the language of the module
const ASKS = {
  en: { explore: n => `Explore more: ${n}`, lesson: t => `Write the lesson: ${t}`, quiz: t => `Quiz me on ${t}`, cards: t => `Make flashcards on ${t}` },
  th: { explore: n => `สำรวจเพิ่ม: ${n}`, lesson: t => `เขียนบทเรียน: ${t}`, quiz: t => `ออกข้อสอบเรื่อง ${t}`, cards: t => `ทำแฟลชการ์ดเรื่อง ${t}` },
};

// main = the view, side = its list in the sidebar, notesBox = your notes, in the chat's column. chats = its own notebook.js.
// pickPdf() -> { key, name } | null. pickFolder() lets the user choose the folder it is saved in. onLayout() after another page is shown. nameOf(key): see createProgress
export function createBrainView({ main, side, notesBox, chats, pickPdf, pickFolder, onLayout, nameOf }) {
  let mods = null, place = null, on = false, at = { m: null, t: null, chat: false, page: false }, text = { lesson: '', notes: '', rel: '' }; // place = the folder, see bb.brainHome. at = the module or topic in use, with its chat beside the map or its lesson in place of it
  const runs = new Map(), fresh = new Set(); // runs = the chats that are exploring now: id -> { m, t, n: topics added }; fresh = topics that just grew
  const folds = new Set((() => { try { return JSON.parse(localStorage.getItem(FOLD)) ?? []; } catch { return []; } })());
  const fold = (id, v) => { if (v) folds.add(id); else folds.delete(id); localStorage.setItem(FOLD, JSON.stringify([...folds].slice(-500))); };
  const now = () => Date.now(), modOf = id => mods?.find(m => m.id === id) ?? null, here = () => modOf(at.m), topic = () => here()?.topics.find(t => t.id === at.t) ?? null;
  const last = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch { return null; } };
  const askOf = m => ASKS[m.lang] ?? ASKS.en;

  main.innerHTML = '<div class="mbar bbar"></div><div class="cal brain"><div class="bpage"></div><section class="prog"></section></div>';
  const bar = main.querySelector('.bbar'), view = main.querySelector('.cal'), page = main.querySelector('.bpage'), prog = main.querySelector('.prog');
  const progress = createProgress(prog, key => { const m = modOf(key); return m ? { name: m.name } : nameOf(key); });

  // ---- reading the folder: at the start, when it changes on disk, and after every change made here
  let reading = null;
  async function load() { const [l, h] = await Promise.all([bb.brain(), bb.brainHome()]); mods = l; place = h; if (at.m && !here() || at.t && !topic()) at = { m: null, t: null, chat: false, page: false }; return l; }
  async function reload() { // another program may have changed the files: the lesson on screen is read again, your notes only when you are not in them
    if (!on) { mods = null; return; }
    await (reading ??= (async () => { const was = JSON.stringify([mods, text.lesson, at, place]); await load(); if (at.page) { const x = await bb.brainRead(at.m, at.t).catch(() => null); if (x) { text = { ...x, notes: text.notes }; if (!noteT && document.activeElement !== noteBox) noteBox.value = text.notes = x.notes; } } if (was !== JSON.stringify([mods, text.lesson, at, place])) paint(); else paintSide(); })().finally(() => { reading = null; }));
  }

  // ---- going somewhere
  async function home() { await saveNote(); const { m, t } = at; at = { m, t, chat: false, page: false }; await load(); paint(true); }
  async function chatOn(b, files) { const id = chats.newest(b); if (id && await chats.pick(id)) return; const c = chats.now; if (c && !c.log.length && c.brain?.m === b.m && c.brain?.t === b.t) return; await chats.fresh(files, null, b); }
  const filesOf = m => m.src ? [{ kind: 'pdf', key: m.src.key, name: m.src.name }] : [];
  const keepLast = () => localStorage.setItem(LAST, JSON.stringify({ m: at.m, t: at.t }));
  async function go(id, tid, chat, page) { // -> the topic (or true for a module), or null when it is gone
    await saveNote(); if (!modOf(id)) await load(); const m = modOf(id), t = tid ? m?.topics.find(t => t.id === tid) : null; if (!m || tid && !t) { await home(); return null; }
    if (tid) { text = await bb.brainRead(id, tid).catch(e => { bad(e); return { lesson: '', notes: '', rel: '' }; }); noteBox.value = text.notes; noteSaid.textContent = ''; }
    at = { m: id, t: tid ?? null, chat, page }; keepLast(); await chatOn({ m: id, t: tid ?? null }, filesOf(m)); return t ?? true;
  }
  async function talk(id, tid) { const t = await go(id, tid, true, false); if (!t) return; if (tid && !t.seen) await mark(id, { ...t, seen: now() }); paint(); reveal(); }
  async function openTopic(id, tid) { const t = await go(id, tid, true, true); if (!t) return; if (!t.seen) await mark(id, { ...t, seen: now() }); paint(true); }
  // the AI adds topics under it. Its chat works out of sight; when it added nothing, the chat opens to show why
  async function explore(id, tid) {
    if (!await go(id, tid, at.chat, false)) return; if (tid) fold(tid, false); const c = chats.now, m = here();
    if (say(askOf(m).explore(tid ? topic().title : m.name))) { if (c.turn) runs.set(c.id, { m: id, t: tid ?? null, n: 0 }); else at.chat = true; } paint(); // no turn = no AI is set up, and the chat says so
    reveal();
  }
  // its place on the map, with its drop down open
  async function focus(id, tid) {
    await saveNote(); if (at.m !== id || at.t !== (tid ?? null)) at = { m: id, t: tid ?? null, chat: false, page: false }; else at.page = false;
    for (let t = topic(); t?.up; t = here().topics.find(x => x.id === t.up)) fold(t.up, false); paint(); const b = reveal(); if (b) drop(b);
  }
  const nodeOf = (m, t) => page.querySelector(`.bnode[data-m="${m}"]${t ? `[data-t="${CSS.escape(t)}"]` : ':not([data-t])'}`);
  function reveal() { const b = nodeOf(at.m, at.t); b?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return b; }
  const mark = async (id, t) => { const m = modOf(id), i = m?.topics.findIndex(x => x.id === t.id) ?? -1; if (i < 0) return; m.topics[i] = t; try { await bb.brainMark(id, t); } catch (e) { bad(e); } };
  const say = s => { const c = chats.now; if (!c) return false; if (!c.ui.say(s)) { toast('The AI is still answering. Try again when it is done.'); return false; } paint(); return true; };
  const writeLesson = () => say(askOf(here()).lesson(topic().title));
  const busy = () => !!chats.now?.turn;

  // ---- a new title: it is on the map at once, with its drop down open. A PDF starts exploring by itself
  async function begin(name, src = null) {
    name = name.replace(/\s+/g, ' ').trim().slice(0, 80); if (!name) return;
    const was = mods.find(m => m.name.toLowerCase() === name.toLowerCase()); if (was) return focus(was.id);
    let id; try { id = await bb.brainNew({ name, src, lang: lang(), topics: [] }); } catch (e) { return bad(e); }
    await load(); return src ? explore(id) : focus(id);
  }

  // ---- painting
  const crumbs = (...l) => l.map(([t, go, own], i) => `${i ? icon('next', 'bsep') : ''}${go ? `<button type="button" class="bcr" data-b="${go}"><span${own ? '' : ' class="pt"'}>${esc(t)}</span></button>` : `<b${own ? '' : ' class="pt"'}>${esc(t)}</b>`}`).join('');
  const infoRow = t => { const s = stateOf(t, now()), r = t.runs.at(-1); return [`<span>${STATES[s]}</span>`, r ? `<span>Last quiz ${r.right} of ${r.total}</span>` : '', s === 'known' && t.due ? `<span>Review on ${day(t.due)}</span>` : ''].filter(Boolean).join(''); };

  const busyAt = (m, t) => [...runs.values()].some(r => r.m === m && r.t === t);
  function mapHTML() {
    if (!place?.ok) return `<div class="cdown"><h1>Where should your Brain be saved?</h1><p>Choose a folder first. Blackbird makes a folder called brain in it, with your map and your notes as files. Nothing is written before you choose.</p></div>
      <div class="row bplace">${place ? `<button type="button" class="btn primary" data-b="use">${icon('check')}<span>Use this folder:</span> <span class="pt">${esc(place.name)}</span></button><button type="button" class="btn" data-b="folder">${icon('open')}Choose another folder</button>` : `<button type="button" class="btn primary" data-b="folder">${icon('open')}Choose a folder</button>`}</div>${place ? `<p class="bsub pt">${esc(place.path)}</p>` : ''}`;
    const due = reviewOf(mods, now())[0], next = due ?? nextOf(mods, last(), now()), all = mods.map(m => tally(m, now())), sum = k => all.reduce((n, x) => n + x[k], 0);
    return `${mods.length ? '' : '<div class="cdown"><h1>What do you want to know?</h1><p>Type a title. It goes on your map, and you click it to talk with the AI or explore more.</p></div>'}
      <form class="badd"><input maxlength="80" placeholder="e.g. Physics M.5, Python, Linear algebra" aria-label="What you want to learn" autocomplete="off" spellcheck="false"><button class="btn primary">Add to the map</button></form>
      <p class="bsub"><span>Or start from</span> <button type="button" class="link" data-b="pdf">a PDF</button> <span>or</span> <button type="button" class="link" data-b="coder">your Coder chapters</button></p>
      ${mods.length ? `<div class="bstats">${Object.entries(STATES).map(([k, n]) => `<span><i class="bdot ${k}"></i><b>${sum(k)}</b> <span>${n}</span></span>`).join('')}<span class="grow"></span>${next ? `<button type="button" class="btn" data-b="at" data-m="${next.m.id}" data-t="${esc(next.t.id)}">${due ? 'Review' : next.t.seen ? 'Continue learning' : 'Start learning'}${icon('arrow')}</button>` : ''}</div>
      <div class="bmap"><div class="bpath">${mods.map(colHTML).join('')}</div></div>` : ''}
      <p class="bsub bsaved"><span>Saved in</span> <span class="pt">${esc(place.name)}/brain</span> <button type="button" class="link" data-b="folder">Change folder</button></p>`;
  }
  function colHTML(m, i) {
    const n = tally(m, now()), got = n.known + n.review, all = m.topics.length; let part = '', hide = Infinity;
    const rows = tree(m).map(({ t, deep, kids }) => {
      if (deep > hide) return ''; hide = folds.has(t.id) ? deep : Infinity; const s = stateOf(t, now()), head = !deep && t.part !== part && t.part ? `<li class="bpart pt">${esc(t.part)}</li>` : ''; if (!deep) part = t.part;
      return `${head}<li style="--d:${Math.min(deep, 5)}"${fresh.has(t.id) ? ' class="grew"' : ''}>${kids ? `<button type="button" class="bfold" data-b="fold" data-t="${esc(t.id)}" aria-label="Fold or unfold" aria-expanded="${!folds.has(t.id)}">${icon(folds.has(t.id) ? 'next' : 'down')}</button>` : ''}<button type="button" class="bnode${m.id === at.m && t.id === at.t ? ' on' : ''}" data-b="drop" data-m="${m.id}" data-t="${esc(t.id)}" aria-haspopup="menu" data-n="${esc(t.title)}"><i class="bdot ${s}" role="img" aria-label="${STATES[s]}"></i><span class="pt">${esc(t.title)}</span>${icon('down', 'bcaret')}</button>${busyAt(m.id, t.id) ? '<small class="busy">Exploring…</small>' : ''}</li>`;
    }).join('');
    return `<section class="bcol" style="--c:${COLORS[i % COLORS.length]};--p:${all ? got / all * 100 : 0}"><button type="button" class="bnode bhead${m.id === at.m && !at.t ? ' on' : ''}" data-b="drop" data-m="${m.id}" aria-haspopup="menu" data-n="${esc(m.name)}"${m.name.length > 28 ? ` title="${esc(m.name)}"` : ''}><span class="pt">${esc(m.name)}</span>${icon('down', 'bcaret')}</button><div class="bring"><span>${got}/${all}</span></div>
      <ul>${rows}${busyAt(m.id, null) ? '<li><small class="busy">Exploring…</small></li>' : all ? '' : '<li class="bnone">Click the title to explore it</li>'}</ul></section>`;
  }
  function topicHTML(m, t) {
    const s = stateOf(t, now()), l = readLesson(text.lesson), i = m.topics.indexOf(t), nx = m.topics[i + 1];
    const from = m.src ? 'Written by AI from your PDF. Boxes marked as not from it may need a check.' : t.url ? '' : 'Written by AI with no source, so check anything important. You can edit the file.';
    return `<article class="blesson" style="--c:${COLORS[mods.indexOf(m) % COLORS.length]}"><h1 class="pt">${esc(t.title)}</h1>${l.summary ? `<p class="bsum pt">${esc(l.summary)}</p>` : ''}<p class="bstate">${dot(s)}${infoRow(t)}</p>
      ${t.again.length ? `<div class="bagain"><span>Missed last time</span><ul class="pt">${t.again.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
      ${l.body ? `<div class="ai lesson">${lessonHTML(l.body, { lang: m.lang, url: t.url })}</div>${from ? `<p class="bsub bfrom">${from}</p>` : ''}
        <div class="bend"><p>${s === 'known' ? 'You know this one. It comes back for a quick review.' : 'Get 80% in a quiz to mark this as Known.'}</p><div class="row"><button type="button" class="btn primary" data-b="quiz">${icon('exam')}Quiz me</button>${nx ? `<button type="button" class="btn" data-b="topic" data-m="${m.id}" data-t="${esc(nx.id)}"><span>Next:</span> <span class="pt">${esc(nx.title)}</span></button>` : ''}</div></div>`
      : busy() ? '<div class="bwait"><p class="busy">Writing the lesson…</p></div>' : `<div class="bwait"><p class="bsub">No lesson yet.</p><button type="button" class="btn primary" data-b="write">Write the lesson</button></div>`}</article>`;
  }
  let was = '';
  function paint(top = false) {
    if (!on) return; const m = here(), t = topic(), full = !(at.page && t);
    bar.innerHTML = full ? `${at.chat && m ? crumbs(['Brain', 'home', true], ...(t ? [[m.name], [t.title]] : [[m.name]])) : '<b>Brain</b>'}<span class="grow"></span>${at.chat ? `<button type="button" class="btn ghost" data-b="home">${icon('x')}Close the chat</button>` : ''}`
      : `${crumbs(['Brain', 'map', true], [m.name, 'map'], [t.title])}<span class="grow"></span>${readLesson(text.lesson).body ? '<button type="button" class="btn ghost" data-b="quiz">Quiz me</button><button type="button" class="btn ghost" data-b="cards">Flashcards</button>' : ''}<button type="button" class="btn ghost sq" data-b="menu" title="More" aria-label="More" aria-haspopup="menu">${icon('dots')}</button>`;
    const html = full ? mapHTML() : topicHTML(m, t), typed = full ? page.querySelector('.badd input')?.value : '', x = page.querySelector('.bmap')?.scrollLeft ?? mapX, f = page.contains(document.activeElement) ? document.activeElement.closest('.bnode,.badd input') : null; // what you were typing, and where the map was, stay
    if (html !== was || top) {
      was = html; page.innerHTML = html; fresh.clear(); mapX = x; const box = page.querySelector('.bmap'), i = page.querySelector('.badd input'); if (box) box.scrollLeft = x; if (typed && i) i.value = typed;
      if (f?.matches('input')) i?.focus(); else if (f) nodeOf(f.dataset.m, f.dataset.t)?.focus({ preventScroll: true });
    }
    view.classList.toggle('bwide', full && !!place?.ok && !!mods?.length); prog.hidden = !full; progress.show(full); if (top) view.scrollTop = 0; paintSide(); onLayout();
  }
  let mapX = 0;
  function paintSide() {
    side.innerHTML = (place?.ok ? mods ?? [] : []).map((m, i) => `<div class="tab${m.id === at.m && !at.t ? ' on' : ''}" data-b="at" data-m="${m.id}" role="button" tabindex="0">${icon(m.id === at.m ? 'down' : 'next')}<span>${esc(m.name)}</span></div>${m.id === at.m ? tree(m).map(({ t, deep }) => `<div class="tab btab${t.id === at.t ? ' on' : ''}" style="--d:${Math.min(deep, 4)};--c:${COLORS[i % COLORS.length]}" data-b="at" data-m="${m.id}" data-t="${esc(t.id)}" role="button" tabindex="0" title="${esc(t.title)}">${dot(stateOf(t, now()))}<span>${esc(t.title)}</span></div>`).join('') : ''}`).join('') || `<p class="none">${place?.ok ? 'Nothing on the map yet' : 'No folder chosen'}</p>`;
    side.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest' });
  }
  // dragging the empty part of the map moves it
  page.addEventListener('pointerdown', e => {
    const box = e.target.closest('.bmap'); if (!box || e.button || e.pointerType === 'touch' || e.target.closest('button') || e.offsetY > box.clientHeight) return; const x = e.clientX + box.scrollLeft, y = e.clientY + view.scrollTop; box.setPointerCapture(e.pointerId); box.classList.add('drag');
    const move = e => { box.scrollLeft = x - e.clientX; view.scrollTop = y - e.clientY; }, up = () => { box.classList.remove('drag'); box.removeEventListener('pointermove', move); }; box.addEventListener('pointermove', move); box.addEventListener('lostpointercapture', up, { once: true });
  });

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
  // what you can do with a title on the map
  function drop(b) {
    const M = modOf(b.dataset.m), t = b.dataset.t ? M?.topics.find(t => t.id === b.dataset.t) : null; if (!M) return; const known = t && stateOf(t, now()) === 'known';
    menu(b, [{ v: 'talk', name: 'Talk with AI', icon: 'chat' }, { v: 'explore', name: 'Explore more', icon: 'spark' },
      ...(t ? [{ v: 'known', name: known ? 'Not known yet' : 'Mark as known', icon: known ? 'reset' : 'check' }, { v: 'quiz', name: 'Quiz me', icon: 'exam' }, { v: 'page', name: t.has ? 'Lesson and notes' : 'Notes', icon: 'notes' }] : [{ v: 'file', name: 'Show the folder', icon: 'export' }]),
      { v: 'drop', name: t ? 'Remove this topic' : 'Remove from the map', icon: 'trash' }], async v => {
      if (v === 'talk') return talk(M.id, t?.id); if (v === 'explore') return explore(M.id, t?.id); if (v === 'page') return openTopic(M.id, t.id); if (v === 'file') return bb.showFile(`brain/${M.dir}`).catch(bad);
      if (v === 'quiz') { await talk(M.id, t.id); return say(askOf(M).quiz(t.title)); }
      if (v === 'known') { await mark(M.id, known ? { ...t, known: null, due: null, step: 0 } : setKnown(t, now())); return paint(); }
      return t ? dropTopic(M, t) : dropModule(M);
    });
  }
  async function act(b) {
    const { m, t } = b.dataset, M = here();
    switch (b.dataset.b) {
      case 'home': return home(); case 'map': at.page = false; await saveNote(); paint(true); return reveal(); case 'at': return focus(m, t); case 'drop': return drop(b); case 'topic': return openTopic(m, t);
      case 'fold': fold(t, !folds.has(t)); return paint();
      case 'folder': return pickFolder(); case 'use': try { await bb.brainUse(); } catch (e) { return bad(e); } await load(); paint(true); return page.querySelector('.badd input')?.focus();
      case 'coder': return coder(); case 'pdf': { const f = await pickPdf(); return f && begin(f.name.replace(/\.pdf$/i, ''), f); }
      case 'write': return writeLesson(); case 'quiz': return say(askOf(M).quiz(topic().title)); case 'cards': return say(askOf(M).cards(topic().title));
      case 'menu': return menu(b, [{ v: 'write', name: text.lesson ? 'Write the lesson again' : 'Write a lesson', icon: 'refresh' }, { v: 'file', name: 'Show the file', icon: 'export' }, { v: 'over', name: 'Start over', icon: 'reset' }, { v: 'drop', name: 'Remove this topic', icon: 'trash' }], doTopic);
    }
  }
  async function doTopic(v) {
    const M = here(), t = topic(); if (!t) return;
    if (v === 'file') return bb.showFile(text.lesson ? text.rel : `brain/${M.dir}`).catch(bad);
    if (v === 'write') { if (text.lesson && !await ask({ title: 'Write the lesson again', text: 'The AI replaces this lesson, with any changes you made in it. Your own notes stay.', ok: 'Write again' })) return; return writeLesson(); }
    if (v === 'over') { if (!await ask({ title: 'Start over', text: 'This topic goes back to Unexplored and its quiz results are cleared. The lesson and your notes stay.', ok: 'Start over' })) return; await mark(M.id, startOver(t)); return home(); }
    return dropTopic(M, t);
  }
  async function dropTopic(M, t) {
    const n = under(M, t.id).length;
    if ((t.has || t.seen || n || at.page) && !await ask({ title: 'Remove this topic', text: `<b class="pt">${esc(t.title)}</b>${n ? '<span>, with every topic under it. Their lessons and your notes go to the recycle bin.</span>' : ': its lesson and your notes on it go to the recycle bin.'}`, ok: 'Remove', danger: true })) return;
    if (at.t === t.id) { clearTimeout(noteT); noteT = 0; } try { await bb.brainDrop(M.id, t.id); } catch (e) { bad(e); } await load(); paint();
  }
  async function dropModule(M) {
    if (!await ask({ title: 'Remove from the map', text: `<b class="pt">${esc(M.name)}</b>: its folder, with every lesson and your notes, goes to the recycle bin.`, ok: 'Remove', danger: true })) return;
    try { await bb.brainDrop(M.id); } catch (e) { bad(e); } return home();
  }
  const click = e => { const b = e.target.closest('[data-b]'); if (b) act(b); };
  bar.addEventListener('click', click); side.addEventListener('click', click); side.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.tab')) { e.preventDefault(); act(e.target); } });
  page.addEventListener('click', e => { const a = e.target.closest('.lesson a'); if (a) { e.preventDefault(); return bb.openLink(a.getAttribute('href')).catch(bad); } click(e); });
  page.addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return i.focus(); i.value = ''; begin(v); });

  return {
    chats, reload, flush: () => Promise.all([saveNote(), progress.flush()]),
    get topic() { return on && (at.chat || at.page) ? topic() : null; }, get wide() { return !at.chat; }, get at() { return at; }, get mods() { return mods; },
    async show(v) {
      if (v === on) return; on = v; if (!v) { saveNote(); progress.show(false); return; }
      await load(); if (on) paint(); if (on) reload();
    },
    openTopic, talk, home,
    // a past chat from History -> false when its module or topic is not in the open folder
    async openChat(h) { const l = await load(), m = l && modOf(h.brain.m); if (!m || h.brain.t && !m.topics.some(t => t.id === h.brain.t)) return false; await talk(m.id, h.brain.t ?? undefined); return chats.pick(h.id); },
    // what goes with a message, for the AI only
    context(c) {
      const m = modOf(c.brain.m), t = m?.topics.find(t => t.id === c.brain.t); if (!m) return { files: c.files, note: null, line: '', brain: { m: c.brain.m, name: '' } };
      const line = `Module "${m.name.replace(/"/g, "'")}"${t ? `, topic "${t.title.replace(/"/g, "'")}" (${STATES[stateOf(t, now())]}${t.up ? `; it is under "${m.topics.find(x => x.id === t.up).title.replace(/"/g, "'")}"` : ''}${t.about ? `; it covers: ${t.about}` : ''})` : m.topics.length ? '' : ', new, with no topics yet'}. Write in ${m.lang === 'th' ? 'Thai' : 'English'}.${m.src ? ` Its PDF is "${m.src.name}".` : ''}`;
      return { files: c.files, note: null, line, brain: { m: m.id, name: m.name } };
    },
    // for the tutor in Notebook: every module; for the one here: its own
    async info(c) { const l = modOf(c?.brain?.m) ? mods : await bb.brain(); if (!l?.length) return { modules: [], note: 'The user has no modules in their Brain yet' }; const m = c?.brain && l.find(m => m.id === c.brain.m); return m ? infoOf(m, now()) : { modules: l.slice(0, 20).map(m => infoOf(m, now())) }; },
    async tool(c, name, a) {
      if (!modOf(c.brain.m)) await load(); const m = modOf(c.brain.m); if (!m) throw new Error('That module is not in the open folder any more');
      if (name === 'add_topics') {
        const up = c.brain.t ?? '', list = checkTopics(a.topics, m.topics).map(({ title, part }) => ({ title, part: up ? '' : part })), ids = await bb.brainAdd(m.id, list, up), r = runs.get(c.id); if (r) r.n += ids.length;
        ids.forEach(id => fresh.add(id)); await load(); paint(); return { added: ids.length, note: 'They are on the map now.' };
      }
      const t = name === 'read_topic' && a.title ? m.topics.find(t => t.title.toLowerCase() === String(a.title).trim().toLowerCase()) : m.topics.find(t => t.id === c.brain.t); if (!t) throw new Error(a.title ? `This module has no topic called ${a.title}: see brain_info` : 'No topic is open in this chat');
      if (name === 'read_topic') { if (at.t === t.id) await saveNote(); const x = await bb.brainRead(m.id, t.id), l = readLesson(x.lesson); return { title: t.title, state: STATES[stateOf(t, now())], lesson: l.body || 'not written yet', userNotes: x.notes || 'none', ...(t.again.length ? { missed: t.again } : {}) }; }
      if (name === 'write_lesson') { const s = makeLesson(t.title, a); await bb.brainWrite(m.id, t.id, s); t.has = true; if (at.t === t.id) { text.lesson = s; paint(true); } return { saved: true, note: 'The lesson is on screen now.' }; }
      throw new Error(`Unknown tool ${name}`);
    },
    // a quiz on a topic is finished
    async scored({ m, t }, r) { if (!modOf(m)) await load(); const x = modOf(m)?.topics.find(x => x.id === t); if (!x) return; const before = stateOf(x, now()), y = score(x, r, now()), after = stateOf(y, now()); await mark(m, y); if (after === 'known' && before !== 'known') toast('You know this one now.'); paint(); },
    // an answer ended
    turned(id) { const r = runs.get(id); runs.delete(id); if (!on) return; if (r && !r.n && at.m === r.m && at.t === r.t && !at.chat) { at.chat = true; paint(); reveal(); } else paint(); },
  };
}
