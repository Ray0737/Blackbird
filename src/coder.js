// The chapters of the user's own Coder site (the public repo Ray0737/coder), as ready modules for the Brain.
// Only files are downloaded, and nothing in them is run: the course list is read out of shell.js as plain data.
const RAW = 'https://raw.githubusercontent.com/Ray0737/coder/main/', SITE = 'https://learnc0de.vercel.app/';
export const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// const notes = [ ['Chemistry', icon, colour, ['# Moles', 'The mole', ...], 'M.5'], ... ]; -> courses. A name that starts with # is a part
export function readCourses(js) {
  const from = js.search(/^const notes = \[/m), to = js.indexOf('\n];', from); if (from < 0 || to < 0) throw new Error('The Coder course list has changed, so Blackbird cannot read it');
  const json = js.slice(js.indexOf('[', from), to + 2).replace(/'((?:\\.|[^'\\])*)'|\/\/[^\n]*|,(?=\s*\])/g, (m, s) => s === undefined ? '' : JSON.stringify(s.replace(/\\(.)/g, '$1')));
  let rows; try { rows = JSON.parse(json); } catch { throw new Error('The Coder course list has changed, so Blackbird cannot read it'); }
  const out = [];
  for (const [name, , , items, year] of rows) {
    if (typeof name !== 'string' || !Array.isArray(items)) continue; let part = ''; const chapters = [], yr = String(year ?? '');
    for (const n of items) { if (typeof n !== 'string' || n === 'Coming soon') continue; if (n.startsWith('# ')) { part = n.slice(2); continue; } const path = `${slug(name)}/${slug(n)}`; chapters.push({ title: n, part, path, url: `${SITE}${yr.split(' ')[0].toLowerCase().replace('.', '')}/${path}` }); }
    if (chapters.length) { const full = /^M\.\d$/.test(yr) ? `${name} ${yr}` : name; out.push({ key: slug(full), name: full, school: /^M\.\d$/.test(yr) || yr === 'Exam prep', chapters }); }
  }
  return out;
}
// links that only work on the site point to the site; pictures become links, since a lesson shows words only
export const forBrain = text => text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, t, u) => `[${t || 'Picture'}](${u})`).replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (m, u) => `](${SITE}${u.replace(/^\//, '')})`);

export function createCoder(fetch, base = RAW) {
  let list = null;
  const get = async (path, maybe) => {
    let r; try { r = await fetch(base + path); } catch { throw new Error('Could not reach GitHub. Check your internet and try again'); }
    if (r.status === 404 && maybe) return null; if (!r.ok) throw new Error(`GitHub answered ${r.status}. Try again in a while`); return r.text();
  };
  const courses = async () => list ??= readCourses(await get('shell.js'));
  return {
    courses: async () => (await courses()).map(({ key, name, school, chapters }) => ({ key, name, school, n: chapters.length })),
    // one course with its chapters in this language; a chapter with no Thai file comes in English, one that is not written yet is left out
    async course(key, lang) {
      const c = (await courses()).find(c => c.key === key); if (!c) throw new Error('That course is not on the Coder site any more'); const topics = [], ch = c.chapters.slice(0, 100);
      for (let i = 0; i < ch.length; i += 6) topics.push(...await Promise.all(ch.slice(i, i + 6).map(async x => { const t = (lang === 'th' ? await get(`content/${x.path}.th.md`, true) : null) ?? await get(`content/${x.path}.md`, true); return t && { title: t.match(/^title:\s*(.+)$/m)?.[1].trim() || x.title, part: x.part, url: x.url, lesson: forBrain(t) }; })));
      const ready = topics.filter(Boolean); if (!ready.length) throw new Error('That course has no chapters yet'); return { name: c.name, coder: c.key, lang, topics: ready };
    },
  };
}
