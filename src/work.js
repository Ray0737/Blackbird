// The work folder: like opening a folder in VS Code. Designs, rules, images and exports are plain files the user can see,
// back up, commit or edit in another program:
//   <name>.blackbird.json   a design (pages, colours, text sizes; pictures are named, not inside)
//   rules.md                the user's rules, which the AI reads before it designs
//   images/                 pictures added in the app        output/   exported PDF and PNG files
// Every path from the page or the AI is checked: nothing outside the folder is read or written.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, renameSync, realpathSync, copyFileSync, unlinkSync, constants, watch } from 'node:fs';
import { join, basename, dirname, extname, sep, relative, isAbsolute } from 'node:path';
import { isRef, IMG_FILE } from '../renderer/make-free.js';
import { isSecret } from './reach.js';

const EXT = '.blackbird.json', DEPTH = 4, MOST = 500, SKIP = new Set(['node_modules', 'dist', '__pycache__', 'target', 'build']), TEXT = 200e3;
const kindOf = n => n.endsWith(EXT) ? 'design' : IMG_FILE.test(n) ? 'image' : /\.pdf$/i.test(n) ? 'pdf' : n === 'rules.md' ? 'rules' : 'file';
const mime = n => 'image/' + n.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
// a file name Windows accepts, whatever the design is called
export const fileName = (s, def = 'design') => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^[. ]+/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1 file') || def;

export function createWork({ file, onChange = () => {} }) {
  const known = new Map(); // design id -> its path inside the folder
  const last = new Map();  // design id -> the text last read or written, to notice changes made outside the app
  let root = null, watcher = null, timer = 0;
  const write = (path, data) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path + '.tmp', data); renameSync(path + '.tmp', path); };
  const need = () => { if (!root) throw new Error('No folder is open'); return root; };
  // a path inside the folder, also after following links
  function inside(rel) {
    if (typeof rel !== 'string' || !rel || /^[\\/]|[\\:\0]/.test(rel) || rel.split('/').some(p => !p || p === '..' || p === '.')) throw new Error('That path is not in the folder');
    const path = join(need(), ...rel.split('/')); let up = path; while (!existsSync(up)) up = dirname(up);
    const real = realpathSync(up), base = realpathSync(root); if (real !== base && !real.startsWith(base.endsWith(sep) ? base : base + sep)) throw new Error('That path is not in the folder');
    return path;
  }
  const idOf = rel => { const id = createHash('sha256').update(root + '\0' + rel).digest('hex').slice(0, 32); known.set(id, rel); return id; };
  const relOf = id => { const r = known.get(id); if (!r) throw new Error('That design is not in the open folder'); return r; };
  // the first free name: cat.png, cat 2.png...
  const unused = (dir, name, ext) => { let n = 1, rel; do rel = `${dir}${name}${n > 1 ? ' ' + n : ''}${ext}`; while (existsSync(inside(rel)) && ++n); return rel; };
  const text = id => readFileSync(inside(relOf(id)), 'utf8');

  // every file, or with match only the files whose path holds it (deeper, for a big folder with a project in each subfolder),
  // or with open (a list of folder paths) only the top and the folders that are open, like the VS Code explorer
  // ponytail: a plain walk capped at 50,000 entries; a folder bigger than that needs an index
  function files(match, open) {
    const out = [], most = match ? 50 : open ? 3000 : MOST; let seen = 0;
    (function walk(dir, rel, depth) {
      let list = []; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      list = list.filter(f => !f.name.startsWith('.') && !f.name.endsWith('.tmp') && !SKIP.has(f.name)).sort((a, b) => b.isDirectory() - a.isDirectory() || a.name.localeCompare(b.name, undefined, { numeric: true }));
      for (const f of list) {
        if (out.length >= most || ++seen > 50000) return;
        const r = rel + f.name;
        if (f.isDirectory()) { if (!match) out.push({ rel: r, name: f.name, depth, kind: 'dir' }); if (open ? open.has(r) : depth < (match ? 8 : DEPTH)) walk(join(dir, f.name), r + '/', depth + 1); }
        else if (f.isFile() && (!match || r.toLowerCase().includes(match))) out.push({ rel: r, name: f.name, depth, kind: kindOf(f.name) });
      }
    })(need(), '', 0);
    return out;
  }
  // a path as the user pasted it (absolute or relative, \ or /, quoted, or starting with the folder's own name) as one inside the folder
  function relOfPath(p) {
    if (typeof p !== 'string' || !p.trim() || p.length > 1000) throw new Error('Give a file path');
    p = p.trim().replace(/^["'`]+|["'`]+$/g, '');
    if (isAbsolute(p)) { const r = relative(need(), p); if (!r || r.startsWith('..') || isAbsolute(r)) throw new Error(`That file is not in the work folder ${basename(root)}: ask the user to open a folder that holds it`); p = r; }
    p = p.replace(/\\/g, '/').replace(/^\.\//, '');
    const top = basename(need()) + '/'; if (p.startsWith(top) && !existsSync(join(root, ...p.split('/')))) p = p.slice(top.length);
    return p;
  }
  function look() { // something changed on disk: tell the page, and name the designs another program rewrote
    const ids = []; for (const [id, was] of last) try { const now = text(id); if (now !== was) { last.set(id, now); ids.push(id); } } catch {}
    onChange(ids);
  }
  function open(path) {
    if (typeof path !== 'string' || !existsSync(path) || !statSync(path).isDirectory()) throw new Error('That folder is not there any more');
    close(); root = path; writeFileSync(file, JSON.stringify({ path }));
    try { watcher = watch(root, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(look, 250); }); watcher.on('error', () => {}); } catch {} // no watching here: the list still updates after the app's own changes
  }
  function close() { watcher?.close(); watcher = null; clearTimeout(timer); root = null; known.clear(); last.clear(); }

  return {
    open, stop: close, check: () => root && look(),
    forget() { close(); writeFileSync(file, '{}'); },
    // the folder from last time, if it is still there
    resume() { try { const { path } = JSON.parse(readFileSync(file, 'utf8')); if (path) open(path); } catch {} },
    get root() { return root; },
    has: id => !!root && known.has(id),
    pathOf: rel => inside(rel),
    list: open => !root ? null : { name: basename(root) || root, path: root, files: files(undefined, Array.isArray(open) ? new Set(open.filter(o => typeof o === 'string')) : undefined).map(f => {
      if (f.kind !== 'design') return f;
      const id = idOf(f.rel); try { const d = JSON.parse(text(id)); return { ...f, id, title: String(d.name ?? f.name), format: d.format, pages: d.pages?.length ?? 0 }; } catch { return { ...f, id, title: f.name, bad: true }; }
    }) },
    create(name, d) { const id = idOf(unused('', fileName(name), EXT)); this.save(id, d); return id; },
    // pictures the pages name are read in as data URLs; a missing one shows as missing on the page
    load(id) {
      const t = text(id); let d; try { d = JSON.parse(t); } catch { throw new Error(`${relOf(id)} is not readable JSON`); }
      last.set(id, t); const assets = {};
      for (const p of Array.isArray(d.pages) ? d.pages : []) for (const e of Array.isArray(p?.els) ? p.els : []) if (e?.t === 'image' && isRef(e.src) && !assets[e.src]) try { assets[e.src] = this.image(e.src); } catch {}
      return { ...d, assets };
    },
    // written only when the design itself changed, so chatting or opening never touches the file
    save(id, { name, format, palette, theme, pages }) {
      const rel = relOf(id), body = { name, format, palette, theme, pages }, was = last.get(id);
      if (was !== undefined) try { const { name, format, palette, theme, pages } = JSON.parse(was); if (JSON.stringify({ name, format, palette, theme, pages }) === JSON.stringify(body)) return; } catch {}
      const t = JSON.stringify(body, null, 2) + '\n'; write(inside(rel), t); last.set(id, t);
    },
    drop(id) { const p = inside(relOf(id)); known.delete(id); last.delete(id); return p; },
    image(rel) { if (!isRef(rel)) throw new Error('That is not an image'); const p = inside(rel); if (!existsSync(p)) throw new Error(`There is no image ${rel} in the folder`); if (statSync(p).size > 40e6) throw new Error(`${rel} is over 40 MB`); return `data:${mime(rel)};base64,${readFileSync(p).toString('base64')}`; },
    images: () => files().filter(f => f.kind === 'image' && !f.rel.startsWith('output/')).map(f => f.rel),
    addImage(name, bytes) { const ext = (String(name).match(IMG_FILE)?.[0] ?? '.png').toLowerCase(), rel = unused('images/', fileName(String(name).replace(IMG_FILE, ''), 'image'), ext); write(inside(rel), bytes); return rel; },
    // a file the user picked moves into the folder, under a free name; one that is in it already stays where it is. -> { rel, kind, moved }
    take(src) {
      if (!statSync(src).isFile()) throw new Error(`${basename(src)} is not a file`);
      const r = relative(realpathSync(need()), realpathSync(src)); if (r && !r.startsWith('..') && !isAbsolute(r)) return { rel: r.split(sep).join('/'), kind: kindOf(basename(src)), moved: false };
      const name = basename(src), ext = name.endsWith(EXT) ? EXT : extname(name), rel = unused('', fileName(name.slice(0, name.length - ext.length), 'file'), ext), to = inside(rel);
      try { renameSync(src, to); } catch (e) { // another drive: copy, and only then delete
        if (e.code !== 'EXDEV') throw e; copyFileSync(src, to, constants.COPYFILE_EXCL);
        try { unlinkSync(src); } catch (e) { unlinkSync(to); throw e; } // it could not leave its old place (open elsewhere, read only): nothing is moved
      }
      return { rel, kind: kindOf(basename(rel)), moved: true };
    },
    // exports replace the last export of the same name, like a build folder
    output(name, bytes) { const rel = 'output/' + name; write(inside(rel), bytes); return rel; },
    find: match => { if (typeof match !== 'string' || !match.trim()) throw new Error('Give part of a file name'); return files(match.trim().toLowerCase().replace(/\\/g, '/')).map(f => f.rel); },
    // a text file the user points at, read as reference; pictures go through image()
    read(path) {
      const rel = relOfPath(path), p = inside(rel);
      if (!existsSync(p) || !statSync(p).isFile()) throw new Error(`There is no file ${rel} in the folder; find_files looks for it by name`);
      if (IMG_FILE.test(rel)) return { file: rel, note: `A picture: use see_image with src "${rel}"` };
      if (isSecret(basename(p))) throw new Error(`${rel} can hold keys or passwords, so Blackbird keeps it closed`);
      const b = readFileSync(p); if (/\.pdf$/i.test(rel)) return { file: rel, type: 'pdf', bytes: b }; // the page reads its words
      if (b.subarray(0, 8000).includes(0)) throw new Error(`${rel} is not a text file`);
      const t = b.toString('utf8'); return t.length > TEXT ? { file: rel, text: t.slice(0, TEXT), note: `Only the first ${TEXT} characters of ${t.length}` } : { file: rel, text: t };
    },
    rules: () => { const p = inside('rules.md'); return existsSync(p) ? readFileSync(p, 'utf8') : null; },
    setRules(t) { write(inside('rules.md'), t); },
  };
}
