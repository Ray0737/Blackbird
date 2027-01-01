// What Blackbird keeps between runs: each PDF's lines and chat session (by a hash of the PDF bytes),
// and which handwriting file to use.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, renameSync } from 'node:fs';
import { join, basename } from 'node:path';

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
  const recentFile = join(dataDir, 'recent.json'), plansFile = join(dataDir, 'plans.json'), recentRaw = () => [].concat(readJson(recentFile, []));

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
    // chats: every conversation on the PDF with its log; an older file's lone "session" is read once by the page
    saveState: (key, state) => writeJson(docFile(key), { lines: state.lines, chats: Array.isArray(state.chats) ? state.chats : [], cid: state.cid ?? null }),
    // the Calendar's plans. A file that cannot be read is set aside, never written over
    plans() {
      if (!existsSync(plansFile)) return [];
      const a = readJson(plansFile, null); if (Array.isArray(a)) return a;
      renameSync(plansFile, `${plansFile}.${Date.now()}.bad`); return [];
    },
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
      if (existsSync(downloads)) pick.push(readdirSync(downloads).filter(n => /^my-handwriting.*\.json$/i.test(n))
        .map(n => join(downloads, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]);
      const path = pick.find(p => p && existsSync(p));
      return path ? { path, text: readFileSync(path, 'utf8') } : null;
    },
  };
}
