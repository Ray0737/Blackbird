// What the AI may reach outside the work folder: web pages, and files anywhere on this PC. Read only.
// A page or a file can hold text that tries to steer the AI, so nothing here is open by itself: the first time for each site and each
// folder the answer is { need }, the page asks the user, and allow() remembers it: until Blackbird closes, or in reach.json when the user
// chose Remember. On Auto websites open without a question; folders never do, since private files and an open web together are how things leak.
// Places that hold keys and passwords are refused even when the user says yes, and so are addresses on this PC or the home network.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, relative, sep } from 'node:path';
import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

const TEXT = 200e3, FILE = 50e6, PAGE = 10e6, HOPS = 5, PIC = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const closed = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) closed.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 96], ['64:ff9b::', 96], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) closed.addSubnet(a, n, 'ipv6');
export const isPrivate = ip => { const v = isIP(ip); return !v || closed.check(ip, v === 6 ? 'ipv6' : 'ipv4'); };

// a file that holds a key or a password, by its name
export const isSecret = name => /^\.(env|npmrc|netrc|pgpass|git-credentials)/i.test(name) || /\.(pem|key|pfx|p12|ppk|kdbx?|jks|keystore|ovpn)$/i.test(name) || /^id_(rsa|dsa|ecdsa|ed25519)/i.test(name)
  || /(credential|password|passwd|service.?account|client.?secret|api.?key).*\.(json|txt|csv|ya?ml|ini|md|xlsx?|docx?)$/i.test(name);
const within = (dir, p) => { const r = relative(dir, p); return !r || (r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r)); };
const cut = (o, t) => t.length > TEXT ? { ...o, text: t.slice(0, TEXT), note: `Only the first ${TEXT} characters of ${t.length}` } : { ...o, text: t };

// home = the user's folder; places = { Desktop: path, ... }, where a look around starts; dataDir = Blackbird's own data (keys, chats), always refused
export function createReach({ home, places, dataDir, file, blocked = isPrivate }) {
  const now = new Set(), links = new Set(); let mode = 'ask', saved = []; try { saved = JSON.parse(readFileSync(file, 'utf8')).filter(x => typeof x === 'string'); } catch {}
  const keep = () => file && writeFileSync(file, JSON.stringify(saved));
  const yes = () => [...now, ...(mode === 'remember' ? saved : [])], dirs = () => yes().filter(x => x.startsWith('dir:')).map(x => x.slice(4)); // ids: dir:<path>, site:<host>
  const real = p => { try { return realpathSync.native(p); } catch { return null; } };
  const own = real(dataDir) ?? dataDir, me = real(home) ?? home;
  // ---- files
  const clean = p => String(p ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/^~(?=$|[\\/])/, () => home);
  // refused whatever the user says: hidden folders (.ssh, .aws...), AppData (browsers, this app), Windows itself, files named like keys
  function open(p) {
    const s = p.slice(parse(p).root.length).split(/[\\/]/).filter(Boolean);
    return !within(own, p) && !s.some(x => x.startsWith('.') || /^appdata$/i.test(x)) && !(sep === '\\' ? /^(windows|programdata|\$.*|system volume information)$/i : /^(etc|proc|sys|dev|root|Library)$/).test(s[0] ?? '') && !isSecret(basename(p));
  }
  function full(path) {
    const p = clean(path); if (!p || p.length > 1000) throw new Error('Give a path');
    // a path to another computer (\\server\share) is refused before anything touches it: asking for it alone sends the Windows login there
    if (!isAbsolute(p) || /^[\\/]{2}/.test(p) || (sep === '\\' && !/^[a-z]:[\\/]?[^:]*$/i.test(p)) || p.includes('\0')) throw new Error(`${p} is not a full path on this PC: list_folder with no path shows where to start`);
    const r = real(p); if (!r) throw new Error(`There is nothing at ${p}: list_folder shows what is in a folder`);
    if (/^[\\/]{2}/.test(r) || !open(r)) throw new Error('Blackbird keeps that place closed: it can hold keys, passwords or system files. Tell the user, and do not try another way in');
    return r;
  }
  // a drive, or a folder that holds the user's folder: a yes there is for the names in it, never for everything below
  const wide = d => d === parse(d).root || within(d, me);
  const allowed = d => dirs().some(x => x === d || (!wide(x) && within(x, d)));
  const gate = (dir, what) => allowed(dir) ? null : { need: { id: 'dir:' + dir, kind: 'folder', name: dir, what, wide: wide(dir), kept: mode === 'remember' } };
  const entries = d => readdirSync(d, { withFileTypes: true }).filter(f => open(join(d, f.name)) && !/^(desktop\.ini|thumbs\.db|ntuser)/i.test(f.name));

  // ---- the web
  const siteOf = u => { const h = u.hostname.replace(/^www\./, ''); return h === 'raw.githubusercontent.com' ? 'github.com' : h; };
  const plain = u => siteOf(u) + u.pathname.replace(/\/+$/, '') + u.search;
  function address(url) {
    let u; const s = String(url ?? '').trim(); if (s.length > 2000) throw new Error('That address is too long');
    try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : 'https://' + s); } catch { throw new Error('That is not a web address'); }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) throw new Error('Only plain http and https addresses can be opened');
    const h = u.hostname.replace(/^\[|\]$/g, ''); if (!h.includes('.') && !isIP(h) || /\.(local|localhost|internal|lan|home|arpa)$/i.test(h) || (isIP(h) && blocked(h))) throw new Error('That address is on this PC or the home network, so it stays closed');
    const g = u.hostname === 'github.com' && u.pathname.match(/^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/); // GitHub shows a file with a script; this is the file itself
    return g ? new URL(`https://raw.githubusercontent.com/${g[1]}/${g[2]}`) : u;
  }
  // checked at the moment it connects, so a name cannot point somewhere else afterwards
  const safe = (host, o, cb) => lookup(host, { ...o, all: true }, (e, l) => e ? cb(e) : !l.length || l.some(a => blocked(a.address)) ? cb(new Error('That address is on this PC or the home network, so it stays closed')) : o.all ? cb(null, l) : cb(null, l[0].address, l[0].family));
  const fetchOnce = u => new Promise((res, rej) => {
    const q = (u.protocol === 'https:' ? https : http).get(u, { lookup: safe, agent: false, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Blackbird)', accept: 'text/html,text/plain,application/json,application/pdf,image/*;q=0.8,*/*;q=0.5', 'accept-encoding': 'gzip, br', 'accept-language': 'en,th;q=0.8' } }, r => {
      const l = []; let n = 0;
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.destroy(); return res({ to: r.headers.location }); }
      r.on('data', c => { n += c.length; if (n > PAGE) { q.destroy(); rej(new Error('That page is over 10 MB')); } else l.push(c); });
      r.on('error', rej); r.on('end', () => {
        try { const b = Buffer.concat(l), o = { maxOutputLength: PAGE }, z = r.headers['content-encoding']; res({ status: r.statusCode, type: String(r.headers['content-type'] ?? '').toLowerCase(), bytes: !b.length ? b : z === 'gzip' ? gunzipSync(b, o) : z === 'br' ? brotliDecompressSync(b, o) : z === 'deflate' ? inflateSync(b, o) : b }); } catch { rej(new Error('That page could not be unpacked')); }
      });
    });
    const late = setTimeout(() => q.destroy(new Error('The site did not answer in time')), 20000); q.on('close', () => clearTimeout(late)); q.on('error', rej);
  });
  const words = ({ type, bytes }) => { const c = type.match(/charset="?([\w-]+)/)?.[1] ?? bytes.subarray(0, 2000).toString('latin1').match(/<meta[^>]{0,200}charset=["']?([\w-]+)/i)?.[1]; try { return new TextDecoder(c || 'utf-8').decode(bytes); } catch { return bytes.toString('utf8'); } };

  return {
    isAway: p => { p = clean(p); return isAbsolute(p) || /^[a-z]:/i.test(p); }, // a full path, not one inside the work folder
    clean,
    // the exact addresses in the user's own message need no question
    said(text) { for (const [s] of String(text).matchAll(/(?:https?:\/\/|www\.)[^\s<>"'`]+|\b(?:[a-z\d-]+\.)+[a-z]{2,}\/[^\s<>"'`]*/gi)) try { links.add(plain(address(s.replace(/[),.;:!?\]]+$/, '')))); } catch {} },
    allow(id) { if (!/^(dir|site):./.test(id)) return; if (mode !== 'remember') now.add(id); else if (!saved.includes(id)) { saved.push(id); keep(); } },
    setMode(m) { mode = ['auto', 'remember'].includes(m) ? m : 'ask'; },
    kept: () => [...saved],
    forget(id) { now.delete(id); saved = saved.filter(x => x !== id); keep(); },
    clear() { now.clear(); links.clear(); saved = []; },
    // where to start, or what is in one folder
    list(path) {
      if (!clean(path)) return { places: Object.fromEntries(Object.entries(places).filter(([, p]) => p && existsSync(p))), note: 'Call list_folder with one of these paths, or any other full path' };
      const d = full(path); if (!statSync(d).isDirectory()) throw new Error(`${d} is a file: read_file reads it`);
      const no = gate(d); if (no) return no;
      const l = entries(d), of = f => l.filter(f).map(x => x.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), folders = of(x => x.isDirectory()), files = of(x => x.isFile());
      return { folder: d, folders: folders.slice(0, 300), files: files.slice(0, 500), ...(folders.length > 300 || files.length > 500 ? { note: `Not all of it: ${folders.length} folders and ${files.length} files. find_files looks for one by name` } : {}) };
    },
    // ponytail: a plain walk capped at 50,000 entries, like the work folder's
    find(path, match) {
      const w = String(match ?? '').trim().toLowerCase(); if (!w) throw new Error('Give part of a file name');
      const top = full(path); if (!statSync(top).isDirectory()) throw new Error(`${top} is a file`); if (wide(top)) throw new Error('That is too much to search: pick a smaller folder, like Documents or Downloads');
      const no = gate(top); if (no) return no; const out = []; let seen = 0;
      for (const todo = [top]; todo.length && out.length < 50 && seen < 50000;) { const d = todo.shift(); let l = []; try { l = entries(d); } catch {} for (const f of l) { seen++; if (f.isDirectory()) { if (f.name !== 'node_modules') todo.push(join(d, f.name)); } else if (f.isFile() && f.name.toLowerCase().includes(w) && out.length < 50) out.push(join(d, f.name)); } }
      return { files: out, ...(out.length ? {} : { note: 'Nothing there matches' }) };
    },
    // text as text; a picture or a PDF as bytes, which the page turns into something the AI can read
    read(path) {
      const p = full(path), s = statSync(p); if (!s.isFile()) throw new Error(`${p} is a folder: list_folder shows what is in it`);
      const no = gate(dirname(p), basename(p)); if (no) return no; if (s.size > FILE) throw new Error(`${basename(p)} is over 50 MB`);
      const b = readFileSync(p); if (PIC.test(p)) return { file: p, type: 'image', bytes: b }; if (/\.pdf$/i.test(p)) return { file: p, type: 'pdf', bytes: b };
      if (b.subarray(0, 8000).includes(0)) throw new Error(`${basename(p)} is not a text file, a PDF or a picture: ask the user to save it as a PDF`);
      return cut({ file: p }, b.toString('utf8'));
    },
    async page(url) {
      let u = address(url);
      for (let i = 0; i < HOPS; i++) {
        if (mode !== 'auto' && !yes().includes('site:' + siteOf(u)) && !links.has(plain(u))) return { need: { id: 'site:' + siteOf(u), kind: 'site', name: siteOf(u), what: u.href, kept: mode === 'remember' } };
        const r = await fetchOnce(u).catch(e => { throw new Error(/stays closed|over 10 MB|unpacked|in time/.test(e.message) ? e.message : `${u.hostname} could not be reached (${e.code ?? e.message})`); });
        if (r.to) { const a = address(new URL(r.to, u).href); if (links.has(plain(u)) && siteOf(a) === siteOf(u)) links.add(plain(a)); u = a; continue; }
        if (r.status >= 400) throw new Error(`${u.href} answered ${r.status}${r.status === 404 ? ': there is no such page, or it is private' : ''}`);
        const at = { url: u.href }; if (/^image\//.test(r.type)) return { ...at, type: 'image', bytes: r.bytes }; if (/pdf/.test(r.type)) return { ...at, type: 'pdf', bytes: r.bytes };
        if (/html/.test(r.type)) return { ...at, type: 'html', html: words(r) };
        if (/^text\/|json|xml|javascript|yaml/.test(r.type) || (!r.type && !r.bytes.subarray(0, 8000).includes(0))) return cut(at, words(r));
        throw new Error(`${u.href} is a file the AI cannot read (${r.type || 'no type'})`);
      }
      throw new Error('That address keeps pointing somewhere else');
    },
  };
}
