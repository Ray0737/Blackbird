// The only bridge between the page and the main process: window.bb
const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke('bb:' + ch, ...a);

contextBridge.exposeInMainWorld('bb', {
  welcome: () => call('welcome'), // may the help cards open by themselves
  bin: () => call('bin'), binPut: l => call('binPut', l), binBack: id => call('binBack', id), binDrop: ids => call('binDrop', ids), // the recycle bin: [{ id, kind, title, at }]
  search: w => call('search', w), // everything that has the words
  zoom: z => webFrame.setZoomFactor(z), // the whole window
  openPdf: () => call('openPdf'),
  openWorkPdf: rel => call('openWorkPdf', rel), // a PDF in the work folder
  pathOf: f => webUtils.getPathForFile(f), // a dropped file's path on disk
  openPaths: paths => call('openPaths', paths),
  // Make: designs saved in the data folder; pages drawn off screen for export and for the AI's page_image
  designs: () => call('designs'),
  loadDesign: id => call('loadDesign', id),
  saveDesign: (id, d) => call('saveDesign', id, d),
  deleteDesign: id => call('deleteDesign', id),
  designImage: (page, w, h) => call('designImage', page, w, h),
  exportDesign: (name, pages, w, h, type, id, nums) => call('exportDesign', name, pages, w, h, type, id, nums),
  // the work folder: designs, rules, images and exports as files (paths are always inside it)
  work: open => call('work', open), // open = the folders unfolded in the list
  pickWork: () => call('pickWork'),
  addFiles: () => call('addFiles'), // pick files and move them into the work folder
  closeWork: () => call('closeWork'),
  createDesign: (name, d) => call('createDesign', name, d),
  workImages: () => call('workImages'),
  workImage: rel => call('workImage', rel),
  findFiles: match => call('findFiles', match),
  readFile: path => call('readFile', path),
  findAway: (folder, match) => call('findAway', folder, match), // outside the work folder: { need } until the user says yes (src/reach.js)
  listFolder: path => call('listFolder', path),
  openPage: url => call('openPage', url),
  reachAllow: id => call('reachAllow', id),
  reachMode: m => call('reachMode', m), // auto, remember or ask
  reached: () => call('reached'), // what was allowed for good
  reachForget: id => call('reachForget', id),
  addImage: (name, bytes) => call('addImage', name, bytes),
  openFile: rel => call('openFile', rel),
  showFile: rel => call('showFile', rel),
  // the Brain: modules and lessons in the work folder's brain folder
  brain: () => call('brain'), // the modules, or null when no folder is open
  brainNew: m => call('brainNew', m),
  presets: () => call('presets'), presetAdd: () => call('presetAdd'), presetDrop: id => call('presetDrop', id), brainPreset: (ids, lang) => call('brainPreset', ids, lang), brainPresetIn: (id, lang) => call('brainPresetIn', id, lang), // src/presets.js; -> the ids of the new modules
  brainAdd: (id, topics, up) => call('brainAdd', id, topics, up),
  brainHome: () => call('brainHome'), brainUse: () => call('brainUse'), brainPick: () => call('brainPick'),
  ctx: () => call('ctx'), // { ok, handoff: { working, decided, next, rest, by, at }, now: [lines], list: [{ key, name, file, kind, topics, by, text, at }] }
  setHandoff: parts => call('setHandoff', parts), ctxTopics: (key, topics, f) => call('ctxTopics', key, topics, f), ctxDrop: key => call('ctxDrop', key),
  ctxAdd: () => call('ctxAdd'), // the user picks files -> { added: [key], failed: [words] }
  brainEdit: (id, x) => call('brainEdit', id, x), // { name, topics: [{ id, title, part, up }] }
  brainMark: (id, topic) => call('brainMark', id, topic),
  brainLink: (id, tid, links) => call('brainLink', id, tid, links),
  brainRead: (id, tid) => call('brainRead', id, tid), // { lesson, notes, rel }
  brainWrite: (id, tid, text) => call('brainWrite', id, tid, text),
  brainNote: (id, tid, text) => call('brainNote', id, tid, text),
  brainDrop: (id, tid) => call('brainDrop', id, tid),
  rules: () => call('rules'),
  setRules: t => call('setRules', t),
  onWork: f => ipcRenderer.on('bb:workChanged', (e, ids) => f(ids)),
  // everything in one file, for another PC
  exportAll: prefs => call('exportAll', prefs),
  pickBackup: () => call('pickBackup'),
  importAll: prefs => call('importAll', prefs),
  wipe: () => call('wipe'), // deletes everything but the chats; reload after it
  reload: () => call('reload'),
  initialFiles: () => call('initialFiles'),
  recent: () => call('recent'),
  openRecent: path => call('openRecent', path),
  forgetRecent: path => call('forgetRecent', path),
  loadState: key => call('loadState', key),
  saveState: (key, state) => call('saveState', key, state),
  plans: () => call('plans'), // the Calendar
  savePlans: list => call('savePlans', list),
  sets: () => call('sets'), // quizzes and flashcards
  saveSets: list => call('saveSets', list),
  webSave: (id, lang) => call('webSave', id, lang), // one of them as a web page: { path, left } or null
  gitNow: () => call('gitNow'), gitStatus: () => call('gitStatus'), gitSignIn: () => call('gitSignIn'), gitSignOut: () => call('gitSignOut'), // Settings, Developer
  gitPublish: (id, lang) => call('gitPublish', id, lang), gitDown: path => call('gitDown', path),
  notes: key => call('notes', key), // the AI's notes: { about, here }
  setNotes: (key, text) => call('setNotes', key, text), // key = 'about' or a chat's key
  weak: (add, drop) => call('weak', add, drop),
  onNotes: f => ipcRenderer.on('bb:notes', (e, key) => f(key)),
  history: () => call('history'), // every past chat: { id, title, at, files }
  loadChat: id => call('loadChat', id),
  dropChats: ids => call('dropChats', ids), // to the recycle bin
  saveChat: (id, c) => call('saveChat', id, c),
  context: (id, files, note) => call('context', id, files, note), // what a chat works with now, when it changes in the middle of a turn
  openDoc: key => call('openDoc', key),
  alarm: a => call('alarm', a), // the Timer: { at, title, body } or null
  onAlarm: f => ipcRenderer.on('bb:alarm', () => f()),
  watchAway: (min, title, body) => call('watchAway', min, title, body),
  onAway: f => ipcRenderer.on('bb:away', () => f()),
  savePdf: (name, bytes, out) => call('savePdf', name, bytes, out), // out = into the work folder's output folder
  findHandwriting: () => call('findHandwriting'),
  pickHandwriting: () => call('pickHandwriting'),
  saveHandwriting: text => call('saveHandwriting', text),
  exportHandwriting: text => call('exportHandwriting', text),
  exportFont: bytes => call('exportFont', bytes),
  send: (key, text, opts) => call('send', key, text, opts),
  ai: () => call('ai'),
  grade: (items, who) => call('grade', items, who), // a quiz's written answers, marked by the AI that is picked
  setAi: v => call('setAi', v),
  openLink: url => call('openLink', url), // a web address in a reply, in the user's browser
  geminiKeyPage: () => call('geminiKeyPage'),
  ocModels: () => call('ocModels'),
  mcpCommand: () => call('mcpCommand'),
  installUpdate: () => call('installUpdate'),
  onUpdate: f => ipcRenderer.on('bb:update', (e, version) => f(version)),
  stop: key => call('stop', key),
  onItem: f => ipcRenderer.on('bb:item', (e, key, item) => f(key, item)),
  onTool: f => ipcRenderer.on('bb:tool', (e, id, key, name, args) => f(id, key, name, args)),
  toolReply: (id, r) => ipcRenderer.send('bb:toolReply', id, r),
});
