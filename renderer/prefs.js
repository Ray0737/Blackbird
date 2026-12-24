// Theme and language: a classic script in <head>, so the saved look is set before anything draws.
// Both apply live (no reload), because a reload would close the open PDFs.
// ponytail: Thai is a word list matched against whole text nodes and title/placeholder/aria-label, kept up to date by
// a MutationObserver, so the app's code stays English. Ceiling: a string not listed here stays English; add it to TH or RX.
(() => {
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const root = document.documentElement;

  // Settings tiles: name, then frame, panel, document, text, accent, faint, then one line about it
  const THEMES = {
    mono: ['Mono', '#0a0a0a', '#121212', '#181818', '#ececec', '#ececec', '#5e5e5e', 'Dark greys with white highlights. Easy on the eyes at night.'],
    claude: ['Claude', '#0f0f0e', '#141413', '#1a1a19', '#f5f4ee', '#d97757', '#7d7c75', 'Warm near-black with one orange, like the Claude app.'],
    light: ['Light', '#ececec', '#ffffff', '#f5f5f5', '#111111', '#111111', '#9a9a9a', 'White panels on light grey, black text. Best in daylight.'],
  };
  const theme = t => { if (!THEMES[t]) t = 'mono'; root.dataset.theme = t; put('bb-theme', t); dispatchEvent(new Event('bb-theme')); };
  root.dataset.theme = THEMES[get('bb-theme')] ? get('bb-theme') : 'mono';

  const TH = {
    // shell
    'Files': 'ไฟล์', 'Hand': 'ลายมือ', 'Chat': 'แชท', 'Lines': 'บรรทัด', 'Export': 'ส่งออก', 'Open': 'เปิดอยู่', 'Recent': 'ล่าสุด',
    'Open a PDF': 'เปิด PDF', 'Open a PDF (Ctrl+O)': 'เปิด PDF (Ctrl+O)', 'Settings': 'การตั้งค่า', 'Views': 'มุมมอง', 'Panels': 'แผง',
    'Document': 'เอกสาร', 'Open PDFs': 'PDF ที่เปิดอยู่', 'My handwriting': 'ลายมือของฉัน', 'Drag to resize': 'ลากเพื่อปรับขนาด',
    'Files (Ctrl+E)': 'ไฟล์ (Ctrl+E)', 'Hand: draw your handwriting (Ctrl+3)': 'ลายมือ: วาดลายมือของคุณ (Ctrl+3)',
    'Chat (Ctrl+1)': 'แชท (Ctrl+1)', 'Lines (Ctrl+2)': 'บรรทัด (Ctrl+2)', 'Export the PDF with your handwriting (Ctrl+S)': 'ส่งออก PDF พร้อมลายมือของคุณ (Ctrl+S)',
    'Previous page': 'หน้าก่อน', 'Next page': 'หน้าถัดไป', 'Page number': 'เลขหน้า', 'Type a page and press Enter': 'พิมพ์เลขหน้าแล้วกด Enter',
    'Zoom in': 'ซูมเข้า', 'Zoom out': 'ซูมออก', 'Zoom in (Ctrl+scroll)': 'ซูมเข้า (Ctrl+เลื่อน)', 'Zoom out (Ctrl+scroll)': 'ซูมออก (Ctrl+เลื่อน)',
    'Zoom percent': 'เปอร์เซ็นต์ซูม', 'Type a zoom and press Enter': 'พิมพ์ค่าซูมแล้วกด Enter', 'Fit to width': 'พอดีความกว้าง',
    'No PDFs yet': 'ยังไม่มี PDF', 'Nothing open': 'ยังไม่ได้เปิดอะไร', 'Not found': 'ไม่พบไฟล์', 'Remove from Recent': 'เอาออกจากล่าสุด',
    'Open a PDF to start a chat.': 'เปิด PDF เพื่อเริ่มแชท', 'Open a PDF to see and edit its lines.': 'เปิด PDF เพื่อดูและแก้บรรทัด',
    'No handwriting yet: draw it first.': 'ยังไม่มีลายมือ: วาดก่อน', 'Go to Hand': 'ไปที่ลายมือ',
    'No handwriting yet: draw it in Hand': 'ยังไม่มีลายมือ: วาดในหน้าลายมือ', 'That file is not a handwriting export': 'ไฟล์นี้ไม่ใช่ไฟล์ลายมือที่ส่งออก',
    'That document is no longer open': 'เอกสารนั้นปิดไปแล้ว', 'Later': 'ภายหลัง', 'Restart': 'รีสตาร์ต',
    // lines
    'Search lines': 'ค้นหาบรรทัด', 'Page': 'หน้า', 'all': 'ทั้งหมด', 'Show page (empty = all)': 'แสดงหน้า (ว่าง = ทั้งหมด)',
    'Type a page to show only its lines; empty shows all': 'พิมพ์เลขหน้าเพื่อแสดงเฉพาะบรรทัดของหน้านั้น ว่างไว้แสดงทั้งหมด',
    'New line': 'บรรทัดใหม่', 'Adds it to the page in view; drag it to any page': 'เพิ่มลงหน้าที่เห็นอยู่ ลากไปหน้าไหนก็ได้',
    'Ink': 'หมึก', 'Size': 'ขนาด', 'Spacing': 'ระยะห่าง', 'Delete': 'ลบ', 'Duplicate': 'ทำซ้ำ', 'Edit line': 'แก้บรรทัด', 'Line text': 'ข้อความบรรทัด',
    'Type a page to move this line there': 'พิมพ์เลขหน้าเพื่อย้ายบรรทัดนี้ไป', 'Delete selected lines': 'ลบบรรทัดที่เลือก',
    // chat
    'New chat': 'แชทใหม่', 'Chat history': 'ประวัติแชท', 'Earlier chat': 'แชทก่อนหน้า', 'Search chats…': 'ค้นหาแชท…',
    'No chats yet': 'ยังไม่มีแชท', 'No chat matches': 'ไม่พบแชท', 'Message Claude…': 'พิมพ์ถึง Claude…', 'Send': 'ส่ง', 'Send (Enter)': 'ส่ง (Enter)',
    'Stop': 'หยุด', 'Stop Claude': 'หยุด Claude', 'Working…': 'กำลังทำงาน…', 'Effort': 'ความพยายาม', 'low': 'ต่ำ', 'medium': 'กลาง', 'high': 'สูง',
    'Something went wrong.': 'มีบางอย่างผิดพลาด', 'Looked at the document': 'ดูเอกสาร', 'Read page': 'อ่านหน้า', 'Looked at page': 'ดูหน้า',
    'Wrote on page': 'เขียนในหน้า', 'Changed a line': 'แก้บรรทัด', 'Removed a line': 'ลบบรรทัด',
    'Tell Claude what to write, e.g. "Answer questions 1 to 5 on page 2 in Thai."': 'บอก Claude ว่าจะให้เขียนอะไร เช่น "ตอบข้อ 1 ถึง 5 ในหน้า 2 เป็นภาษาไทย"',
    'No AI is set up yet: open AI settings (the gear above).': 'ยังไม่ได้ตั้งค่า AI: เปิดการตั้งค่า AI (รูปเฟืองด้านบน)',
    'AI settings': 'การตั้งค่า AI', 'AI settings: engines and API keys': 'การตั้งค่า AI: เอนจินและคีย์ API',
    // hand
    'Sets': 'ชุดตัวอักษร', 'Pen': 'ปากกา', 'Width': 'ความหนา', 'Join': 'เชื่อม', 'Off': 'ปิด', 'English': 'อังกฤษ', 'English + Thai': 'อังกฤษ + ไทย',
    'Join points': 'จุดเชื่อม', 'Style': 'สไตล์', 'Slant': 'เอียง', 'Messy': 'ความหวัด', 'Words': 'ระยะคำ', 'All': 'ทั้งหมด', 'To draw': 'ยังไม่วาด', 'Drawn': 'วาดแล้ว',
    'Pen width': 'ความหนาปากกา', 'Pen width (px)': 'ความหนาปากกา (px)', 'Join letters': 'เชื่อมตัวอักษร',
    'Show where each letter\'s link starts and ends, and drag them': 'แสดงจุดเริ่มและจุดจบของเส้นเชื่อมแต่ละตัว และลากปรับได้',
    'Lean every letter: right is +, left is -': 'เอียงทุกตัว: ขวาเป็น + ซ้ายเป็น -', 'How much each letter wobbles: 0 looks stamped': 'แต่ละตัวสั่นแค่ไหน: 0 ดูเหมือนปั๊ม',
    'Space between words': 'ระยะห่างระหว่างคำ', 'Clear this version': 'ล้างแบบนี้', 'Draw another version': 'วาดอีกแบบ',
    'Import a handwriting file (also the web tool\'s)': 'นำเข้าไฟล์ลายมือ (รวมไฟล์จากเว็บด้วย)', 'Import handwriting': 'นำเข้าลายมือ',
    'Export your handwriting to a file': 'ส่งออกลายมือเป็นไฟล์', 'Export handwriting': 'ส่งออกลายมือ', 'Save as font': 'บันทึกเป็นฟอนต์',
    'Save as font (.ttf): install it and type with it in Word, Canva or anywhere': 'บันทึกเป็นฟอนต์ (.ttf): ติดตั้งแล้วพิมพ์ใน Word, Canva หรือที่ไหนก็ได้',
    'Clear all handwriting': 'ล้างลายมือทั้งหมด', 'Erase everything': 'ลบทั้งหมด', 'Nothing drawn yet': 'ยังไม่ได้วาด', 'You\'re done :)': 'ครบแล้ว :)',
    'Bullet & ตัวเลข': 'สัญลักษณ์หัวข้อ & ตัวเลข', 'Greek': 'กรีก', 'Math': 'คณิตศาสตร์',
    // settings
    'Close': 'ปิด', 'Close (Esc)': 'ปิด (Esc)', 'Settings pages': 'หน้าการตั้งค่า', 'Appearance': 'รูปลักษณ์', 'AI engines': 'เอนจิน AI',
    'Claude Code (MCP)': 'Claude Code (MCP)', 'Theme': 'ธีม', 'Colour theme': 'ธีมสี', 'Pick a look. The PDF always stays white paper.': 'เลือกรูปลักษณ์ ส่วน PDF ยังเป็นกระดาษขาวเสมอ',
    'Open a PDF first': 'เปิด PDF ก่อน', 'In use': 'ใช้อยู่', 'Light': 'สว่าง', 'Update Info': 'อัปเดตข้อมูล',
    'Look, language and the AI that writes for you': 'หน้าตา ภาษา และ AI ที่เขียนให้คุณ', 'Uses its own sign-in.': 'ใช้การลงชื่อเข้าใช้ของตัวเอง',
    'Encrypted on this PC, only ever sent to that API.': 'เข้ารหัสไว้บนเครื่องนี้ ส่งไปที่ API นั้นเท่านั้น', 'OpenAI, or a local server such as Ollama.': 'OpenAI หรือเซิร์ฟเวอร์ในเครื่อง เช่น Ollama',
    'Encrypted on this PC. Leave blank for a local server.': 'เข้ารหัสไว้บนเครื่องนี้ ว่างไว้สำหรับเซิร์ฟเวอร์ในเครื่อง', 'Names, separated by commas.': 'ชื่อโมเดล คั่นด้วยจุลภาค',
    'Remove the saved key': 'ลบคีย์ที่บันทึกไว้',
    'Changes right away. The PDF always stays white paper.': 'เปลี่ยนทันที ส่วน PDF ยังเป็นกระดาษขาวเสมอ',
    'Dark greys with white highlights. Easy on the eyes at night.': 'เทาเข้มกับไฮไลต์สีขาว สบายตาตอนกลางคืน',
    'Warm near-black with one orange, like the Claude app.': 'ดำอมอุ่นกับสีส้มหนึ่งสี แบบแอป Claude',
    'White panels on light grey, black text. Best in daylight.': 'แผงสีขาวบนพื้นเทาอ่อน ตัวหนังสือดำ เหมาะกับตอนกลางวัน',
    'Changes right away and stays on this PC. The PDF always stays white paper.': 'เปลี่ยนทันทีและจำไว้ในเครื่องนี้ ส่วน PDF ยังเป็นกระดาษขาวเสมอ',
    'Menus, buttons and tips. Your chats, lines and PDFs stay as they are.': 'เมนู ปุ่ม และคำแนะนำ ส่วนแชท บรรทัด และ PDF ของคุณไม่เปลี่ยน',
    'Look': 'รูปลักษณ์', 'Interface language': 'ภาษาของแอป', 'Language': 'ภาษา', 'Menus and buttons. Your chats and PDFs stay as they are.': 'เมนูและปุ่ม ส่วนแชทและ PDF ของคุณไม่เปลี่ยน',
    'Claude Code and OpenCode use their own sign-in. API keys are encrypted on this PC and only ever sent to that API.': 'Claude Code และ OpenCode ใช้การลงชื่อเข้าใช้ของตัวเอง คีย์ API ถูกเข้ารหัสไว้บนเครื่องนี้และส่งไปที่ API นั้นเท่านั้น',
    'Found on this PC': 'พบในเครื่องนี้', 'Not installed': 'ยังไม่ได้ติดตั้ง', 'Claude API': 'Claude API', 'OpenAI-style API': 'API แบบ OpenAI',
    'Key': 'คีย์', 'Address': 'ที่อยู่', 'Models': 'โมเดล', 'Remove': 'เอาออก', 'Save': 'บันทึก', 'Cancel': 'ยกเลิก', 'Copy': 'คัดลอก', 'Copied': 'คัดลอกแล้ว',
    'Claude API key': 'คีย์ Claude API', 'OpenAI-style API key': 'คีย์ API แบบ OpenAI', 'API address': 'ที่อยู่ API', 'Model names, comma separated': 'ชื่อโมเดล คั่นด้วยจุลภาค',
    'Saved: type a new key to replace it': 'บันทึกแล้ว: พิมพ์คีย์ใหม่เพื่อแทนที่', 'Will be removed when you save': 'จะถูกเอาออกเมื่อบันทึก',
    'sk-… (blank for a local server)': 'sk-… (ว่างไว้สำหรับเซิร์ฟเวอร์ในเครื่อง)', 'Use from Claude Code': 'ใช้จาก Claude Code', 'Command': 'คำสั่ง',
    'Run this once in a terminal. Then Claude Code can write PDFs in your handwriting, also from your phone with claude --remote-control.': 'รันคำสั่งนี้ครั้งเดียวในเทอร์มินัล จากนั้น Claude Code จะเขียน PDF ด้วยลายมือของคุณได้ รวมถึงจากมือถือด้วย claude --remote-control',
    'Command that adds Blackbird to Claude Code': 'คำสั่งที่เพิ่ม Blackbird เข้า Claude Code',
  };
  // strings with a number or name inside
  const RX = [
    [/^(\d+) lines? · (.+)$/, (n, t) => `${n} บรรทัด · ${t}`],
    [/^(\d+) steps?$/, n => `${n} ขั้นตอน`],
    [/^Found on this PC · (\d+) models$/, n => `พบในเครื่องนี้ · ${n} โมเดล`],
    [/^Blackbird (.+) is ready$/, v => `Blackbird ${v} พร้อมแล้ว`],
    [/^Delete these (\d+) lines \(Del\)$/, n => `ลบ ${n} บรรทัดนี้ (Del)`],
    [/^Not drawn yet: (.+)$/, s => `ยังไม่ได้วาด: ${s}`],
    [/^Remove (.+) from Recent$/, s => `เอา ${s} ออกจากล่าสุด`],
    [/^Draw (.+)$/, s => `วาด ${s}`],
    [/^Page \(1 to (\d+)\)$/, n => `หน้า (1 ถึง ${n})`],
    [/^There is no page (\d+): the PDF has (\d+) pages$/, (p, n) => `ไม่มีหน้า ${p}: PDF นี้มี ${n} หน้า`],
  ];
  const tr = s => {
    const k = s.trim(); if (!k) return s;
    let v = TH[k];
    if (v === undefined) for (const [r, f] of RX) { const m = k.match(r); if (m) { v = f(...m.slice(1)); break; } }
    return v === undefined ? s : s.replace(k, v);
  };

  // never touch the PDF, its text layer, file and chat names, or what the AI and you wrote
  const SKIP = '#vc,.you,.ai,.hlist span,.rname,.tab span,script,style,title';
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  let th = false;
  const orig = new WeakMap(); // node -> its English: the text of a text node, { attr: text } for an element
  const pickO = (cur, o0) => o0 !== undefined && (cur === o0 || cur === tr(o0)) ? o0 : cur; // the app wrote new text: that is the new English
  function fix(n) {
    if (n.nodeType === 3) {
      const cur = n.nodeValue, o = pickO(cur, orig.get(n)); orig.set(n, o);
      const want = th ? tr(o) : o; if (want !== cur) n.nodeValue = want;
      return;
    }
    let m = orig.get(n);
    for (const a of ATTRS) {
      const cur = n.getAttribute(a); if (cur == null) continue;
      m ??= {}; const o = m[a] = pickO(cur, m[a]);
      const want = th ? tr(o) : o; if (want !== cur) n.setAttribute(a, want);
    }
    if (m) orig.set(n, m);
  }
  const skipped = n => (n.nodeType === 1 ? n : n.parentElement)?.closest(SKIP);
  function walk(r) {
    if (!r || skipped(r)) return;
    fix(r);
    const w = document.createTreeWalker(r, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    while (w.nextNode()) fix(w.currentNode);
  }
  const obs = new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (!skipped(r.target)) fix(r.target);
    }
  });
  function lang(l) {
    th = l === 'th'; root.lang = th ? 'th' : 'en'; put('bb-lang', root.lang);
    walk(document.body);
    if (th) obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    else obs.disconnect();
  }
  lang(get('bb-lang') === 'th' ? 'th' : 'en');

  window.bbPrefs = { THEMES, theme, lang, get now() { return { theme: root.dataset.theme, lang: root.lang }; }, tr };
})();
