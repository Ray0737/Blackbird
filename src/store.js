// What Blackbird keeps between runs: each PDF's lines and chat session (by a hash of the PDF bytes),
// and which handwriting file to use.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, renameSync, unlinkSync } from 'node:fs';
import { join, basename } from 'node:path';
import { weakTopics } from '../renderer/study.js';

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
    // chats: every conversation on the PDF with its log; an older file's lone "session" is read once by the page. name and path find the PDF again from History
    saveState: (key, state) => writeJson(docFile(key), { lines: state.lines, chats: Array.isArray(state.chats) ? state.chats : [], cid: state.cid ?? null, ...(state.name ? { name: String(state.name).slice(0, 300) } : {}), ...(state.path ? { path: state.path } : {}) }),
    // every chat kept here, newest first: { key, kind: 'doc' | 'design', name, cid, title, at, gone (its PDF is not where it was) }. main.js names the designs
    // ponytail: reads every file each time History opens; fine for hundreds, upgrade = an index
    history() {
      const row = (key, kind, name, gone) => c => ({ key, kind, name, gone, cid: c.cid, title: String(c.title || 'Chat'), at: +c.at || 0 }), some = s => (Array.isArray(s.chats) ? s.chats : []).filter(c => c?.cid && c.log?.length);
      const docs = jsonIn('docs').flatMap(([key, s]) => { const p = pathOf(key, s); return some(s).map(row(key, 'doc', s.name ?? (p ? basename(p) : ''), !p || !existsSync(p))); });
      return [...docs, ...[...jsonIn('designs'), ...jsonIn('design-chats')].flatMap(([key, s]) => some(s).map(row(key, 'design', String(s.name ?? ''), false)))].sort((a, b) => b.at - a.at);
    },
    // one chat's words, to read when its PDF or design is gone
    chatLog(kind, key, cid) { docFile(key); const from = kind === 'design' ? ['designs', 'design-chats'] : ['docs']; for (const d of from) { const c = readJson(join(dataDir, d, key + '.json'), {}).chats?.find(c => c.cid === cid); if (c) return c.log ?? []; } return []; },
    docPath: key => pathOf(key, readJson(docFile(key), {})),
    // quizzes and flashcards (renderer/study.js)
    sets: () => readList(setsFile),
    saveSets(list) { if (!Array.isArray(list)) throw new Error('bad exercises'); writeJson(setsFile, list); },
    note, setNote,
    // the notes that are not empty, by what they belong to, newest first
    noteList() {
      const d = join(dataDir, 'notes'); if (!existsSync(d)) return [];
      return readdirSync(d).filter(n => /^[0-9a-f]{8,64}\.md$/i.test(n) && statSync(join(d, n)).size).map(n => { const key = n.slice(0, -3), s = ['docs', 'designs', 'design-chats'].map(x => readJson(join(dataDir, x, key + '.json'), {})).find(s => s.name); return { key, name: s?.name ?? '', at: statSync(join(d, n)).mtimeMs }; }).sort((a, b) => b.at - a.at);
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
