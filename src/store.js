// What Blackbird keeps between runs: each PDF's lines and chat session (by a hash of the PDF bytes),
// and which handwriting file to use.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export function createStore({ dataDir, downloads }) {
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

  return {
    loadState: key => ({ lines: [], chats: [], cid: null, ...readJson(docFile(key), {}) }),
    // chats: every conversation on the PDF with its log; an older file's lone "session" is read once by the page
    saveState: (key, state) => writeJson(docFile(key), { lines: state.lines, chats: Array.isArray(state.chats) ? state.chats : [], cid: state.cid ?? null }),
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
