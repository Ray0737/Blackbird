// What Blackbird keeps between runs: the chats (chats/<id>.json, each with the PDFs and designs it works with), each PDF's lines
// (docs/<hash of its bytes>.json), and which handwriting file to use.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, renameSync, unlinkSync } from 'node:fs';
import { join, basename } from 'node:path';
import { PLAN_KEY } from '../renderer/plans.js';
import { TUTOR_KEY, weakTopics } from '../renderer/study.js';

export const NOTE_MAX = 4000; // the notes go with every message, and a Windows command line holds 32,767 characters in all
// cipher = Electron's safeStorage (Windows' per-user encryption): API keys are only ever written encrypted
export function createStore({ dataDir, downloads, cipher }) {
  const docs = join(dataDir, 'docs'), settingsFile = join(dataDir, 'settings.json'), ownHw = join(dataDir, 'handwriting.json');
  mkdirSync(docs, { recursive: true });
  const readJson = (f, def) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return def; } };
  // write a temp file then rename, so a crash mid-write never leaves half a file
  const writeJson = (f, o) => { writeFileSync(f + '.tmp', JSON.stringify(o)); renameSync(f + '.tmp', f); };
  const docFile = key => {
    if (!/^[0-9a-f]{8,64}$/i.test(key)) throw new Error('bad document key');
    return join(docs, key + '.json');
  };
  const settings = () => readJson(settingsFile, {});
  const aiFile = join(dataDir, 'ai.json'), ai = () => readJson(aiFile, {});
  const recentFile = join(dataDir, 'recent.json'), plansFile = join(dataDir, 'plans.json'), setsFile = join(dataDir, 'exercises.json'), recentRaw = () => [].concat(readJson(recentFile, []));

  // a list the page owns. A file that cannot be read is set aside, never written over
  const readList = f => { if (!existsSync(f)) return []; const a = readJson(f, null); if (Array.isArray(a)) return a; renameSync(f, `${f}.${Date.now()}.bad`); return []; };
  // the AI's notes: notes/about.md for every chat, notes/<chat key>.md for one document, design or chat
  const noteFile = key => { if (key !== 'about' && !/^[0-9a-f]{8,64}$/i.test(key)) throw new Error('bad notes key'); return join(dataDir, 'notes', key + '.md'); };
  const note = key => { try { return readFileSync(noteFile(key), 'utf8'); } catch { return ''; } };
  function setNote(key, text) {
    const f = noteFile(key); if (typeof text !== 'string' || text.length > NOTE_MAX) throw new Error(`Notes can be at most ${NOTE_MAX} characters`);
    if (!text.trim()) { if (existsSync(f)) unlinkSync(f); return; }
    mkdirSync(join(dataDir, 'notes'), { recursive: true }); writeFileSync(f + '.tmp', text); renameSync(f + '.tmp', f);
  }
  const jsonIn = d => existsSync(join(dataDir, d)) ? readdirSync(join(dataDir, d)).filter(n => /^[0-9a-f]{8,64}\.json$/i.test(n)).map(n => [n.slice(0, -5), readJson(join(dataDir, d, n), {})]) : [];
  const pathOf = (key, s) => s.path ?? recentRaw().find(r => r.key === key)?.path ?? null;
  // a chat: { title, at, engine, sid (the engine's session to resume), files: [{ kind: 'pdf' | 'design', key, name }], on (the file on screen), brain ({ m, t }: the module and topic of the Brain it is about, or null), log }
  const chatDir = join(dataDir, 'chats'), chatFile = id => { if (!/^[0-9a-f]{32}$/.test(String(id))) throw new Error('bad chat id'); return join(chatDir, id + '.json'); };
  const filesOf = l => (Array.isArray(l) ? l : []).filter(f => ['pdf', 'design'].includes(f?.kind) && /^[0-9a-f]{8,64}$/i.test(f.key)).slice(0, 60).map(({ kind, key, name }) => ({ kind, key, name: String(name ?? '').slice(0, 300) }));
  const brainOf = b => b && /^[0-9a-f]{32}$/.test(b.m) ? { m: b.m, t: /^[\w-]{1,40}$/.test(b.t) ? b.t : null } : null;
  const moved = join(chatDir, 'moved.json'), keepChats = f => { if (existsSync(moved)) return {}; const { chats } = readJson(f, {}); return chats?.length ? { chats } : {}; }; // old chats that could not be copied yet are never written over
  const chatsNow = () => jsonIn('chats').filter(([, c]) => Array.isArray(c.log) && c.log.length);

  return {
    // what the page may know: which keys are set, never the keys
    aiSettings() { const a = ai(); return { anthropic: !!a.anthropic, openai: !!a.openai, gemini: !!a.gemini, openaiBase: a.openaiBase || 'https://api.openai.com/v1', openaiModels: a.openaiModels || [] }; },
    // undefined = keep, '' = remove
    setAi({ anthropicKey, openaiKey, geminiKey, openaiBase, openaiModels }) {
      const a = ai();
      for (const [k, v] of [['anthropic', anthropicKey], ['openai', openaiKey], ['gemini', geminiKey]]) {
        if (v === undefined) continue;
        if (typeof v !== 'string' || v.length > 500) throw new Error('bad key');
        if (!v.trim()) { delete a[k]; continue; }
        if (!cipher?.available()) throw new Error('Windows cannot encrypt the key here, so it was not saved');
        a[k] = Buffer.from(cipher.encrypt(v.trim())).toString('base64');
      }
      if (openaiBase !== undefined) {
        let u; try { u = new URL(openaiBase); } catch {}
        if (!u || !/^https?:$/.test(u.protocol)) throw new Error('The address must start with http:// or https://');
        a.openaiBase = u.href.replace(/\/+$/, '');
      }
      if (openaiModels !== undefined) a.openaiModels = [].concat(openaiModels).map(String).map(m => m.trim()).filter(m => /^[\w.:\/@+-]{1,120}$/.test(m)).slice(0, 30);
      writeJson(aiFile, a);
    },
    secret(k) { const v = ai()[k]; try { return v ? cipher.decrypt(Buffer.from(v, 'base64')) : null; } catch { return null; } },
    loadState: key => ({ lines: [], chats: [], cid: null, ...readJson(docFile(key), {}) }),
    // a PDF's lines; name and path find it again from a chat. The Calendar keeps its chats here too, under PLAN_KEY
    saveState: (key, state) => writeJson(docFile(key), { lines: state.lines, ...(key === PLAN_KEY ? { chats: Array.isArray(state.chats) ? state.chats : [], cid: state.cid ?? null } : keepChats(docFile(key))), ...(state.name ? { name: String(state.name).slice(0, 300) } : {}), ...(state.path ? { path: state.path } : {}) }),
    // ---- the chats
    chatPath: id => chatFile(id),
    loadChat: id => { const c = readJson(chatFile(id), null); return c && { ...c, brain: brainOf(c.brain), files: filesOf(c.files), log: Array.isArray(c.log) ? c.log : [] }; },
    saveChat(id, { title, at, engine, sid, files, on, brain, log }) { const f = chatFile(id); if (!Array.isArray(log)) throw new Error('bad chat'); mkdirSync(chatDir, { recursive: true }); writeJson(f, { title: String(title || 'Chat').slice(0, 200), at: +at || Date.now(), engine: engine ?? 'claude', sid: sid ?? null, files: filesOf(files), on: on ?? null, ...(brainOf(brain) ? { brain: brainOf(brain) } : {}), log }); },
    // until 2027-01-02 a chat lived inside its PDF's or design's own file. Each one is copied to chats/ once, with that file linked;
    // the old copies are left alone, and moved.json says it is done. An id comes from where the chat was, so a run that was cut short can start over
    moveChats() {
      if (existsSync(moved)) return 0; mkdirSync(chatDir, { recursive: true }); let n = 0;
      const copy = (kind, key, s, name) => { for (const c of Array.isArray(s.chats) ? s.chats : []) {
        if (!c?.cid || !Array.isArray(c.log) || !c.log.length) continue; const f = chatFile(createHash('sha256').update(`${key}/${c.cid}`).digest('hex').slice(0, 32)); if (existsSync(f)) continue;
        writeJson(f, { title: String(c.title || 'Chat'), at: +c.at || 0, engine: c.engine ?? 'claude', sid: c.sid ?? null, files: kind ? [{ kind, key, name }] : [], on: kind ? key : null, log: c.log }); n++;
      } };
      for (const [key, s] of jsonIn('docs')) if (key !== PLAN_KEY) { const p = pathOf(key, s); copy(key === TUTOR_KEY ? null : 'pdf', key, s, s.name ?? (p ? basename(p) : 'PDF')); }
      for (const d of ['designs', 'design-chats']) for (const [key, s] of jsonIn(d)) copy('design', key, s, String(s.name ?? 'Design'));
      writeJson(moved, { at: Date.now(), n }); return n;
    },
    keepChats,
    // every past chat, newest first: { id, title, at, files }, and the Calendar's, which stay in its own file: { plan: true, cid, title, at }
    // ponytail: reads every file each time History opens; fine for hundreds, upgrade = an index
    history() { return this.allChats().map(({ log, ...h }) => h); },
    // the same with every word in them, for the search
    allChats() {
      const plans = (readJson(docFile(PLAN_KEY), {}).chats ?? []).filter(c => c?.cid && c.log?.length).map(c => ({ plan: true, cid: c.cid, title: String(c.title || 'Chat'), at: +c.at || 0, files: [], log: c.log }));
      return [...chatsNow().map(([id, c]) => ({ id, title: String(c.title || 'Chat'), at: +c.at || 0, files: filesOf(c.files), log: c.log, ...(brainOf(c.brain) ? { brain: brainOf(c.brain) } : {}) })), ...plans].sort((a, b) => b.at - a.at);
    },
    docPath: key => pathOf(key, readJson(docFile(key), {})),
    // quizzes and flashcards (renderer/study.js)
    sets: () => readList(setsFile),
    saveSets(list) { if (!Array.isArray(list)) throw new Error('bad exercises'); writeJson(setsFile, list); },
    note, setNote,
    // the notes that are not empty, by what they belong to, newest first
    noteList() {
      const d = join(dataDir, 'notes'); if (!existsSync(d)) return [];
      const names = new Map(chatsNow().flatMap(([, c]) => filesOf(c.files)).map(f => [f.key, f.name])); // a design in a work folder has its name only there and in its chats
      return readdirSync(d).filter(n => /^[0-9a-f]{8,64}\.md$/i.test(n) && statSync(join(d, n)).size).map(n => { const key = n.slice(0, -3), s = ['docs', 'designs', 'design-chats'].map(x => readJson(join(dataDir, x, key + '.json'), {})).find(s => s.name); return { key, name: s?.name ?? names.get(key) ?? '', text: readFileSync(join(d, n), 'utf8').slice(0, NOTE_MAX), at: statSync(join(d, n)).mtimeMs }; }).sort((a, b) => b.at - a.at);
    },
    // topics the user just got wrong, or has learned, in their own part of the notes
    weak(add, drop) { const words = l => (Array.isArray(l) ? l : []).filter(s => typeof s === 'string').slice(0, 50), was = note('about'), now = weakTopics(was, words(add), words(drop)); if (now !== was && now.length <= NOTE_MAX) setNote('about', now); },
    // the Calendar's plans
    plans: () => readList(plansFile),
    savePlans(list) { if (!Array.isArray(list)) throw new Error('bad plans'); writeJson(plansFile, list); },
    // recent PDFs for the start page: path, name, key (its saved lines), when; newest first, 12 kept
    recent: () => recentRaw().map(r => ({ ...r, gone: !existsSync(r.path), lines: readJson(join(docs, r.key + '.json'), {}).lines?.length || 0 })),
    addRecent: (path, key) => writeJson(recentFile, [{ path, name: basename(path), key, at: Date.now() }, ...recentRaw().filter(r => r.path !== path)].slice(0, 12)),
    forgetRecent: path => writeJson(recentFile, recentRaw().filter(r => r.path !== path)),
    // the page may only reopen a path that is on the list
    isRecent: path => recentRaw().some(r => r.path === path),
    rememberHandwriting: path => writeJson(settingsFile, { ...settings(), handwriting: path }),
    // handwriting drawn or imported in Blackbird: its own copy, used before any other file
    saveHandwriting: text => { writeFileSync(ownHw + '.tmp', text); renameSync(ownHw + '.tmp', ownHw); },
    // -> { path, text } or null
    findHandwriting() {
      const pick = [ownHw, settings().handwriting];
      if (!settings().wiped && existsSync(downloads)) pick.push(readdirSync(downloads).filter(n => /^my-handwriting.*\.json$/i.test(n))
        .map(n => join(downloads, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]);
      const path = pick.find(p => p && existsSync(p));
      return path ? { path, text: readFileSync(path, 'utf8') } : null;
    },
  };
}
