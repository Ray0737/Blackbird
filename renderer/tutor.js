// The chats in Files that have no PDF: the start page, and a tutor for any topic. Kept like a PDF's chats, under their own key.
import { createChat } from './chat.js';
import { TUTOR_KEY } from './study.js';

// what to press after an explanation, the same in every chat in Files: [button, message]
export const NEXT = () => document.documentElement.lang === 'th'
  ? [['ทดสอบฉัน', 'ออกข้อสอบเรื่องที่เพิ่งอธิบายให้หน่อย'], ['แฟลชการ์ด', 'ทำแฟลชการ์ดเรื่องที่เพิ่งอธิบายให้หน่อย'], ['อธิบายเพิ่ม', 'อธิบายเรื่องนี้เพิ่มหน่อย'], ['ไปต่อ', 'ไปส่วนถัดไปเลย']]
  : [['Quiz me', 'Quiz me on that'], ['Flashcards', 'Make flashcards from that'], ['Explain more', 'Explain that a bit more'], ['Next part', 'Go on to the next part']];
export const newChat = text => ({ cid: Date.now().toString(36), sid: null, title: text.replace(/\s+/g, ' ').slice(0, 48), at: Date.now(), log: [] });

export function createTutor({ chatBox, home, settings, notes, more }) {
  let chats = [], cid = null, turn = null, engine = '', note = '', saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => bb.saveState(TUTOR_KEY, { lines: [], chats, cid }), 300); };
  const now = () => chats.find(c => c.cid === cid), open = id => { cid = id; note = ''; chat.load(now()?.log ?? []); chat.setHist(chats, cid); };
  const chat = createChat(chatBox, {
    home, settings, notes, more, next: NEXT, hint: 'Ask anything, or say what you want to learn.',
    send: (text, opts) => {
      let c = now(); if (!c) { c = newChat(text); chats.push(c); cid = c.cid; }
      const past = c.log.slice(); c.log.push({ kind: 'you', text, pics: opts.pics }); c.at = Date.now(); turn = c; engine = opts.engine; save(); chat.setHist(chats, cid);
      const n = note; note = ''; // how a quiz went, for the AI only
      return bb.send(TUTOR_KEY, n ? `${text}\n\n(${n})` : text, { ...opts, session: (c.engine ?? 'claude') === opts.engine ? c.sid : null, past });
    },
    stop: () => bb.stop(TUTOR_KEY), pick: id => { open(id); save(); }, fresh: () => { open(null); save(); },
  });
  open(null); // each start is a new chat; the earlier ones are in its history and in History
  const ready = bb.loadState(TUTOR_KEY).then(st => { chats = [...st.chats, ...chats]; chat.setHist(chats, cid); });
  return {
    chat,
    get turn() { return turn; },
    async pick(id) { await ready; if (turn) return turn.cid === id; open(id); return true; }, // one turn at a time: the chat being answered stays
    fresh() { if (!turn) open(null); chat.box.focus(); },
    tell(n, id) { if (id === cid) note = n; },
    item(item) {
      const c = turn ?? now();
      if (item.kind === 'init') { if (c && item.session) { c.sid = item.session; c.engine = engine; } } else if (item.kind !== 'wait') c?.log.push(item);
      if (item.kind === 'done') turn = null;
      save(); chat.add(item);
    },
  };
}
