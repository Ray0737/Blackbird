// The Brain: a map of what you want to know and the files it is about, and the workspace the AI models share (the Context page, context.js).
// You type a title and it is on the map; clicking it drops down what you can do: talk with the AI beside the map, or explore more, and new topics grow under it.
// The marks (Unexplored, Exploring, Review, Known) are in brain-rules.js. Everything is files in the folder you chose first (src/brain.js, src/context.js).
import { ask, icon, menu, toast, askMany, SELECT, selecting } from './ui.js';
import { createContextPage, handFields, row } from './context.js';
import { lessonHTML } from './lesson.js';
import { checkLinks, checkTopics, infoOf, isWeak, makeLesson, placeOf, places, readLesson, relOf, score, setKnown, startOver, stateOf, STATES, tally, tree, under } from './brain-rules.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const why = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), bad = e => toast(why(e), true);
const FILES = 'f11e' + '0'.repeat(28), FOLD = 'bb-brain-fold', COLORS = ['#f9e2af', '#8fb8e0', '#7cc8a4', '#e0a58f', '#c3a6e0', '#8fd0d0'], lang = () => document.documentElement.lang === 'th' ? 'th' : 'en';
const day = at => new Date(at).toLocaleDateString(lang() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
const WEAK = `<i class="bweak" role="img" title="Weak: you missed questions here last time" aria-label="Weak"></i>`, WEAKIN = WEAK.replace('Weak: you missed questions here last time', 'A weak topic is inside'); // the second on a folded title
const dot = s => `<i class="bdot ${s}" title="${STATES[s]}"></i>`;
// what is sent to the tutor for you, in the language of the module
const ASKS = {
  en: { teach: t => `Teach me ${t}`, file: n => `Explain the file ${n}`, hand: () => 'Write the handoff', links: n => `Suggest related topics: ${n}`, context: n => `Write the context: ${n}`, explore: n => `Explore more: ${n}`, lesson: t => `Write the lesson: ${t}`, quiz: t => `Quiz me on ${t}`, cards: t => `Make flashcards on ${t}` },
  th: { teach: t => `สอนเรื่อง ${t}`, file: n => `อธิบายไฟล์ ${n}`, hand: () => 'เขียนหน้าส่งต่องาน', links: n => `แนะนำเรื่องที่เกี่ยวข้อง: ${n}`, context: n => `เขียนบริบท: ${n}`, explore: n => `สำรวจเพิ่ม: ${n}`, lesson: t => `เขียนบทเรียน: ${t}`, quiz: t => `ออกข้อสอบเรื่อง ${t}`, cards: t => `ทำแฟลชการ์ดเรื่อง ${t}` },
};

// main = the view, side = its list in the sidebar, notesBox = your notes, in the chat's column. chats = its own notebook.js.
// pickPdf() -> { key, name } | null. pickFolder() lets the user choose the work folder. openFile({ key, name, kind, file }) shows a file. onTalk() shows the chat in Notebook. onLayout() after another page is shown
export function createBrainView({ main, side, notesBox, chats, pickPdf, pickFolder, openFile, onLayout, onTalk }) {
  let mods = null, place = null, on = false, at = { m: null, t: null, chat: false, page: false }, text = { lesson: '', notes: '', rel: '' }; // place = the folder, see bb.brainHome. at = the module or topic in use, with its chat beside the map or its lesson in place of it
  const runs = new Map(), fresh = new Set(); // runs = the chats that are exploring now: id -> { m, t, n: topics added }; fresh = topics that just grew
  const folds = new Set((() => { try { return JSON.parse(localStorage.getItem(FOLD)) ?? []; } catch { return []; } })());
  const fold = (id, v) => { if (v) folds.add(id); else folds.delete(id); localStorage.setItem(FOLD, JSON.stringify([...folds].slice(-500))); };
  let ctx = { ok: false, handoff: {}, now: [], list: [] }, tab = 'map', linking = null, adding = null, big = false, first = { working: '', title: '', draft: '' }; // ctx = what the models share, see bb.ctx. tab = the map, the handoff or the files. linking = the file whose topics are being picked. big = the map fills the window. adding = where a topic is being typed on the map: { m, up, part, text }. first = what is typed on the first page: title = the bubbles, one on each line, draft = the one being typed
  // the files are a module of their own here, with a topic for each, so they can be talked about in the same way
  const FILE = new Set(['pdf', 'design', 'file']), files = () => ctx.list.filter(x => FILE.has(x.kind)), fid = x => x.key.slice(0, 32);
  const fileMod = () => ({ id: FILES, name: 'Files', lang: lang(), topics: files().map(x => ({ id: fid(x), title: x.name || 'No name', about: '', part: '', up: '', runs: [], again: [], seen: 1, known: null, due: null, x })) });
  const now = () => Date.now(), modOf = id => id === FILES ? fileMod() : mods?.find(m => m.id === id) ?? null, here = () => modOf(at.m), topic = () => here()?.topics.find(t => t.id === at.t) ?? null;
  const askOf = m => ASKS[m.lang] ?? ASKS.en;

  main.innerHTML = '<div class="mbar bbar"></div><div class="cal brain"><header class="bhd"><h1></h1><div class="btabs" role="tablist"></div></header><div class="bpage"></div><section class="kx" hidden></section></div>';
  const bar = main.querySelector('.bbar'), hd = main.querySelector('.bhd'), view = main.querySelector('.cal'), page = main.querySelector('.bpage'), cx = main.querySelector('.kx');
  const shared = createContextPage(cx, { onLink: x => link(x), onAdd: () => addFiles(true), onWrite: x => explore(FILES, x ? fid(x) : null), onOpen: x => openFile(x), onGo: v => document.querySelector(v === 'map' ? '.btabs [data-v="map"]' : `#act [data-v="${v}"]`).click() });
  bb.onNotes(async () => { if (!on) return; ctx = await bb.ctx(); paint(); });

  // ---- reading the folder: at the start, when it changes on disk, and after every change made here
  let reading = null;
  async function load() { const [l, h, c] = await Promise.all([bb.brain(), bb.brainHome(), bb.ctx()]); mods = l; place = h; ctx = c; if (at.m && !here() || at.t && !topic()) at = { m: null, t: null, chat: false, page: false }; return l; }
  async function reload() { // another program may have changed the files: the lesson on screen is read again, your notes only when you are not in them
    if (!on) { mods = null; return; }
    await (reading ??= (async () => { const was = JSON.stringify([mods, text.lesson, at, place, ctx]); await load(); if (at.page) { const x = await bb.brainRead(at.m, at.t).catch(() => null); if (x) { text = { ...x, notes: text.notes }; if (!noteT && document.activeElement !== noteBox) noteBox.value = text.notes = x.notes; } } if (was !== JSON.stringify([mods, text.lesson, at, place, ctx])) paint(); else paintSide(); })().finally(() => { reading = null; }));
  }

  // ---- going somewhere
  async function home() { await saveNote(); const { m, t } = at; at = { m, t, chat: false, page: false }; await load(); paint(true); }
  async function chatOn(b, files) { const id = chats.newest(b); if (id && await chats.pick(id)) return; const c = chats.now; if (c && !c.log.length && c.brain?.m === b.m && c.brain?.t === b.t) return; await chats.fresh(files, null, b); }
  const filesOf = (m, t) => m.id === FILES ? [t?.x].filter(x => x && x.kind !== 'file').map(x => ({ kind: x.kind, key: x.key, name: x.name })) : m.src ? [{ kind: 'pdf', key: m.src.key, name: m.src.name }] : [];
  async function go(id, tid, chat, page) { // -> the topic (or true for a module), or null when it is gone
    await saveNote(); if (!modOf(id)) await load(); const m = modOf(id), t = tid ? m?.topics.find(t => t.id === tid) : null; if (!m || tid && !t) { await home(); return null; }
    tab = 'map'; if (tid && id !== FILES) { text = await bb.brainRead(id, tid).catch(e => { bad(e); return { lesson: '', notes: '', rel: '' }; }); noteBox.value = text.notes; noteSaid.textContent = ''; }
    at = { m: id, t: tid ?? null, chat, page }; await chatOn({ m: id, t: tid ?? null }, filesOf(m, t)); return t ?? true;
  }
  async function talk(id, tid) { const t = await go(id, tid, false, false); if (!t) return false; if (tid && !t.seen) await mark(id, { ...t, seen: now() }); paint(); onTalk(); return true; } // in Notebook, with the window to itself
  async function teach(id, tid) { // Talk with AI: a new chat has the request in its box already, to send or change
    if (!await talk(id, tid)) return; const c = chats.now, box = c.ui.box, m = here(), t = topic(); if (c.log.length || box.value || !m) return;
    box.value = askOf(m)[id === FILES ? 'file' : 'teach'](t?.title ?? m.name); box.dispatchEvent(new Event('input', { bubbles: true })); box.focus();
  }
  async function openTopic(id, tid) { const t = await go(id, tid, true, true); if (!t) return; if (!t.seen) await mark(id, { ...t, seen: now() }); paint(true); }
  // a faded branch: a topic of another subject that goes with this one. Exploring it puts it on the map, in its own subject; once it is there the branch leads to it
  async function sugMenu(b) {
    const M = modOf(b.dataset.m), t = M?.topics.find(t => t.id === b.dataset.t), l = t?.links[+b.dataset.i]; if (!l) return; const p = placeOf(places(mods), l.to); if (p) return focus(p.m.id, p.t?.id);
    menu(b, [{ v: 'add', name: 'Explore it', icon: 'spark' }, { v: 'no', name: 'Not now', icon: 'x' }], async v => {
      try {
        if (v === 'no') { await bb.brainLink(M.id, t.id, t.links.filter(x => x !== l)); await load(); return paint(); }
        const i = l.to.indexOf(' > '), name = l.to.slice(0, i), m = mods.find(m => m.name.toLowerCase() === name.toLowerCase()), id = m?.id ?? await bb.brainNew({ name, src: null, lang: M.lang, topics: [] }), [tid] = await bb.brainAdd(id, [{ title: l.to.slice(i + 3) }]); fresh.add(tid); await load(); return focus(id, tid);
      } catch (e) { bad(e); }
    });
  }
  // the AI adds topics under it. Its chat works out of sight; when it added nothing, the chat opens to show why
  async function explore(id, tid, what = 'explore') { // for a file: it writes the file's context; for no file: the handoff. what = links: topics from other subjects
    const from = tab; if (!await go(id, tid, at.chat, false)) return; tab = from; fold(id, false); if (tid) fold(tid, false); const c = chats.now, m = here(), hand = id === FILES && !tid, was = ctx.handoff.at;
    if (say(hand ? askOf(m).hand() : id === FILES ? askOf(m).context(topic().x.file) : askOf(m)[what](tid ? topic().title : m.name))) { if (c.turn) runs.set(c.id, { m: id, t: tid ?? null, n: 0, was }); else at.chat = true; } paint(); // no turn = no AI is set up, and the chat says so
    reveal();
  }
  // the plus at a tip of the map: type a topic there, or let the AI add some. The box stays for the next one
  function grow(m, up, part) { fold(m, false); if (up) fold(up, false); adding = { m, up, part, text: '' }; paint(); page.querySelector('#bnew')?.focus(); }
  function growEnd() { if (!adding) return; adding = null; page.querySelector('.bnew')?.remove(); was = ''; lines(); }
  async function growAdd() {
    const a = adding, M = modOf(a.m), title = a.text.replace(/\s+/g, ' ').trim(); if (!title || !M) return growEnd(); let l; try { l = checkTopics([{ title, part: a.part }], M.topics); } catch { return toast('This topic is there already.', 'warn'); }
    a.text = ''; try { for (const id of await bb.brainAdd(a.m, l, a.up)) fresh.add(id); } catch (e) { a.text = title; return bad(e); } await load(); paint(); page.querySelector('#bnew')?.scrollIntoView({ block: 'nearest' });
  }
  // its place on the map, with its drop down open
  async function focus(id, tid) {
    await saveNote(); tab = 'map'; if (at.m !== id || at.t !== (tid ?? null)) at = { m: id, t: tid ?? null, chat: false, page: false }; else at.page = false;
    if (tid) fold(id, false); for (let t = topic(); t?.up; t = here().topics.find(x => x.id === t.up)) fold(t.up, false); paint(); const b = reveal(); if (b) drop(b);
  }
  // nothing is picked on the map any more: after Esc, a click beside the titles, or a click on a title (which has its menu then)
  function letGo() { if (!at.m || at.page || linking || tab !== 'map') return; at = { m: null, t: null, chat: false, page: false }; for (const b of page.querySelectorAll('.bnode.on')) b.classList.remove('on'); lines(); paintSide(); }
  const nodeOf = (m, t) => page.querySelector(`.bnode[data-m="${m}"]${t ? `[data-t="${CSS.escape(t)}"]` : ':not([data-t])'}`);
  function reveal() { const b = nodeOf(at.m, at.t); b?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return b; }
  const mark = async (id, t) => { if (id === FILES) return; const m = modOf(id), i = m?.topics.findIndex(x => x.id === t.id) ?? -1; if (i < 0) return; m.topics[i] = t; try { await bb.brainMark(id, t); } catch (e) { bad(e); } };
  const say = s => { const c = chats.now; if (!c) return false; if (!c.ui.say(s)) { toast('The AI is still answering. Try again when it is done.', 'warn'); return false; } paint(); return true; };
  const writeLesson = () => say(askOf(here()).lesson(topic().title));
  const busy = () => !!chats.now?.turn;

  // ---- a new title: it is on the map at once, with its drop down open. A PDF starts exploring by itself
  async function begin(name, src = null) {
    name = name.replace(/\s+/g, ' ').trim().slice(0, 80); if (!name) return;
    const was = mods.find(m => m.name.toLowerCase() === name.toLowerCase()); if (was) return focus(was.id);
    let id; try { id = await bb.brainNew({ name, src, lang: lang(), topics: [] }); } catch (e) { return bad(e); }
    if (src) await bb.ctxTopics(src.key, [name], { file: src.name, kind: 'pdf' }).catch(bad); // the map shows which PDF it came from
    await load(); return src ? explore(id) : focus(id);
  }

  // ---- ready maps of exams (presets/): pick some, look at every topic first
  async function presets() {
    let l; try { l = await bb.presets(); } catch (e) { return bad(e); } const d = document.createElement('dialog'), g = lang(), leaves = t => t.kids.flatMap(k => [k.title[g], ...leaves(k)]), group = p => p.own ? 'Yours' : p.group; d.className = 'pop wide presets'; d.setAttribute('aria-label', 'Add a preset');
    const there = p => mods.some(m => m.preset?.id === p.id || m.name.toLowerCase() === p.name[g].toLowerCase());
    const row = (p, i, on) => `<li><div class="psrow"><label><input type="checkbox" value="${p.id}"${there(p) ? ' disabled' : on ? ' checked' : ''}><span class="pt">${esc(p.name[g])}</span></label><small>${there(p) ? 'On the map' : `${p.count} topics`}</small>${p.own ? `<button type="button" class="btn ghost sq" data-un="${p.id}" aria-label="Remove this preset" title="Remove this preset">${icon('trash')}</button>` : ''}<button type="button" class="btn ghost sq" data-see aria-expanded="false" aria-controls="ps${i}" aria-label="See the topics" title="See the topics">${icon('next')}</button></div>
      <div class="pssee pt" id="ps${i}" hidden>${p.parts.map(x => `<h3>${esc(x.title[g])}</h3><dl>${x.topics.map(t => `<div><dt>${esc(t.title[g])}</dt><dd>${esc(leaves(t).join(', '))}</dd></div>`).join('')}</dl>`).join('')}</div></li>`;
    d.innerHTML = `<form method="dialog"><div class="pophead"><span>Add a preset</span><span class="grow"></span><button class="btn ghost sq" type="button" data-a="no" aria-label="Close">${icon('x')}</button></div><p>A ready map of an exam, down to the smallest topic. Everything starts as Unexplored.</p>
      <div class="pslist"></div><div class="pserr" role="alert"></div>
      <div class="row end"><button type="button" class="btn" data-a="file">${icon('plus')}From a file</button><button type="button" class="link" data-a="how">How to write one</button><span class="grow"></span><button class="btn primary" value="ok" disabled>Add to the map</button></div></form>`;
    const picked = () => [...d.querySelectorAll(':checked')].map(x => x.value), ready = () => { d.querySelector('.primary').disabled = !picked().length; }; d.onchange = ready;
    const draw = (on = []) => { d.querySelector('.pslist').innerHTML = [...new Set(l.map(group))].map(n => `<h2>${n}</h2><ul>${l.map((p, i) => group(p) === n ? row(p, i, on.includes(p.id)) : '').join('')}</ul>`).join('') || '<p>There are no presets yet.</p>'; ready(); };
    const again = async (on = []) => { const was = picked(); l = await bb.presets(); draw([...was, ...on]); };
    async function fromFile() {
      const { added, failed } = await bb.presetAdd(); if (!added.length && !failed.length) return; await again(added);
      d.querySelector('.pserr').innerHTML = failed.map(x => `<div><span class="pt">${esc(x.file)}</span> <span>was not added:</span><ul>${x.lines.slice(0, 6).map(s => `<li>${esc(s)}</li>`).join('')}${x.lines.length > 6 ? `<li>${x.lines.length - 6} more mistakes</li>` : ''}</ul></div>`).join(''); d.querySelector(`[value="${added[0]}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    d.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'no') return d.close(''); if (a === 'file') return fromFile().catch(bad); if (a === 'how') return bb.openLink('https://github.com/Ray0737/Blackbird/blob/main/presets/HANDOFF.md').catch(bad);
      const un = e.target.closest('[data-un]'); if (un) return bb.presetDrop(un.dataset.un).then(() => again()).catch(bad); // the file goes to the recycle bin, and a map made from it stays
      const b = e.target.closest('[data-see]'); if (!b) return; const box = d.querySelector(`#${b.getAttribute('aria-controls')}`); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden));
    };
    d.addEventListener('close', async () => {
      d.remove(); if (d.returnValue !== 'ok' || !picked().length) return; let ids; try { ids = await bb.brainPreset(picked(), g); } catch (e) { bad(e); } await load();
      for (const id of ids ?? []) for (const t of modOf(id)?.topics ?? []) if (under(modOf(id), t.id).length) fold(t.id, true); // only the chapters show at first
      if (ids?.length) at = { m: ids[0], t: null, chat: false, page: false }; paint(); if (ids?.length) reveal();
    }, { once: true });
    draw(); document.body.append(d); d.showModal();
  }

  // ---- a topic from the + of any chat: by hand in a small popup, or added by the AI of Notebook and the Calendar
  const named = (m, s) => { const w = String(s ?? '').trim().toLowerCase(), t = m.topics.find(t => t.title.toLowerCase() === w); if (!t) throw new Error(`${m.name} has no topic called ${s}: see brain_info`); return t; };
  // the AI changes a module, from any chat. Removing always asks the user first
  async function edit({ module, rename, remove, topics = [] }) {
    await load(); const w = String(module ?? '').trim().toLowerCase(), m = mods?.find(m => m.name.toLowerCase() === w); if (!m) throw new Error(`There is no module called ${module}: see brain_info`);
    if (!Array.isArray(topics) || topics.length > 100) throw new Error('topics must be a list of at most 100');
    const set = [], gone = []; for (const x of topics) { const t = named(m, x?.topic); if (x.remove === true) gone.push(t); else set.push({ id: t.id, title: x.rename, part: x.part, up: x.under === undefined ? undefined : x.under ? named(m, x.under).id : '' }); }
    if (rename === undefined && !set.length && !gone.length && remove !== true) throw new Error('Nothing to change: send rename, topics or remove');
    await saveNote(); if (rename !== undefined || set.length) await bb.brainEdit(m.id, { name: rename, topics: set });
    const out = { module: rename ?? m.name, changed: set.length };
    if (remove === true || gone.length) {
      await load(); paint(); const names = remove === true ? [out.module] : gone.map(t => modOf(m.id).topics.find(x => x.id === t.id)?.title ?? t.title);
      const yes = await ask({ title: 'The AI wants to remove this from your Brain', text: `<b class="pt">${esc(names.slice(0, 12).join(', '))}${names.length > 12 ? ` +${names.length - 12}` : ''}</b><span>, with every topic under it. Their lessons and your notes go to the recycle bin.</span>`, ok: 'Remove', danger: true, wait: 50000 }); // the AI waits a minute at most
      if (yes) { await saveNote(); if (remove === true) await bb.brainDrop(m.id); else for (const t of gone) { await load(); if (modOf(m.id)?.topics.some(x => x.id === t.id)) await bb.brainDrop(m.id, t.id); } } // one that went with the topic above it is passed over
      out[yes ? 'removed' : 'kept'] = names; if (!yes) out.note = 'The user did not agree to remove these, so they are still there.';
    }
    await load(); paint(); return out;
  }
  async function addTo({ module, topics, under: top }) {
    await load(); if (!place?.ok) throw new Error('Set up your Brain first: open Brain in the sidebar.'); const name = String(module ?? '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!name) throw new Error('module is missing');
    const m = mods.find(m => m.name.toLowerCase() === name.toLowerCase()), l = topics?.length ? checkTopics(topics, m?.topics) : []; if (m && !l.length) throw new Error('This module is there already.');
    const up = top ? m ? named(m, top).id : '' : '', id = m?.id ?? await bb.brainNew({ name, src: null, lang: lang(), topics: [] }); if (l.length) for (const t of await bb.brainAdd(id, up ? l.map(t => ({ ...t, part: '' })) : l, up)) fresh.add(t); fold(id, false); if (up) fold(up, false); await load(); paint(); return { module: m?.name ?? name, added: l.map(t => t.title) };
  }
  async function newTopic() {
    await load(); if (!place?.ok) return toast('Set up your Brain first: open Brain in the sidebar.', 'warn');
    const d = document.createElement('dialog'), had = mods, pick = (on && modOf(at.m) && at.m !== FILES ? at.m : mods[0]?.id) ?? ''; d.className = 'pop planpop'; d.setAttribute('aria-label', 'New topic');
    const opt = (v, n, c) => `<label><input type="radio" name="mod" value="${v}"${v === pick ? ' checked' : ''}><i class="kdot" style="background:${c}"></i><span>${n}</span></label>`;
    d.innerHTML = `<form method="dialog"><div class="phead"><input name="title" maxlength="120" placeholder="What is it?" aria-label="Title" autocomplete="off"><button class="btn ghost sq" type="button" data-a="no" aria-label="Close">${icon('x')}</button></div>
      <h2>Goes in</h2><div class="kinds mods" role="radiogroup" aria-label="Goes in">${mods.map((m, i) => opt(m.id, `<b class="pt">${esc(m.name)}</b>`, COLORS[i % COLORS.length])).join('')}${opt('', 'A new module', 'var(--mute)')}</div>
      <div class="row end"><span class="grow"></span><button class="btn primary" value="ok" disabled>Save</button></div></form>`;
    const name = d.querySelector('[name=title]'); name.oninput = () => { d.querySelector('.primary').disabled = !name.value.trim(); }; d.querySelector('[data-a=no]').onclick = () => d.close('');
    d.addEventListener('close', async () => { d.remove(); const t = name.value.trim(), m = had.find(m => m.id === d.querySelector('[name=mod]:checked').value); if (d.returnValue !== 'ok' || !t) return; try { const r = await addTo(m ? { module: m.name, topics: [{ title: t }] } : { module: t }); if (!on) toast(`${t} is on the map${m ? `, in ${r.module}` : ''}.`); } catch (e) { bad(e); } }, { once: true });
    document.body.append(d); d.showModal(); name.focus();
  }

  // ---- which files belong to which topics
  async function link(x) { await shared.flush(); tab = 'map'; linking = x.key; at = { m: FILES, t: fid(x), chat: false, page: false }; paint(true); reveal(); }
  async function toggle(b) { const x = ctx.list.find(x => x.key === linking), m = modOf(b.dataset.m), t = m?.topics.find(t => t.id === b.dataset.t); if (!x || m?.id === FILES) return; const r = relOf(m, t), l = x.topics.includes(r) ? x.topics.filter(s => s !== r) : [...x.topics, r]; try { await bb.ctxTopics(x.key, l); } catch (e) { return bad(e); } ctx = await bb.ctx(); paint(); }
  async function addFiles(stay) { try { const r = await bb.ctxAdd(); if (r.failed.length) toast(r.failed[0], true); await load(); paint(); if (stay) { await shared.pick(r.added.length === 1 ? r.added[0] : null); } else if (r.added.length === 1) focus(FILES, r.added[0].slice(0, 32)); } catch (e) { bad(e); } }
  // a line from each file to each of its topics, drawn behind the map. A topic that is folded away is shown by the one above it
  let hot = null;
  // next to the files a line is a short curve. Farther away it goes around the other topics: up in the gap beside the files, along under the titles and down beside its own part
  const road = (pts, r = 9) => { let d = `M${pts[0]}`; for (let i = 1; i < pts.length - 1; i++) { const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]], go = q => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, k = Math.min(r, l / 2) / l; return [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]; }; d += `L${go(p)}Q${c} ${go(n)}`; } return d + `L${pts.at(-1)}`; };
  // where something is on the map, from its layout: a topic that is still sliding in counts as already there
  const spot = (el, box) => { let x = 0, y = 0; const w = el.offsetWidth, h = el.offsetHeight; for (; el && el !== box; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; } return { l: x, r: x + w, t: y, b: y + h, x: x + w / 2, y: y + h / 2 }; };
  // the lines of one title: out of its ring, across to each part, from dot to dot, and a bend to each topic under another. Every end is 1px inside a ring or a dot, and the dots are on top, so no joint shows a gap
  const UL = 10; // the space left of the topics, as in style.css
  function treeOf(col, box) {
    const ring = spot(col.querySelector('.bring'), box), ends = [], tips = [], cols = new Map(); let d = '';
    let faint = '';
    for (const ul of col.querySelectorAll('ul')) { const up = []; for (const li of ul.children) {
      const b = li.querySelector('.bdot'), k = Number(li.style.getPropertyValue('--d')) || 0; if (!b) { if (li.matches('.btip')) tips.push(li.firstChild); else if (!li.matches('.bpart')) ends.push(li); continue; }
      const p = spot(b, box); up.length = Math.min(up.length, k); p.t++; p.b--; const from = up.findLast(Boolean); if (li.matches('.bsug')) { faint += road([[from.x, from.b], [from.x, p.y], [p.l + 1, p.y]], 6); continue; } up[k] = p;
      if (from && k) d += road([[from.x, from.b], [from.x, p.y], [p.l + 1, p.y]], 7); else cols.set(p.x, [...cols.get(p.x) ?? [], p]);
    } }
    const rail = ring.b + 10; // one line down from the ring, and along it to the parts beside the first
    for (const [x, l] of cols) { l.sort((a, b) => a.y - b.y); d += x === ring.x ? `M${x} ${ring.b - 1}V${l[0].t}` : road([[ring.x, rail], [x, rail], [x, l[0].t]], 7); for (let i = 1; i < l.length; i++) d += `M${x} ${l[i - 1].b}V${l[i].t}`; }
    for (const li of ends) { const p = spot(li, box), x = ring.x + Math.round(p.l - spot(col.querySelector('ul'), box).l - UL), l = cols.get(x); d += road([[x, l ? l.at(-1).b : ring.b - 1], [x, p.y], [x + 10, p.y]], 7); } // a line of words, such as Exploring…
    let tip = ''; for (const b of tips) { const p = spot(b, box), l = cols.get(p.x); tip += l ? `M${p.x} ${l.at(-1).b}V${p.t + 1}` : p.x === ring.x ? `M${p.x} ${ring.b - 1}V${p.t + 1}` : ''; } // on to the plus at the end, while you point at the title
    return `<g><path class="tip" d="${tip}"/><path class="faint" d="${faint}"/><path d="${d}"/></g>`;
  }
  function lines() {
    const svg = page.querySelector('.blinks'), box = page.querySelector('.bpath'); if (!svg || !mods) return; /* mods is null until the folder is read, and again when it changes while another page is open */ const o = box.getBoundingClientRect(), map = places(mods), pick = linking ? { m: FILES, t: linking.slice(0, 32) } : hot ?? (at.m ? { m: at.m, t: at.t } : null), near = new Set(); const tree = page.querySelector('.btree'), over = page.querySelector('.blinks.over'), all = [svg, tree, over]; for (const v of all) { v.setAttribute('width', 0); v.setAttribute('height', 0); } const size = [box.scrollWidth, box.scrollHeight]; for (const v of all) { v.setAttribute('width', size[0]); v.setAttribute('height', size[1]); } tree.innerHTML = [...page.querySelectorAll('.bcol:not(.bfiles)')].map(c => treeOf(c, box)).join(''); tree.children[tipOn]?.classList.add('on'); /* measured without the lines: they would keep the map as wide as it once was */ let html = '', high = ''; // high = the lines that go around, in front of the ones they cross
    const gap = page.querySelector('.bcol:not(.bfiles)')?.getBoundingClientRect().left - o.left - 10;
    for (const x of files()) for (const r of x.topics) {
      const p = placeOf(map, r), a = nodeOf(FILES, fid(x)); if (!p || !a) continue; let t = p.t, b; while (!(b = nodeOf(p.m.id, t?.id)) && t) t = p.m.topics.find(y => y.id === t.up); if (!b) continue;
      const is = pick && (pick.m === FILES ? pick.t === fid(x) : pick.m === p.m.id && (pick.t ? pick.t === p.t?.id : true)), A = spot(a.querySelector('.pt'), box), B = spot(b.querySelector('.bdot') ?? b, box), x1 = A.r + 6, y1 = spot(a, box).y, x2 = B.l, y2 = B.y, /* from the name to the dot, behind both */ k = Math.max(30, (x2 - x1) * .45), ul = b.closest('ul'), top = page.querySelector('.bparts')?.getBoundingClientRect().top - o.top + 20, side = ul ? ul.getBoundingClientRect().left - o.left + 7 : B.l - 14, far = top && side - gap > 60;
      if (is) near.add(a).add(b); const one = `<path d="${far ? road([[is ? spot(a, box).r : x1, y1], [gap, y1], [gap, top], [side, top], [side, y2], [x2, y2]]) : `M${x1} ${y1}C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}`}" style="--c:${COLORS[mods.indexOf(p.m) % COLORS.length]}"${is ? ' class="is"' : ''}/>`; if (far) high += one; else html += one;
    }
    svg.innerHTML = html; over.innerHTML = high; for (const v of [svg, over]) v.classList.toggle('some', near.size > 0); for (const b of page.querySelectorAll('.bnode')) b.classList.toggle('near', near.has(b));
  }
  let tipOn = -1; // the title you point at shows the plus at its tips
  const tipsOf = e => { const c = e.target.closest?.('.bcol:not(.bfiles)'), i = c ? [...page.querySelectorAll('.bcol:not(.bfiles)')].indexOf(c) : -1; if (i === tipOn) return; tipOn = i; [...page.querySelector('.btree')?.children ?? []].forEach((g, k) => g.classList.toggle('on', k === i)); };
  page.addEventListener('pointerover', tipsOf); page.addEventListener('focusin', tipsOf);
  page.addEventListener('pointerover', e => { const b = e.target.closest('.bnode'), h = b ? { m: b.dataset.m, t: b.dataset.t ?? null } : null; if (h?.m === hot?.m && h?.t === hot?.t) return; hot = h; lines(); });
  page.addEventListener('pointerleave', () => { hot = null; tipOn = -1; lines(); });
  new ResizeObserver(() => lines()).observe(view);

  // ---- painting
  const crumbs = (...l) => l.map(([t, go, own], i) => `${i ? icon('next', 'bsep') : ''}${go ? `<button type="button" class="bcr" data-b="${go}"><span${own ? '' : ' class="pt"'}>${esc(t)}</span></button>` : `<b${own ? '' : ' class="pt"'}>${esc(t)}</b>`}`).join('');
  const infoRow = t => { const s = stateOf(t, now()), r = t.runs.at(-1); return [`<span>${STATES[s]}</span>`, r ? `<span>Last quiz ${r.right} of ${r.total}</span>` : '', s === 'known' && t.due ? `<span>Review on ${day(t.due)}</span>` : ''].filter(Boolean).join(''); };

  const busyAt = (m, t) => [...runs.values()].some(r => r.m === m && r.t === t);
  const titles = (t = `${first.title}\n${first.draft}`) => [...new Set(t.split(/[\n,]/).map(l => l.replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean))].slice(0, 10);
  // the bubbles: + (or Enter, or a comma) makes what you typed one and starts the next; x takes one out, Backspace in an empty one takes the last
  const bubbles = () => titles(first.title).map((t, i) => `<span class="bchip"><span class="pt">${esc(t)}</span><button type="button" data-un="${i}" title="Remove ${esc(t)} from the list" aria-label="Remove ${esc(t)} from the list">${icon('x')}</button></span>`).join('');
  const setTitles = (l, draft = '') => { Object.assign(first, { title: l.join('\n'), draft }); const i = page.querySelector('#bfirst'); i.value = draft; page.querySelector('[data-bubbles]').innerHTML = bubbles(); page.querySelector('[data-titles]').innerHTML = madeTitles(); i.focus(); };
  // what Create makes, as the folder will look: a folder for each title, which follows what you type
  const made = (ic, name, what, deep = 0, own = true) => `<li${deep ? ' class="in"' : ''}>${icon(ic)}<span${own ? ' class="pt"' : ''}>${esc(name)}</span>${what ? `<small>${what}</small>` : ''}</li>`;
  const madeTitles = () => titles().map(t => made('open', t, 'Its topics and your notes', 1)).join('') || made('open', 'Each title', 'Its topics and your notes', 1, false);
  // the first page: what goes where, before anything is written
  const startHTML = () => `<form class="bset">
      <div class="brow bwhere"><div class="fld"><h2>Folder</h2><p>${place ? `<span class="pt">${esc(place.path)}</span>` : 'No folder chosen'}</p></div><button type="button" class="btn" data-b="folder">${place ? 'Choose another folder' : 'Choose a folder'}</button></div>
      ${handFields({ working: first.working || ctx.handoff.working }, 1)}${row('Learn first', 'Type one, then + for the next.', `<div class="bchips"><span data-bubbles>${bubbles()}</span><input id="bfirst" data-s="draft" maxlength="80" placeholder="Physics M.5" autocomplete="off" spellcheck="false" value="${esc(first.draft)}"><button type="button" data-addt title="Add another" aria-label="Add another">${icon('plus')}</button></div>`, 'bfirst')}
      ${row('What it makes', 'Everything stays in one folder on your computer.', `<div class="bmake"><ul>${made('open', 'brain', '')}${made('notes', 'HANDOFF.md', 'What you are doing, for every AI to read', 1)}${made('open', 'context', 'A page on each file you add', 1)}</ul><ul data-titles>${madeTitles()}</ul></div>
        <div class="bmf"><p>${place ? 'Nothing is saved until you press this.' : 'Choose a folder at the top first.'}</p><button class="btn primary"${place ? '' : ' disabled'}>Create my Brain</button></div>`)}</form>`;
  function mapHTML() {
    if (!place?.ok) return startHTML();
    const all = mods.map(m => tally(m, now())), sum = k => all.reduce((n, x) => n + x[k], 0), L = linking && ctx.list.find(x => x.key === linking);
    return `<div class="btop">${L ? `<div class="blinking"><p><span>Click every topic this file is about:</span> <b class="pt">${esc(L.name)}</b></p><button type="button" class="btn primary" data-b="linked">Done</button></div>` : `<form class="badd"><label for="btitle">What do you want to know?</label><div class="row"><input class="bfill" id="btitle" maxlength="80" placeholder="e.g. Physics M.5, Python, Linear algebra" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-b="pdf">${icon('page')}From a PDF</button><button type="button" class="btn" data-b="addfiles">${icon('plus')}Add context file</button><button type="button" class="btn" data-b="presets">${icon('learn')}Add a preset</button><button class="btn primary">Add to the map</button></div></form>`}</div>
      <div class="bstats">${Object.entries(STATES).map(([k, n]) => `<span><i class="bdot ${k}"></i><b>${sum(k)}</b> <span>${n}</span></span>`).join('')}<span><i class="bweak"></i><b>${mods.reduce((n, m) => n + m.topics.filter(isWeak).length, 0)}</b> <span>Weak</span></span><span class="grow"></span>${!L && (mods.length || files().length) ? SELECT : ''}<button type="button" class="btn" data-b="big" aria-pressed="${big}">${icon(big ? 'x' : 'fit')}<span>${big ? 'Exit full screen' : 'Full screen'}</span></button></div>
      <div class="bmap${L ? ' linking' : ''}"><div class="bpath"><svg class="blinks" aria-hidden="true"></svg><svg class="btree" aria-hidden="true"></svg><svg class="blinks over" aria-hidden="true"></svg>${filesHTML()}${mods.map(colHTML).join('') || '<p class="bempty">Type a title above, or add a preset for an exam. It goes here, and you click it to talk with the AI or explore more.</p>'}</div></div>
      <p class="bsub bsaved"><span>Saved in</span> <span class="pt">${esc(place.name)}/brain</span> <button type="button" class="link" data-b="folder">Change folder</button></p>`;
  }
  function filesHTML() {
    const l = files();
    return `<section class="bcol bfiles"><div class="bfh"><span>Files</span></div><div class="bring"><span>${l.length}</span></div><ul>${l.map(x => `<li><button type="button" class="bnode${at.m === FILES && at.t === fid(x) ? ' on' : ''}" data-sel="${FILES}/${fid(x)}" data-b="drop" data-m="${FILES}" data-t="${fid(x)}" aria-haspopup="menu" data-n="${esc(x.name)}">${icon(x.kind === 'design' ? 'make' : x.kind === 'pdf' ? 'page' : 'notes', 'bfi')}<span class="pt">${esc(x.name || 'No name')}</span>${icon('down', 'bcaret')}</button>${busyAt(FILES, fid(x)) ? '<small class="busy">Writing its context…</small>' : x.text ? '' : '<small class="bnoctx">No context yet</small>'}</li>`).join('') || '<li class="bnone">Add a file to see which topics it is about</li>'}</ul></section>`;
  }
  function colHTML(m, i) {
    const n = tally(m, now()), got = n.known + n.review, all = m.topics.length, map = places(mods); let part = '', hide = Infinity;
    const shut = folds.has(m.id), parts = [], names = [], faded = [], plus = (t, name) => `<button type="button" class="bplus" data-b="grow" data-m="${m.id}" ${t ? `data-t="${esc(t)}"` : `data-part="${esc(name)}"`} title="${t ? 'Add a topic under this one' : 'Add a topic here'}" aria-label="${t ? 'Add a topic under this one' : 'Add a topic here'}">${icon('plus')}</button>`;
    const fresh1 = deep => `<li class="bnew" style="--d:${Math.min(deep, 5)}"><div><i class="bdot new"></i><input id="bnew" class="bfill" maxlength="120" placeholder="New topic" aria-label="New topic" autocomplete="off" spellcheck="false"><button type="button" data-b="growai" title="Let the AI add topics" aria-label="Let the AI add topics">${icon('spark')}</button></div></li>`, typing = adding?.m === m.id ? adding : null; // a wide column puts its parts side by side. faded = the suggestions, which come after the topics under the same one
    for (const { t, deep, kids } of tree(m)) {
      while (faded.length && faded.at(-1).deep >= deep) parts.at(-1).push(faded.pop().html); if (deep > hide) continue; hide = folds.has(t.id) ? deep : Infinity; const s = stateOf(t, now()); if (!parts.length || !deep && t.part !== part) { part = t.part; names.push(part); parts.push([part ? `<li class="bpart pt">${esc(part)}</li>` : '']); }
      parts.at(-1).push(`<li style="--d:${Math.min(deep, 5)}"${fresh.has(t.id) ? ' class="grew"' : ''}>${kids || t.links.length ? `<button type="button" class="bfold" data-b="fold" data-t="${esc(t.id)}" aria-label="Fold or unfold" aria-expanded="${!folds.has(t.id)}">${icon(folds.has(t.id) ? 'next' : 'down')}</button>` : ''}<div class="bnl"><button type="button" class="bnode${m.id === at.m && t.id === at.t ? ' on' : ''}" data-sel="${m.id}/${esc(t.id)}" data-b="drop" data-m="${m.id}" data-t="${esc(t.id)}" aria-haspopup="menu" data-n="${esc(t.title)}"><i class="bdot ${s}" role="img" aria-label="${STATES[s]}"></i><span class="pt">${esc(t.title)}</span>${isWeak(t) ? WEAK : folds.has(t.id) && under(m, t.id).some(isWeak) ? WEAKIN : ''}${icon('down', 'bcaret')}</button>${plus(t.id)}</div>${busyAt(m.id, t.id) ? '<small class="busy">Exploring…</small>' : ''}</li>`);
      if (!folds.has(t.id) && t.links.length) faded.push({ deep, html: t.links.map((l, i) => { const j = l.to.indexOf(' > '), p = placeOf(map, l.to); return `<li class="bsug${p ? ' there' : ''}" style="--d:${Math.min(deep + 1, 5)}${p ? `;--c:${COLORS[mods.indexOf(p.m) % COLORS.length]}` : ''}"><button type="button" data-b="sug" data-m="${m.id}" data-t="${esc(t.id)}" data-i="${i}" aria-haspopup="menu" title="${esc(l.why)}"><i class="bdot ${p?.t ? stateOf(p.t, now()) : 'new'}"></i><span class="pt">${esc(l.to.slice(j + 3))}</span><small class="pt">${esc(l.to.slice(0, j))}</small></button></li>`; }).join('') });
      if (typing?.up === t.id) faded.push({ deep, html: fresh1(deep + 1) });
    }
    while (faded.length) parts.at(-1).push(faded.pop().html);
    if (busyAt(m.id, null)) parts.push(['<li><small class="busy">Exploring…</small></li>']); else if (!all && !typing) parts.push(['<li class="bnone">Click the title to explore it</li>']); if (!parts.length) parts.push([]);
    return `<section class="bcol" style="--c:${COLORS[i % COLORS.length]};--p:${all ? got / all * 100 : 0}"><div class="bhl"><button type="button" class="bnode bhead${m.id === at.m && !at.t ? ' on' : ''}" data-sel="${m.id}" data-b="drop" data-m="${m.id}" aria-haspopup="menu" data-n="${esc(m.name)}"${m.name.length > 28 ? ` title="${esc(m.name)}"` : ''}><span class="pt">${esc(m.name)}</span>${shut && m.topics.some(isWeak) ? WEAKIN : ''}${icon('down', 'bcaret')}</button>${all ? `<button type="button" class="bshut" data-b="fold" data-t="${m.id}" aria-label="Fold or unfold" title="Fold or unfold" aria-expanded="${!shut}">${icon(shut ? 'next' : 'down')}</button>` : ''}</div><div class="bring"><span>${got}/${all}</span></div>
      <div class="bparts">${shut && all ? '' : parts.map((p, i) => `<ul>${p.join('')}${typing && !typing.up && typing.part === (names[i] ?? '') ? fresh1(0) : ''}${i < names.length || !all ? `<li class="btip">${plus(null, names[i] ?? '')}</li>` : ''}</ul>`).join('')}</div></section>`;
  }
  function topicHTML(m, t) {
    const s = stateOf(t, now()), l = readLesson(text.lesson), i = m.topics.indexOf(t), nx = m.topics[i + 1];
    const from = m.src ? 'Written by AI from your PDF. Boxes marked as not from it may need a check.' : 'Written by AI with no source, so check anything important. You can edit the file.';
    return `<article class="blesson" style="--c:${COLORS[mods.indexOf(m) % COLORS.length]}"><h1 class="pt">${esc(t.title)}</h1>${l.summary ? `<p class="bsum pt">${esc(l.summary)}</p>` : ''}<p class="bstate">${dot(s)}${infoRow(t)}</p>
      ${t.again.length ? `<div class="bagain"><span>Missed last time</span><ul class="pt">${t.again.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
      ${l.body ? `<div class="ai lesson">${lessonHTML(l.body, { lang: m.lang })}</div>${from ? `<p class="bsub bfrom">${from}</p>` : ''}
        <div class="bend"><p>${s === 'known' ? 'You know this one. It comes back for a quick review.' : 'Get 80% in a quiz to mark this as Known.'}</p><div class="row"><button type="button" class="btn primary" data-b="quiz">${icon('exam')}Quiz me</button>${nx ? `<button type="button" class="btn" data-b="topic" data-m="${m.id}" data-t="${esc(nx.id)}"><span>Next:</span> <span class="pt">${esc(nx.title)}</span></button>` : ''}</div></div>`
      : busy() ? '<div class="bwait"><p class="busy">Writing the lesson…</p></div>' : `<div class="bwait"><p class="bsub">No lesson yet.</p><button type="button" class="btn primary" data-b="write">Write the lesson</button></div>`}</article>`;
  }
  let was = '';
  function paint(top = false) {
    if (!on || !mods && place?.ok) return; const m = here(), t = topic(), full = !(at.page && t);
    if (big && !(full && tab === 'map' && place?.ok)) big = false; view.classList.toggle('big', big); document.body.classList.toggle('bigmap', big);
    hd.hidden = !full; hd.firstChild.textContent = place?.ok ? 'Brain' : 'Set up your Brain'; hd.lastChild.innerHTML = [['map', 'Map'], ['hand', 'Handoff'], ['files', 'Files']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${tab === k}" data-b="tab" data-v="${k}">${n}</button>`).join('');
    bar.innerHTML = full ? `${at.chat && m && tab === 'map' ? `${crumbs(...(t ? [[m.name, null, m.id === FILES], [t.title]] : [[m.name]]))}` : ''}<span class="grow"></span>${at.chat ? `<button type="button" class="btn ghost" data-b="home">${icon('x')}Close the chat</button>` : ''}`
      : `${crumbs(['Brain', 'map', true], [m.name, 'map'], [t.title])}<span class="grow"></span>${readLesson(text.lesson).body ? '<button type="button" class="btn ghost" data-b="quiz">Quiz me</button><button type="button" class="btn ghost" data-b="cards">Flashcards</button>' : ''}<button type="button" class="btn ghost sq" data-b="menu" title="More" aria-label="More" aria-haspopup="menu">${icon('dots')}</button>`;
    const html = full ? mapHTML() : topicHTML(m, t), typed = page.querySelector('.badd input')?.value, x = page.querySelector('.bmap')?.scrollLeft ?? mapX, y = page.querySelector('.bmap')?.scrollTop ?? 0, f = page.contains(document.activeElement) ? document.activeElement.closest('.bnode,input,textarea') : null; // what you were typing, and where the map was, stay
    if (html !== was || top) {
      was = html; page.innerHTML = html; fresh.clear(); mapX = x; const box = page.querySelector('.bmap'), i = page.querySelector('.badd input'); if (box) { box.scrollLeft = x; box.scrollTop = y; } if (typed && i) i.value = typed; const nb = page.querySelector('#bnew'); if (nb) nb.value = adding.text;
      if (f?.matches('input,textarea')) { const b = f.id && page.querySelector('#' + f.id); b?.focus(); b?.setSelectionRange?.(f.selectionStart, f.selectionEnd); } else if (f) nodeOf(f.dataset.m, f.dataset.t)?.focus({ preventScroll: true });
    }
    const c = full && tab !== 'map'; page.hidden = c; cx.hidden = !c; if (c) shared.set(ctx, tab, x => busyAt(FILES, x ? fid(x) : null)); view.classList.toggle('bread', !full); view.classList.toggle('bwide', full && !!place?.ok); lines(); if (top) view.scrollTop = 0; paintSide(); onLayout();
  }
  let mapX = 0;
  const openSide = new Set(); let sideAt = ''; // the titles that are open in the sidebar: going to one opens it, its arrow (or a second click) closes it
  const shown = m => { let hide = Infinity; return tree(m).filter(({ t, deep }) => { if (deep > hide) return false; hide = folds.has(t.id) ? deep : Infinity; return true; }); }; // what is folded on the map is folded in the sidebar
  function paintSide() {
    const here = `${at.m} ${at.t}`; if (here !== sideAt) { sideAt = here; openSide.add(at.m); }
    side.innerHTML = (place?.ok ? [...mods ?? [], ...(files().length ? [fileMod()] : [])] : []).map((m, i) => `<div class="tab${tab === 'map' && m.id === at.m && !at.t ? ' on' : ''}" data-b="at" data-m="${m.id}" role="button" tabindex="0"><button type="button" class="sfold" data-b="sfold" data-m="${m.id}" aria-label="Fold or unfold" aria-expanded="${openSide.has(m.id)}">${icon(openSide.has(m.id) ? 'down' : 'next')}</button><span${m.id === FILES ? '' : ' class="pt"'}>${esc(m.id === FILES && lang() === 'th' ? bbPrefs.tr(m.name) : m.name)}</span></div>${openSide.has(m.id) ? shown(m).map(({ t, deep }) => `<div class="tab btab${tab === 'map' && t.id === at.t ? ' on' : ''}" style="--d:${Math.min(deep, 4)};--c:${COLORS[i % COLORS.length]}" data-b="at" data-m="${m.id}" data-t="${esc(t.id)}" role="button" tabindex="0" title="${esc(t.title)}">${m.id === FILES ? icon(t.x.kind === 'pdf' ? 'page' : t.x.kind === 'design' ? 'make' : 'notes') : dot(stateOf(t, now()))}<span>${esc(t.title)}</span></div>`).join('') : ''}`).join('') || `<p class="none">${place?.ok ? 'Nothing on the map yet' : 'No folder chosen'}</p>`;
    side.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest' });
  }
  // dragging the empty part of the map moves it
  page.addEventListener('pointerdown', e => {
    const box = e.target.closest('.bmap'); if (!box || e.button || e.pointerType === 'touch' || e.target.closest('button') || e.offsetY > box.clientHeight) return; const x = e.clientX + box.scrollLeft, y = e.clientY + view.scrollTop + box.scrollTop; box.setPointerCapture(e.pointerId); box.classList.add('drag');
    const move = e => { box.scrollLeft = x - e.clientX; (big ? box : view).scrollTop = y - e.clientY; }, up = () => { box.classList.remove('drag'); box.removeEventListener('pointermove', move); }; box.addEventListener('pointermove', move); box.addEventListener('lostpointercapture', up, { once: true });
  });

  // ---- your notes on the topic: a file beside the lesson, saved as you type
  notesBox.innerHTML = '<textarea class="bnotes" aria-label="Your notes" placeholder="Your own notes on this topic. The tutor can read them too." spellcheck="false"></textarea><span class="nsaved" aria-live="polite"></span>';
  const noteBox = notesBox.querySelector('textarea'), noteSaid = notesBox.querySelector('.nsaved'); let noteT = 0;
  async function saveNote() { if (!noteT) return; clearTimeout(noteT); noteT = 0; const { m, t } = at, v = noteBox.value; if (!t) return; text.notes = v; try { await bb.brainNote(m, t, v); noteSaid.textContent = 'Saved'; } catch (e) { bad(e); } }
  noteBox.oninput = () => { noteSaid.textContent = ''; clearTimeout(noteT); noteT = setTimeout(saveNote, 500); };

  // ---- several at once. An id is a module, or module/topic; a file is a topic of FILES
  const unselect = selecting(view, [
    ['Mark as known', async ids => { for (const id of ids) { const [m, t] = id.split('/'), x = m !== FILES && t && modOf(m)?.topics.find(x => x.id === t); if (x && stateOf(x, now()) !== 'known') await mark(m, setKnown(x, now())); } paint(); }],
    ['Remove', async ids => {
      const l = ids.map(id => id.split('/')), whole = new Set(l.filter(([, t]) => !t).map(([m]) => m)), at0 = l.filter(([m, t]) => t && !whole.has(m)); if (!await askMany(ids.length, 'on the map will be removed, with every topic under them. Lessons, notes and contexts go to the recycle bin; your own files stay.')) return;
      await saveNote(); adding = null;
      try {
        for (const m of whole) await bb.brainDrop(m);
        for (const [m, t] of at0) { if (m === FILES) { const x = files().find(x => fid(x) === t); if (x) await bb.ctxDrop(x.key); } else { await load(); if (modOf(m)?.topics.some(x => x.id === t)) await bb.brainDrop(m, t); } } // one that went with the topic above it is passed over
      } catch (e) { bad(e); } await load(); paint();
    }, true],
  ]);

  // ---- clicks
  // what you can do with a title on the map
  function drop(b) {
    const M = modOf(b.dataset.m), t = b.dataset.t ? M?.topics.find(t => t.id === b.dataset.t) : null; if (!M) return; if (linking) return toggle(b); if (M.id === FILES) return t && fileMenu(b, t); const known = t && stateOf(t, now()) === 'known';
    menu(b, [{ v: 'talk', name: 'Talk with AI', icon: 'chat' }, { v: 'explore', name: 'Explore more', icon: 'spark' }, ...(t || M.topics.length ? [{ v: 'links', name: 'Suggest related topics', icon: 'link' }] : []),
      ...(t ? [{ v: 'known', name: known ? 'Not known yet' : 'Mark as known', icon: known ? 'reset' : 'check' }, { v: 'quiz', name: 'Quiz me', icon: 'exam' }, { v: 'page', name: t.has ? 'Lesson and notes' : 'Notes', icon: 'notes' }] : [...(M.preset ? [{ v: 'lang', name: M.lang === 'th' ? 'Change to English' : 'Change to Thai', icon: 'refresh' }] : []), { v: 'file', name: 'Show the folder', icon: 'export' }]),
      { v: 'drop', name: t ? 'Remove this topic' : 'Remove from the map', icon: 'trash' }], async v => {
      if (v === 'talk') return teach(M.id, t?.id); if (v === 'explore' || v === 'links') return explore(M.id, t?.id, v); if (v === 'page') return openTopic(M.id, t.id); if (v === 'file') return bb.showFile(`brain/${M.dir}`).catch(bad);
      if (v === 'lang') { await saveNote(); try { await bb.brainPresetIn(M.id, M.lang === 'th' ? 'en' : 'th'); } catch (e) { bad(e); } await load(); return paint(); }
      if (v === 'quiz') { if (!await talk(M.id, t.id)) return; return say(askOf(M).quiz(t.title)); }
      if (v === 'known') { await mark(M.id, known ? { ...t, known: null, due: null, step: 0 } : setKnown(t, now())); return paint(); }
      return t ? dropTopic(M, t) : dropModule(M);
    });
  }
  function fileMenu(b, t) {
    const x = t.x; menu(b, [{ v: 'talk', name: 'Talk with AI', icon: 'chat' }, { v: 'write', name: x.text ? 'Update its context' : 'Write its context', icon: 'spark' }, { v: 'link', name: 'Link to topics', icon: 'link' }, { v: 'read', name: 'Read its context', icon: 'notes' }, { v: 'open', name: 'Open the file', icon: 'open' }, { v: 'drop', name: 'Remove from the map', icon: 'trash' }], async v => {
      if (v === 'talk') return teach(FILES, t.id); if (v === 'write') return explore(FILES, t.id); if (v === 'link') return link(x); if (v === 'open') return openFile(x);
      if (v === 'read') { tab = 'files'; await shared.pick(x.key); return paint(true); }
      if (!await ask({ title: 'Remove from the map', text: `<b class="pt">${esc(x.name)}</b>: its context goes to the recycle bin. The file itself stays.`, ok: 'Remove', danger: true })) return;
      try { await bb.ctxDrop(x.key); } catch (e) { bad(e); } return home();
    });
  }
  async function act(b) {
    const { m, t } = b.dataset, M = here(); if (['tab', 'addfiles', 'pdf', 'presets', 'folder'].includes(b.dataset.b)) unselect();
    switch (b.dataset.b) {
      case 'home': return home(); case 'map': at.page = false; await saveNote(); paint(true); return reveal(); case 'sfold': if (!openSide.delete(m)) openSide.add(m); return paintSide(); case 'at': if (!t && tab === 'map' && at.m === m && !at.t && !at.page && openSide.delete(m)) return paintSide(); openSide.add(m); return focus(m, t); case 'drop': letGo(); return drop(b); case 'sug': return linking ? null : sugMenu(b); case 'topic': return openTopic(m, t);
      case 'grow': return grow(m, t ?? '', b.dataset.part ?? ''); case 'growai': { const a = adding; growEnd(); return explore(a.m, a.up || undefined); }
      case 'big': big = !big; paint(true); reveal(); return page.querySelector('[data-b="big"]').focus({ preventScroll: true });
      case 'fold': fold(t, !folds.has(t)); return paint();
      case 'folder': return pickFolder(); case 'tab': await shared.flush(); await saveNote(); linking = null; tab = b.dataset.v; if (tab !== 'map') at = { m: at.m, t: at.t, chat: false, page: false }; await load(); return paint(true);
      case 'linked': linking = null; return paint(); case 'addfiles': return addFiles(); case 'presets': return presets();
      case 'pdf': { const f = await pickPdf(); return f && begin(f.name.replace(/\.pdf$/i, ''), f); }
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
  bar.addEventListener('click', click); hd.addEventListener('click', click); side.addEventListener('click', click); side.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.tab')) { e.preventDefault(); act(e.target); } });
  page.addEventListener('click', e => { const a = e.target.closest('.lesson a'); if (a) { e.preventDefault(); return bb.openLink(a.getAttribute('href')).catch(bad); } click(e); });
  page.addEventListener('keydown', e => { if (e.target.id !== 'bnew' || e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); growAdd(); } else if (e.key === 'Escape') { e.stopPropagation(); growEnd(); } });
  document.addEventListener('click', e => { if (adding && !adding.text.trim() && !e.target.closest('.bnew,.bplus')) growEnd(); });
  page.addEventListener('click', e => { const x = e.target.closest('[data-un]'); if (x) setTitles(titles(first.title).filter((t, i) => i !== +x.dataset.un), first.draft); else if (e.target.closest('[data-addt]')) setTitles(titles()); });
  page.addEventListener('mousedown', e => { if (e.target.closest('[data-un],[data-addt]')) e.preventDefault(); }); // the box keeps its focus, so nothing moves under the mouse
  page.addEventListener('keydown', e => { if (e.target.id !== 'bfirst' || e.isComposing) return; if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); setTitles(titles()); } else if (e.key === 'Backspace' && !e.target.value && first.title) { e.preventDefault(); setTitles(titles(first.title).slice(0, -1)); } });
  page.addEventListener('paste', e => { const t = e.target.id === 'bfirst' && e.clipboardData.getData('text/plain'); if (t && /\n/.test(t.trim())) { e.preventDefault(); setTitles(titles(`${first.title}\n${first.draft}\n${t}`)); } });
  page.addEventListener('input', e => { if (e.target.id === 'bnew') adding.text = e.target.value; if (e.target.closest('.bset')) { first[e.target.dataset.s] = e.target.value; page.querySelector('[data-titles]').innerHTML = madeTitles(); } });
  page.addEventListener('submit', async e => {
    e.preventDefault(); if (e.target.matches('.bset')) { const { working } = first, l = titles(); try { await bb.brainUse(); if (working.trim()) await bb.setHandoff({ working }); } catch (e) { return bad(e); } first = { working: '', title: '', draft: '' }; await load(); for (const name of l.slice(1)) if (!mods.some(m => m.name.toLowerCase() === name.toLowerCase())) await bb.brainNew({ name, src: null, lang: lang(), topics: [] }).catch(bad); if (l.length > 1) await load(); paint(true); return l.length ? begin(l[0]) : page.querySelector('.badd input')?.focus(); }
    const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return i.focus(); i.value = ''; begin(v);
  });
  document.addEventListener('click', e => { if (on && e.target.isConnected && !e.target.closest('.bnode,.ddmenu,dialog') && !side.contains(e.target)) letGo(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && on && !e.target.closest?.('textarea,dialog')) letGo(); if (e.key !== 'Escape' || !on || e.defaultPrevented || e.target.closest?.('textarea,dialog')) return; if (linking) { linking = null; paint(); } else if (big) { big = false; paint(true); reveal(); } });


  return {
    chats, reload, flush: () => Promise.all([saveNote(), shared.flush()]),
    get topic() { return on && (at.chat || at.page) ? topic() : null; }, get wide() { return !at.chat; }, get at() { return at; }, get mods() { return mods; },
    async show(v) {
      if (v === on) return; on = v; if (!v) { unselect(); big = false; document.body.classList.remove('bigmap'); saveNote(); shared.flush(); linking = null; return; }
      await load(); if (on && at.chat) { const b = chats.now?.brain; if (b?.m !== at.m || b?.t !== at.t) await chatOn({ m: at.m, t: at.t }, filesOf(here(), topic())); } if (on) paint(); if (on) reload(); // Notebook may have shown another of these chats
    },
    openTopic, talk, home, newTopic, addTo, edit, focus,
    async openContext() { tab = 'hand'; at = { m: at.m, t: at.t, chat: false, page: false }; await load(); paint(true); },
    // a past chat from History -> false when its module or topic is not in the open folder
    async openChat(h) { const l = await load(), m = l && modOf(h.brain.m); if (!m || h.brain.t && !m.topics.some(t => t.id === h.brain.t)) return false; return await talk(m.id, h.brain.t ?? undefined) && chats.pick(h.id); },
    // what goes with a message, for the AI only
    async context(c) {
      if (!mods) await load(); const m = modOf(c.brain.m), t = m?.topics.find(t => t.id === c.brain.t); if (!m) return { files: c.files, note: null, line: '', brain: { m: c.brain.m, name: '' } };
      if (m.id === FILES && !t) return { files: [], note: null, line: `About the handoff, the page every AI reads first, and no file: never send here. Write in ${lang() === 'th' ? 'Thai' : 'English'}.`, brain: { m: FILES, name: 'Handoff' } };
      if (m.id === FILES) { const x = t?.x ?? { key: null, name: 'a file', file: '', kind: 'file' }; return { files: c.files, note: x.kind === 'file' ? null : x.key, line: `About the file "${x.file.replace(/"/g, "'")}"${x.kind === 'file' ? ', read it with read_file' : x.kind === 'pdf' ? ', a PDF' : ', a design'}. Topics it is linked to: ${x.topics?.join(', ') || 'none yet'}. Write in ${lang() === 'th' ? 'Thai' : 'English'}.`, brain: { m: FILES, name: x.file, note: x.key, kind: 'file' } }; }
      const map = places(mods), of = files().filter(x => x.topics.some(r => { const p = placeOf(map, r); return p && p.m === m && (!t || !p.t || p.t === t); })).slice(0, 10).map(x => `"${x.file.replace(/"/g, "'")}"`);
      const line = `Module "${m.name.replace(/"/g, "'")}"${t ? `, topic "${t.title.replace(/"/g, "'")}" (${STATES[stateOf(t, now())]}${t.up ? `; it is under "${m.topics.find(x => x.id === t.up).title.replace(/"/g, "'")}"` : ''}${t.about ? `; it covers: ${t.about}` : ''})` : m.topics.length ? '' : ', new, with no topics yet'}. Write in ${m.lang === 'th' ? 'Thai' : 'English'}.${m.src ? ` Its PDF is "${m.src.name}".` : ''}${m.preset?.format ? ` It is for an exam, ${m.preset.exam}: ${m.preset.format} Make quizzes like it.` : ''}${of.length ? ` Files about it: ${of.join(', ')}.` : ''}`;
      return { files: c.files, note: null, line, brain: { m: m.id, name: m.name } };
    },
    // for the tutor in Notebook: every module; for the one here: its own
    async info(c) { const l = c?.brain?.m !== FILES && modOf(c?.brain?.m) ? mods : await bb.brain(); if (!l?.length) return { modules: [], note: 'The user has no modules in their Brain yet' }; const m = c?.brain && l.find(m => m.id === c.brain.m); return m ? { ...infoOf(m, now()), otherModules: l.filter(x => x !== m).slice(0, 12).map(x => ({ module: x.name, topics: x.topics.slice(0, 40).map(t => t.title) })) } : { modules: l.slice(0, 20).map(m => infoOf(m, now())) }; },
    async tool(c, name, a) {
      if (!modOf(c.brain.m)) await load(); const m = modOf(c.brain.m); if (!m) throw new Error('That module is not in the open folder any more');
      if (m.id === FILES) throw new Error(`${name} works on a module of the map, and this chat is about a file`);
      if (name === 'add_topics') {
        const up = c.brain.t ?? '', list = checkTopics(a.topics, m.topics).map(({ title, part }) => ({ title, part: up ? '' : part })), ids = await bb.brainAdd(m.id, list, up), r = runs.get(c.id); if (r) r.n += ids.length;
        ids.forEach(id => fresh.add(id)); await load(); paint(); return { added: ids.length, note: 'They are on the map now.' };
      }
      if (name === 'suggest_links') { const { found, unknown } = checkLinks(a.links, m, c.brain.t ?? ''), r = runs.get(c.id); for (const [id, l] of found) await bb.brainLink(m.id, id, l); if (r) r.n += found.size; await load(); paint(); return { suggested: [...found.values()].flat().length, ...(unknown.length ? { notInThisModule: unknown } : {}) }; }
      const t = name === 'read_topic' && a.title ? m.topics.find(t => t.title.toLowerCase() === String(a.title).trim().toLowerCase()) : m.topics.find(t => t.id === c.brain.t); if (!t) throw new Error(a.title ? `This module has no topic called ${a.title}: see brain_info` : 'No topic is open in this chat');
      if (name === 'read_topic') { if (at.t === t.id) await saveNote(); const x = await bb.brainRead(m.id, t.id), l = readLesson(x.lesson); return { title: t.title, state: STATES[stateOf(t, now())], lesson: l.body || 'not written yet', userNotes: x.notes || 'none', ...(t.again.length ? { missed: t.again } : {}) }; }
      if (name === 'write_lesson') { const s = makeLesson(t.title, a); await bb.brainWrite(m.id, t.id, s); t.has = true; if (at.t === t.id) { text.lesson = s; paint(true); } return { saved: true, note: on && at.page && at.t === t.id ? 'The lesson is on screen now.' : 'The lesson is saved. The user opens it on the map: the topic, then Lesson and notes.' }; }
      throw new Error(`Unknown tool ${name}`);
    },
    // a quiz on a topic is finished
    async scored({ m, t }, r) { if (!modOf(m)) await load(); const x = modOf(m)?.topics.find(x => x.id === t); if (!x) return; const before = stateOf(x, now()), y = score(x, r, now()), after = stateOf(y, now()); await mark(m, y); if (after === 'known' && before !== 'known') toast('You know this one now.'); paint(); },
    // an answer ended
    async turned(id) { const r = runs.get(id); runs.delete(id); if (!on) return; if (r?.m === FILES) { ctx = await bb.ctx(); r.n = r.t ? ctx.list.find(x => fid(x) === r.t)?.text ? 1 : 0 : ctx.handoff.at !== r.was ? 1 : 0; } if (r && !r.n && at.m === r.m && at.t === r.t && !at.chat) { at.chat = true; paint(); reveal(); } else paint(); },
  };
}
