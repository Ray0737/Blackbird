// The only bridge between the page and the main process: window.bb
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke('bb:' + ch, ...a);

contextBridge.exposeInMainWorld('bb', {
  openPdf: () => call('openPdf'),
  openFolder: () => call('openFolder'),
  pathOf: f => webUtils.getPathForFile(f), // a dropped file's path on disk
  openPaths: paths => call('openPaths', paths),
  // Make: designs saved in the data folder; pages drawn off screen for export and for the AI's page_image
  designs: () => call('designs'),
  loadDesign: id => call('loadDesign', id),
  saveDesign: (id, d) => call('saveDesign', id, d),
  deleteDesign: id => call('deleteDesign', id),
  designImage: (page, w, h) => call('designImage', page, w, h),
  exportDesign: (name, pages, w, h, type) => call('exportDesign', name, pages, w, h, type),
  initialFiles: () => call('initialFiles'),
  recent: () => call('recent'),
  openRecent: path => call('openRecent', path),
  forgetRecent: path => call('forgetRecent', path),
  loadState: key => call('loadState', key),
  saveState: (key, state) => call('saveState', key, state),
  savePdf: (name, bytes) => call('savePdf', name, bytes),
  findHandwriting: () => call('findHandwriting'),
  pickHandwriting: () => call('pickHandwriting'),
  saveHandwriting: text => call('saveHandwriting', text),
  exportHandwriting: text => call('exportHandwriting', text),
  exportFont: bytes => call('exportFont', bytes),
  send: (key, text, opts) => call('send', key, text, opts),
  ai: () => call('ai'),
  setAi: v => call('setAi', v),
  ocModels: () => call('ocModels'),
  mcpCommand: () => call('mcpCommand'),
  installUpdate: () => call('installUpdate'),
  onUpdate: f => ipcRenderer.on('bb:update', (e, version) => f(version)),
  stop: key => call('stop', key),
  onItem: f => ipcRenderer.on('bb:item', (e, key, item) => f(key, item)),
  onTool: f => ipcRenderer.on('bb:tool', (e, id, key, name, args) => f(id, key, name, args)),
  toolReply: (id, r) => ipcRenderer.send('bb:toolReply', id, r),
});
