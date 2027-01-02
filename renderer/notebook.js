// The chats in Notebook. A chat owns its words and the files it works with (PDFs and designs, by key); app.js shows those files beside it.
// Every chat is a file of its own (chats/<id>.json), so several can be answered at the same time.
import { createChat } from './chat.js';

// what to press after an explanation: [button, message]
export const NEXT = () => document.documentElement.lang === 'th'
  ? [['ทดสอบฉัน', 'ออกข้อสอบเรื่องที่เพิ่งอธิบายให้หน่อย'], ['แฟลชการ์ด', 'ทำแฟลชการ์ดเรื่องที่เพิ่งอธิบายให้หน่อย'], ['อธิบายเพิ่ม', 'อธิบายเรื่องนี้เพิ่มหน่อย'], ['ไปต่อ', 'ไปส่วนถัดไปเลย']]
  : [['Quiz me', 'Quiz me on that'], ['Flashcards', 'Make flashcards from that'], ['Explain more', 'Explain that a bit more'], ['Next part', 'Go on to the next part']];
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

// home, settings, more: see chat.js. context(c) -> { files, note, line }: what the chat works with, asked for with every message.
// onShow(c): another chat is on screen now.
// The Brain has one of these for itself: its chats carry brain: { m, t }, the module and the topic they are about, and each of those has its own history
export function createNotebook({ chatBox, home, settings, more, context, onShow, brain = false, hint = 'Ask anything, say what to write on the PDF, or what to make from it, e.g. "6 slides from this for my M.5 class".' }) {
  const open = new Map(); // id -> { id, title, at, engine, sid, files, on, log, ui, turn, note, seen }
  let list = [], now = null, hidden = false;
  const saveT = new Map();
  const write = c => { clearTimeout(saveT.get(c.id)); saveT.delete(c.id); return c.log.length ? bb.saveChat(c.id, { title: c.title, at: c.at, engine: c.engine, sid: c.sid, files: c.files, on: c.on, brain: c.brain, log: c.log }) : null; }; // one with no words yet is not kept
  const save = c => { clearTimeout(saveT.get(c.id)); saveT.set(c.id, setTimeout(() => write(c), 300)); const r = list.find(x => x.id === c.id); if (r) Object.assign(r, { title: c.title, at: c.at, files: c.files }); };
  const about = (r, b) => r.brain?.m === b?.m && r.brain?.t === b?.t;
  const hist = () => { const l = list.slice().sort((a, b) => a.at - b.at).map(r => ({ ...r, cid: r.id })); for (const c of open.values()) c.ui.setHist(brain ? l.filter(r => about(r, c.brain)) : l, c.id); };
  const ready = bb.history().then(l => { list = [...l.filter(h => !h.plan && !!h.brain === brain), ...list]; hist(); });

  function make(c) {
    c = { engine: 'claude', sid: null, title: '', at: Date.now(), files: [], on: null, log: [], turn: false, note: '', seen: new Set(), ...c };
    c.ui = createChat(chatBox, { home, settings, loose: true, next: NEXT, more: () => more(c), hint,
      send: async (text, opts) => {
        const past = c.log.slice(); // the words so far, for an engine that has not seen this chat yet
        if (!past.length) { c.title = text.replace(/\s+/g, ' ').slice(0, 48); list.push({ id: c.id, brain: c.brain }); }
        c.log.push({ kind: 'you', text, pics: opts.pics }); c.at = Date.now(); c.turn = true; c.seen.clear(); save(c); hist();
        // a session belongs to one engine: switching engines mid-chat starts a new session that is given the words so far
        const session = c.engine === opts.engine ? c.sid : null, notes = [c.note]; c.note = ''; c.engineNow = opts.engine;
        const { files, note, line, brain: b } = await context(c); notes.push(line);
        const more = notes.filter(Boolean).join(' '); // how a quiz went and what is open, for the AI only
        return bb.send(c.id, more ? `${text}\n\n(${more})` : text, { ...opts, session, past, files, note, brain: b });
      },
      stop: () => bb.stop(c.id), pick: id => api.pick(id), fresh: () => api.fresh(c.files, c.on, c.brain),
    });
    c.ui.load(c.log); open.set(c.id, c); hist(); return c;
  }
  const paint = () => { for (const c of open.values()) c.ui.el.hidden = hidden || c !== now; };
  // a blank chat that is left behind is dropped
  function show(c) { const was = now; now = c; if (was && was !== c && !was.log.length && !was.turn) { was.ui.el.remove(); open.delete(was.id); } paint(); return onShow(c); }

  const api = {
    ready, save,
    get now() { return now; },
    get list() { return list; },
    get: id => open.get(id),
    newId,
    hide(v) { hidden = v; paint(); },
    // a new chat; files = what it starts with
    fresh(files = [], on = null, brain = null) { const c = make({ id: newId(), files: files.map(f => ({ ...f })), on, brain }); const r = show(c); c.ui.box.focus(); return r; },
    // a past chat -> false when it is not there
    async pick(id) { let c = open.get(id); if (!c) { const raw = await bb.loadChat(id); if (!raw) return false; c = open.get(id) ?? make({ ...raw, id }); } if (c !== now) await show(c); return true; },
    // the newest chat about a module or a topic (the Brain)
    newest: b => list.filter(r => about(r, b)).sort((a, b) => b.at - a.at)[0]?.id ?? null,
    // the newest chat that works with this file
    about: key => list.filter(r => r.files?.some(f => f.key === key)).sort((a, b) => b.at - a.at)[0]?.id ?? null,
    link(c, f) { if (!c.files.some(x => x.key === f.key)) { c.files.push({ kind: f.kind, key: f.key, name: f.name }); save(c); } },
    unlink(c, key) { c.files = c.files.filter(f => f.key !== key); if (c.on === key) c.on = null; if (c.pdf === key) c.pdf = null; if (c.design === key) c.design = null; save(c); },
    each: f => [...open.values()].forEach(f),
    push(c, item) { c.log.push(item); save(c); c.ui.add(item); },
    tell(id, note) { const c = open.get(id); if (c) c.note = note; },
    // a past chat that was deleted -> false when it is being answered: it stays
    forget(id) { const c = open.get(id); if (c?.turn) return false; clearTimeout(saveT.get(id)); saveT.delete(id); list = list.filter(r => r.id !== id); if (c) { c.log.length = 0; if (c === now) api.fresh([], null, c.brain); else { c.ui.el.remove(); open.delete(id); } } hist(); return true; },
    async relist() { await api.flush(); const l = await bb.history(); list = l.filter(h => !h.plan && !!h.brain === brain); hist(); }, // one came back from the recycle bin
    flush: () => Promise.all([...saveT.keys()].map(id => open.get(id)).filter(Boolean).map(write)),
    item(id, item) {
      const c = open.get(id); if (!c) return;
      if (item.kind === 'init') { if (item.session) { c.sid = item.session; c.engine = c.engineNow; } } else if (item.kind !== 'wait') c.log.push(item);
      if (item.kind === 'done') c.turn = false;
      save(c); c.ui.add(item);
    },
  };
  return api;
}
