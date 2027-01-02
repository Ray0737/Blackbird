// Language: a classic script in <head>, so the saved one is set before anything draws.
// It applies live (no reload), because a reload would close the open PDFs.
// ponytail: Thai is a word list matched against whole text nodes and title/placeholder/aria-label, kept up to date by
// a MutationObserver, so the app's code stays English. Ceiling: a string not listed here stays English; add it to TH or RX.
(() => {
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const root = document.documentElement;


  const TH = {
    'Changed your Brain': 'แก้สมองของคุณแล้ว', 'The AI wants to remove this from your Brain': 'AI ขอเอาสิ่งนี้ออกจากสมองของคุณ',
    'University': 'มหาวิทยาลัย', 'School exam': 'สอบที่โรงเรียน', 'Assignment': 'การบ้าน', 'Work': 'งาน', 'Study plan': 'แผนอ่านหนังสือ', 'Make a study plan': 'ทำแผนอ่านหนังสือ', 'For': 'สำหรับ', 'Exam': 'การสอบ', 'Study days': 'วันที่อ่าน', 'What to learn': 'เรื่องที่ต้องอ่าน', 'From your Brain': 'จากสมองของคุณ', 'Other topics, one on each line': 'หัวข้ออื่น บรรทัดละเรื่อง', 'Topics, one on each line': 'หัวข้อ บรรทัดละเรื่อง', 'Make the plan': 'สร้างแผน', 'There is no day to study before it: choose an earlier start or more days': 'ไม่มีวันให้อ่านก่อนสอบ เลือกวันเริ่มให้เร็วขึ้นหรือเพิ่มวันอ่าน', 'Too many topics for so few days: choose fewer topics or more days': 'หัวข้อมากเกินไปสำหรับวันที่มี เลือกหัวข้อน้อยลงหรือเพิ่มวัน', 'Choose a module or type a topic': 'เลือกวิชาหรือพิมพ์หัวข้อ', 'Make the study plan again': 'ทำแผนอ่านหนังสือใหม่', 'study days that are not done go to the recycle bin.': 'วันอ่านที่ยังไม่ได้ทำจะไปอยู่ในถังขยะ', 'Make it again': 'ทำใหม่', 'plans go to the recycle bin.': 'แผนจะไปอยู่ในถังขยะ', 'exercises go to the recycle bin.': 'แบบฝึกหัดจะไปอยู่ในถังขยะ', 'chats go to the recycle bin. Files and exercises stay.': 'แชทจะไปอยู่ในถังขยะ ไฟล์และแบบฝึกหัดยังอยู่', 'Search everything…': 'ค้นหาทุกอย่าง…', 'Search everything': 'ค้นหาทุกอย่าง', 'Chats, plans, Brain topics, exercises and files (Ctrl+K)': 'แชท แผน หัวข้อในสมอง แบบฝึกหัด และไฟล์ (Ctrl+K)', 'Chats': 'แชท', 'Recycle bin': 'ถังขยะ', 'Things you delete stay here for 30 days.': 'สิ่งที่คุณลบจะอยู่ที่นี่ 30 วัน', 'The recycle bin is empty': 'ถังขยะว่างเปล่า', 'Restore': 'กู้คืน', 'Empty': 'ล้าง', 'Delete for good': 'ลบถาวร', 'Type at least 2 letters': 'พิมพ์อย่างน้อย 2 ตัวอักษร', 'Nothing has those words': 'ไม่พบคำนี้', 'Plan': 'แผน', 'Topic': 'หัวข้อ', 'Module': 'วิชา', 'Design': 'งานออกแบบ', 'General': 'ทั่วไป', 'Help': 'ช่วยเหลือ', 'Quick help: what each part does': 'ดูแบบย่อ: แต่ละส่วนทำอะไรได้', 'Manual': 'คู่มือ', 'Previous': 'ก่อนหน้า', 'Added a study plan': 'เพิ่มแผนอ่านหนังสือแล้ว',
    "things will be gone. This can't be undone.": 'รายการจะหายไปถาวร ย้อนกลับไม่ได้',
    'Notes and rules': 'โน้ตและกฎ', 'Get started': 'เริ่มต้น', 'AI setup': 'ตั้งค่า AI', 'Write and design': 'เขียนและออกแบบ', 'Study and plan': 'เรียนและวางแผน', 'Keyboard': 'คีย์ลัด',
    // the AI picker
    'Anthropic, with your Claude plan': 'Anthropic ใช้แพ็กเกจ Claude ของคุณ', 'Anthropic, with your API key': 'Anthropic ใช้คีย์ API ของคุณ', 'Google, with your API key': 'Google ใช้คีย์ API ของคุณ', 'Your own API (beta)': 'API ของคุณเอง (beta)', 'The address you set in Settings': 'ที่อยู่ที่ตั้งไว้ในการตั้งค่า', 'Models from many companies': 'โมเดลจากหลายบริษัท',
    'For complex work and everyday tasks': 'สำหรับงานซับซ้อนและงานทั่วไป', 'Most efficient for simpler tasks': 'คุ้มที่สุดสำหรับงานง่าย ๆ', 'Fastest for quick answers': 'เร็วที่สุด สำหรับคำตอบสั้น ๆ',
    'Light, most free use per day': 'เบา ใช้ฟรีต่อวันได้มากที่สุด', 'The Flash before Gemini 4': 'รุ่น Flash ก่อน Gemini 4', 'For long coding and reasoning': 'สำหรับงานโค้ดยาวและการคิดวิเคราะห์', 'Newest, for everyday tasks': 'ใหม่ที่สุด สำหรับงานทั่วไป',
    // the Brain
    'Brain': 'สมอง', 'Brain: what you are learning and how well you know it': 'สมอง: สิ่งที่คุณกำลังเรียน และรู้ดีแค่ไหน', 'Modules': 'โมดูล', 'Your notes': 'โน้ตของคุณ',
    'Your notes (Ctrl+2)': 'โน้ตของคุณ (Ctrl+2)', 'Your own notes on this topic. The tutor can read them too.': 'โน้ตของคุณเองเรื่องนี้ ติวเตอร์อ่านได้ด้วย', 'Unexplored': 'ยังไม่สำรวจ', 'Exploring': 'กำลังสำรวจ', 'Known': 'รู้แล้ว', 
    'What do you want to know?': 'อยากรู้เรื่องอะไร', 
    'e.g. Physics M.5, Python, Linear algebra': 'เช่น ฟิสิกส์ ม.5, Python, พีชคณิตเชิงเส้น', 
    'Add': 'เพิ่ม', 
    'Missed last time': 'ข้อที่ผิดครั้งก่อน', 'Written by AI from your PDF. Boxes marked as not from it may need a check.': 'AI เขียนจาก PDF ของคุณ ส่วนที่บอกว่าไม่ได้มาจาก PDF ควรตรวจสอบอีกครั้ง', 'Written by AI with no source, so check anything important. You can edit the file.': 'AI เขียนโดยไม่มีแหล่งอ้างอิง เรื่องสำคัญควรตรวจสอบ คุณแก้ไฟล์เองได้',
    'You know this one. It comes back for a quick review.': 'เรื่องนี้คุณรู้แล้ว จะกลับมาให้ทบทวนสั้น ๆ', 'Get 80% in a quiz to mark this as Known.': 'ทำควิซให้ได้ 80% เพื่อให้เรื่องนี้เป็น รู้แล้ว', 'Next:': 'ถัดไป:', 'Writing the lesson…': 'กำลังเขียนบทเรียน…', 'No lesson yet.': 'ยังไม่มีบทเรียน', 'Write the lesson': 'เขียนบทเรียน',
    'Write the lesson again': 'เขียนบทเรียนใหม่', 
    'Show the file': 'แสดงไฟล์', 'Show the folder': 'แสดงโฟลเดอร์', 'Remove this topic': 'เอาหัวข้อนี้ออก',
    'Write again': 'เขียนใหม่', 'More': 'เพิ่มเติม', 'The AI replaces this lesson, with any changes you made in it. Your own notes stay.': 'AI จะเขียนทับบทเรียนนี้ รวมถึงส่วนที่คุณแก้ไว้ โน้ตของคุณยังอยู่', 'This topic goes back to Unexplored and its quiz results are cleared. The lesson and your notes stay.': 'หัวข้อนี้จะกลับเป็น ยังไม่สำรวจ และผลควิซจะถูกล้าง บทเรียนและโน้ตของคุณยังอยู่', ': its lesson and your notes on it go to the recycle bin.': ': บทเรียนและโน้ตของคุณจะไปอยู่ในถังรีไซเคิล',
    ': its folder, with every lesson and your notes, goes to the recycle bin.': ': โฟลเดอร์ รวมบทเรียนและโน้ตทั้งหมด จะไปอยู่ในถังรีไซเคิล', 'You know this one now.': 'เรื่องนี้คุณรู้แล้ว', 'The AI is still answering. Try again when it is done.': 'AI ยังตอบอยู่ ลองใหม่เมื่อตอบเสร็จ', 'Its module is not in the open folder, so the chat opens by itself.': 'โมดูลของแชทนี้ไม่ได้อยู่ในโฟลเดอร์ที่เปิด จึงเปิดเฉพาะแชท', 'Ask about this topic, or ask for other topics in the module.': 'ถามเรื่องนี้ หรือขอหัวข้ออื่นในโมดูลก็ได้',
    'Looked at your Brain': 'ดูสมองของคุณ', 'Read the lesson': 'อ่านบทเรียน', 'Wrote the lesson': 'เขียนบทเรียนแล้ว', 
    'Language, your design rules, what the AI knows about you and the AI that writes for you': 'ภาษา กฎการออกแบบ สิ่งที่ AI รู้เกี่ยวกับคุณ และ AI ที่เขียนให้คุณ', 
    'Choose another folder': 'เลือกโฟลเดอร์อื่น', 'Choose a folder': 'เลือกโฟลเดอร์', 'Add to the map': 'เพิ่มในแผนที่', 'Saved in': 'เก็บไว้ใน', 'Change folder': 'เปลี่ยนโฟลเดอร์', 'Exploring…': 'กำลังสำรวจ…', 'Click the title to explore it': 'คลิกชื่อเรื่องเพื่อสำรวจ', 'Close the chat': 'ปิดแชท',
    'Nothing on the map yet': 'แผนที่ยังว่างอยู่', 'No folder chosen': 'ยังไม่ได้เลือกโฟลเดอร์', 'Ask anything about this': 'ถามอะไรก็ได้เกี่ยวกับเรื่องนี้', 'Talk with AI': 'คุยกับ AI', 'Explore more': 'สำรวจเพิ่ม', 'Mark as known': 'ทำเครื่องหมายว่ารู้แล้ว', 'Not known yet': 'ยังไม่รู้', 'Lesson and notes': 'บทเรียนและโน้ต', 'Notes': 'โน้ต', 'Remove from the map': 'เอาออกจากแผนที่', 'Write a lesson': 'เขียนบทเรียน', ', with every topic under it. Their lessons and your notes go to the recycle bin.': ' รวมทุกหัวข้อข้างใต้ บทเรียนและโน้ตของคุณจะไปอยู่ในถังรีไซเคิล', 'Added topics': 'เพิ่มหัวข้อแล้ว',
    'What the AI keeps in mind about you. The handoff and the context of each file are in': 'สิ่งที่ AI จำเกี่ยวกับคุณ ส่วนหน้าส่งต่องานและบริบทของแต่ละไฟล์อยู่ใน', 'Map': 'แผนที่', 'Context': 'บริบท', 'Files': 'ไฟล์', 'Everything': 'ทุกอย่าง',
    'On the map': 'บนแผนที่', 'Handoff': 'ส่งต่องาน', 'Right now': 'ตอนนี้', 'You': 'คุณ', 'Topics:': 'หัวข้อ:',
    'Set up your Brain': 'เริ่มตั้งค่าสมองของคุณ', 'Topics': 'หัวข้อ', 
    'Learn first': 'อยากเรียนก่อน', 'Type one, then + for the next.': 'พิมพ์หนึ่งเรื่อง แล้วกด + เพื่อเพิ่มเรื่องต่อไป', 'Add another': 'เพิ่มอีก', 'Physics M.5': 'ฟิสิกส์ ม.5', 'No topics yet': 'ยังไม่มีหัวข้อ', 'nothing planned': 'ยังไม่มีแผน', 'no topics yet': 'ยังไม่มีหัวข้อ', 'What it is:\nDone:\nNext:': 'คืออะไร:\nทำแล้ว:\nต่อไป:', 'What it makes': 'สิ่งที่จะสร้าง', 
    'Working on': 'กำลังทำ', 'Your project and when it is due.': 'โปรเจกต์และกำหนดส่ง', 'e.g. Science fair report on sound waves, due 20 January': 'เช่น รายงานวิทยาศาสตร์เรื่องคลื่นเสียง ส่งวันที่ 20 มกราคม', 'Decided': 'ตัดสินใจแล้ว',
    'What the AI should not ask again.': 'เรื่องที่ AI ไม่ต้องถามอีก', 'e.g. The report is in Thai, with short sentences': 'เช่น รายงานเป็นภาษาไทย ใช้ประโยคสั้น ๆ', 'What to do first.': 'สิ่งที่ต้องทำก่อน', 'e.g. Finish the part on wave speed, then the slides': 'เช่น ทำส่วนเรื่องความเร็วคลื่นให้เสร็จ แล้วทำสไลด์',
    'Also in the file': 'มีในไฟล์นี้ด้วย', 'Last written by': 'เขียนล่าสุดโดย', 'Nobody has written here yet': 'ยังไม่มีใครเขียนที่นี่',
    'What the next AI needs to know.': 'สิ่งที่ AI ตัวถัดไปต้องรู้', 'From a PDF': 'จาก PDF', 'Add context file': 'เพิ่มไฟล์บริบท', 'Recent files': 'ไฟล์ล่าสุด', 'Select': 'เลือก', 'Select all': 'เลือกทั้งหมด', 'selected': 'รายการที่เลือก', 'Change type': 'เปลี่ยนประเภท', 'Delete what you selected': 'ลบที่เลือกไว้', "plans will be deleted. This can't be undone.": 'แผนจะถูกลบ และกู้คืนไม่ได้', "exercises will be deleted. This can't be undone.": 'แบบฝึกหัดจะถูกลบ และกู้คืนไม่ได้', 'chats will be deleted. Notebook and Brain chats go to the recycle bin; Calendar chats are gone for good. Files and exercises stay.': 'แชทจะถูกลบ แชทสมุดโน้ตและสมองไปที่ถังขยะ แชทปฏิทินหายถาวร ไฟล์และแบบฝึกหัดยังอยู่', 'on the map will be removed, with every topic under them. Lessons, notes and contexts go to the recycle bin; your own files stay.': 'รายการบนแผนที่จะถูกลบ พร้อมหัวข้อที่อยู่ใต้ลงไป บทเรียน โน้ต และบริบทไปที่ถังขยะ ไฟล์ของคุณยังอยู่', 'A chat the AI is still answering was kept.': 'แชทที่ AI กำลังตอบอยู่ไม่ถูกลบ',
    'Add a file to see which topics it is about': 'เพิ่มไฟล์เพื่อดูว่าเกี่ยวกับหัวข้อไหน', 'Click every topic this file is about:': 'คลิกทุกหัวข้อที่ไฟล์นี้เกี่ยวข้อง:', 'No context yet': 'ยังไม่มีบริบท', 'Writing its context…': 'กำลังเขียนบริบท…', 'Type a title above. It goes here, and you click it to talk with the AI or explore more.': 'พิมพ์ชื่อเรื่องด้านบน แล้วมันจะขึ้นตรงนี้ คลิกเพื่อคุยกับ AI หรือสำรวจเพิ่ม',
    'Write its context': 'เขียนบริบท', 'Update its context': 'อัปเดตบริบท', 'Read its context': 'อ่านบริบท', 'Link to topics': 'เชื่อมกับหัวข้อ', 'Open the file': 'เปิดไฟล์',
    'Read the context': 'อ่านบริบท', ': its context goes to the recycle bin. The file itself stays.': ': บริบทจะไปอยู่ในถังรีไซเคิล ตัวไฟล์ยังอยู่',
    'Every AI also gets this with each message. It fills in by itself. Click a line to change it.': 'AI ทุกตัวได้รับข้อมูลนี้พร้อมทุกข้อความ ข้อมูลอัปเดตเอง คลิกบรรทัดเพื่อแก้ไข', 'Your plans, so the AI knows what is due.': 'แผนของคุณ เพื่อให้ AI รู้ว่าอะไรใกล้ถึงกำหนด', 'Your quizzes and flashcards, so it knows what to practise.': 'ควิซและแฟลชการ์ดของคุณ เพื่อให้ AI รู้ว่าควรฝึกอะไร', 'How far you are, so it does not repeat what you know.': 'คุณเรียนถึงไหนแล้ว เพื่อไม่ให้ AI สอนเรื่องที่รู้แล้วซ้ำ',
    'Everything stays in one folder on your computer.': 'ทุกอย่างอยู่ในโฟลเดอร์เดียวบนเครื่องของคุณ', 'What you are doing, for every AI to read': 'สิ่งที่คุณกำลังทำ ให้ AI ทุกตัวอ่าน', 'A page on each file you add': 'หนึ่งหน้าต่อไฟล์ที่คุณเพิ่ม', 'Its topics and your notes': 'หัวข้อและโน้ตของคุณ', 'Each title': 'แต่ละเรื่อง', 'Nothing is saved until you press this.': 'จะไม่บันทึกอะไรจนกว่าคุณจะกดปุ่มนี้', 'Choose a folder at the top first.': 'เลือกโฟลเดอร์ด้านบนก่อน', 'Create my Brain': 'สร้างสมองของฉัน',
    'Your files': 'ไฟล์ของคุณ', 'Titles on your map': 'เรื่องบนแผนที่ของคุณ', 'Chats and Calendar': 'แชทและปฏิทิน', 'Every AI reads this before it answers. Write it yourself, or let the AI do it from your chats, files and map.': 'AI ทุกตัวอ่านหน้านี้ก่อนตอบ เขียนเองก็ได้ หรือให้ AI เขียนจากแชท ไฟล์ และแผนที่ของคุณ', 'Writing…': 'กำลังเขียน…', 'What it is, what is done and what is next.': 'คืออะไร ทำอะไรแล้ว และต้องทำอะไรต่อ', 'Explore it': 'สำรวจเรื่องนี้', 'Not now': 'ไว้ก่อน', 'Suggest related topics': 'แนะนำเรื่องที่เกี่ยวข้อง', 'Suggested related topics': 'แนะนำเรื่องที่เกี่ยวข้องแล้ว',
    'Nothing here yet': 'ยังไม่มีอะไรที่นี่', 'Add a file, and every AI can read and update what is known about it here.': 'เพิ่มไฟล์ แล้ว AI ทุกตัวจะอ่านและอัปเดตสิ่งที่รู้เกี่ยวกับไฟล์ได้ที่นี่', 'Not linked to the map yet': 'ยังไม่ได้เชื่อมกับแผนที่', 'What the AI knows': 'สิ่งที่ AI รู้', 
    'Update with AI': 'ให้ AI อัปเดต', 'Write with AI': 'ให้ AI เขียน', 'Open file': 'เปิดไฟล์', 'Change topics': 'เปลี่ยนหัวข้อ',
    // the tutor, exercises, timer, history, notes
    'Start with': 'เริ่มจาก', 'Notebook': 'สมุดโน้ต', 'Notebook: your chats, PDFs and designs (Ctrl+E)': 'สมุดโน้ต: แชท PDF และงานออกแบบของคุณ (Ctrl+E)', 'Notebook files': 'ไฟล์ในสมุดโน้ต', 'Open any PDF': 'เปิด PDF ไหนก็ได้', 'make a new design': 'สร้างงานออกแบบใหม่', 'Add a file': 'เพิ่มไฟล์', 'Open a work folder first': 'เปิดโฟลเดอร์งานก่อน', 'The file is moved into that folder, so your work stays in one place.': 'ไฟล์จะถูกย้ายเข้าโฟลเดอร์นั้น งานของคุณจะอยู่ที่เดียวกัน', 'Show fewer': 'แสดงน้อยลง', 'Remove from the list': 'เอาออกจากรายการ', 'No files yet': 'ยังไม่มีไฟล์', 'Files in this chat': 'ไฟล์ในแชทนี้', 'Take out of this chat': 'เอาออกจากแชทนี้', 'Chats without a file': 'แชทที่ไม่มีไฟล์', 'New chat (Ctrl+N)': 'แชทใหม่ (Ctrl+N)', 'Start a design by hand': 'เริ่มออกแบบเอง', 'Ask anything, say what to write on the PDF, or what to make from it, e.g. "6 slides from this for my M.5 class".': 'ถามอะไรก็ได้ บอกว่าให้เขียนอะไรบน PDF หรือให้ทำอะไรจากมัน เช่น "ทำสไลด์ 6 หน้าจากเรื่องนี้ให้ห้อง ม.5"', 'Started a design': 'เริ่มงานออกแบบ', 'Switched to': 'เปลี่ยนไปที่', 'That chat is not here any more.': 'ไม่มีแชทนี้แล้ว', 'goes to the recycle bin.': 'จะไปอยู่ในถังขยะ', 'The AI keeps these in mind for every design, before anything else.': 'AI ยึดกฎเหล่านี้กับทุกงานออกแบบ ก่อนอย่างอื่นทั้งหมด', 'Used for every design that is not in a folder.': 'ใช้กับทุกงานออกแบบที่ไม่ได้อยู่ในโฟลเดอร์', 'AI notes': 'โน้ตของ AI', 'What the AI keeps in mind, like a handoff. It updates them as you work, and you can change anything.': 'สิ่งที่ AI จำไว้ เหมือนส่งงานต่อ มันอัปเดตเองระหว่างที่คุณทำงาน และคุณแก้ได้ทุกอย่าง', 'Read only there: what is done, what was decided and what comes next.': 'ใช้เฉพาะที่นั่น: ทำอะไรไปแล้ว ตัดสินใจอะไร และต่อไปทำอะไร', 'Notes about you': 'โน้ตเกี่ยวกับคุณ', 'Notes for': 'โน้ตของ', 'Notes for this one': 'โน้ตของอันนี้', 'No name': 'ไม่มีชื่อ', 'Language, your design rules, the AI\'s notes and the AI that writes for you': 'ภาษา กฎการออกแบบ โน้ตของ AI และ AI ที่เขียนให้คุณ',
    'What are we working on?': 'วันนี้ทำอะไรกันดี', 'Ask anything, or drop a PDF or a folder here': 'ถามอะไรก็ได้ หรือลาก PDF หรือโฟลเดอร์มาวางที่นี่', 'Teach me something': 'สอนฉันหน่อย', 'Quiz me': 'ทดสอบฉัน', 'Make flashcards': 'ทำแฟลชการ์ด',
    'Fold or unfold': 'ย่อหรือขยาย', 'Exercises': 'แบบฝึก', 'Exercises: your quizzes and flashcards': 'แบบฝึก: ควิซและแฟลชการ์ดของคุณ',
    'Timer': 'จับเวลา', 'Timer: study, rest and come back': 'จับเวลา: เรียน พัก แล้วกลับมา', 'History': 'ประวัติ', 'History: every past chat': 'ประวัติ: แชททั้งหมดที่ผ่านมา', 'Made a quiz': 'ทำควิซ', 'Made flashcards': 'ทำแฟลชการ์ด',
    'Updated its notes': 'อัปเดตโน้ตของตัวเอง', 'About you': 'เกี่ยวกับคุณ', 'Read in every chat: how you like things, and your weak topics from quizzes.': 'ใช้ในทุกแชท: คุณชอบแบบไหน และเรื่องที่ยังไม่แม่นจากควิซ',
    'Nothing noted yet': 'ยังไม่มีโน้ต', 
    'Done': 'เสร็จ', 'Clear': 'ล้าง', 'Nothing to practise yet': 'ยังไม่มีอะไรให้ฝึก', 'Ask for an explanation in a chat in Notebook, then press Quiz me or Flashcards.': 'ให้ AI อธิบายในแชทของสมุดโน้ต แล้วกดทดสอบฉันหรือแฟลชการ์ด', 'Start a chat': 'เริ่มแชท', 'Nothing to review now': 'ตอนนี้ไม่มีอะไรต้องทบทวน',
    'Cards you forget come back sooner, the ones you know come back later.': 'การ์ดที่ลืมจะกลับมาเร็วขึ้น ที่จำได้จะกลับมาช้าลง', 'Cards come back here when it is time to see them again.': 'การ์ดจะกลับมาที่นี่เมื่อถึงเวลาทบทวน', 'Review': 'ทบทวน', 'Quizzes': 'ควิซ', 'Flashcards': 'แฟลชการ์ด', 'Missed questions': 'ข้อที่ตอบผิด',
    'Full screen': 'เต็มจอ', 'Exit full screen': 'ออกจากเต็มจอ', 'Add a topic here': 'เพิ่มหัวข้อตรงนี้', 'Add a topic under this one': 'เพิ่มหัวข้อย่อยใต้หัวข้อนี้', 'New topic': 'หัวข้อใหม่', 'Let the AI add topics': 'ให้ AI เพิ่มหัวข้อ', 'This topic is there already.': 'มีหัวข้อนี้อยู่แล้ว',
    'Submit': 'ส่งคำตอบ', 'To do': 'ต้องทำ', 'No quizzes yet': 'ยังไม่มีควิซ', 'No flashcards yet': 'ยังไม่มีแฟลชการ์ด',
'Delete this quiz': 'ลบควิซนี้', 'Delete these flashcards': 'ลบแฟลชการ์ดชุดนี้', 'will be deleted. This can\'t be undone.': 'จะถูกลบ และย้อนกลับไม่ได้', 'Deleted': 'ลบแล้ว', 'Again': 'ทำอีกครั้ง',
    'Start': 'เริ่ม', 'Right': 'ถูกต้อง', 'Next': 'ถัดไป',
    'Open chat': 'เปิดแชท', 'Close chat': 'ปิดแชท', 'Click a day to add one': 'กดที่วันเพื่อเพิ่มแผน', 'Notification:': 'แจ้งเตือน:', 'Caution:': 'ข้อควรระวัง:', 'Error:': 'ผิดพลาด:', 'Wrong': 'ผิด', 'Not answered': 'ไม่ได้ตอบ', 'Correct answer': 'คำตอบที่ถูก', 'Log': 'บันทึก', 'Run': 'ครั้งที่ทำ', 'Delete this run': 'ลบครั้งนี้', 'runs go to the recycle bin.': 'ครั้งที่ทำ จะไปอยู่ในถังขยะ', 'Its quiz or flashcards were deleted. Restore those first.': 'ควิซหรือแฟลชการ์ดของครั้งนี้ถูกลบไปแล้ว กู้คืนชุดนั้นก่อน', 'No runs yet. Finish a quiz or a round of flashcards and it is logged here.': 'ยังไม่มีบันทึก ทำควิซหรือแฟลชการ์ดจบแล้วจะแสดงที่นี่', 'Past runs': 'ครั้งที่ผ่านมา', 'Save run': 'เก็บไว้', 'Skipped': 'ข้าม', 'The last 5 are kept. Save one to keep it for good.': 'เก็บ 5 ครั้งล่าสุด กดเก็บไว้เพื่อไม่ให้หาย', 'The last 3 are kept. Save one to keep it for good.': 'เก็บ 3 ครั้งล่าสุด กดเก็บไว้เพื่อไม่ให้หาย', 'The answers of this run were not kept, only its score.': 'ครั้งนี้เก็บไว้เฉพาะคะแนน ไม่มีคำตอบ', 'Mark for review': 'ทำเครื่องหมายไว้ดูอีกครั้ง', 'Marked for review': 'ทำเครื่องหมายไว้', 'Cross it out': 'ตัดข้อนี้ออก', 'Put it back': 'เอากลับมา', 'Answered': 'ตอบแล้ว', 'Check your work': 'ตรวจทานคำตอบ', 'Press a number to go back to its question.': 'กดหมายเลขเพื่อกลับไปที่ข้อนั้น', 'Start timer': 'เริ่มจับเวลา', 'Resume': 'ทำต่อ', 'Checking': 'กำลังตรวจ', 'The AI is checking your written answers': 'AI กำลังตรวจคำตอบที่เขียน', 'The AI could not check, so the written answers are marked by the key': 'AI ตรวจไม่ได้ คำตอบที่เขียนจึงตรวจจากเฉลย',
    'Your answer': 'คำตอบของคุณ', 'Count it as right': 'นับว่าถูก', 'Forgot': 'ลืม', 'Knew it': 'จำได้', 'Show the answer': 'ดูคำตอบ', 'Front': 'ด้านหน้า',
    'All done': 'ครบแล้ว', 'You knew every one.': 'จำได้ทุกใบ', 'Its PDF was moved, changed or deleted.': 'PDF ของมันถูกย้าย แก้ไข หรือลบแล้ว', 'Study': 'เรียน',
    'Short break': 'พักสั้น', 'Long break': 'พักยาว', 'Pause': 'หยุดชั่วคราว', 'Go on': 'ทำต่อ', 'Skip': 'ข้าม', 'Start over': 'เริ่มใหม่',
    'Lengths': 'ความยาว', 'Rounds before a long break': 'จำนวนรอบก่อนพักยาว', 'min': 'นาที', 'Reminders': 'การเตือน', 'Start the next part by itself': 'เริ่มช่วงถัดไปเอง', 'Off: it waits for you to press Start.': 'ถ้าปิด จะรอให้คุณกดเริ่ม',
    'Notify me when a part ends': 'แจ้งเตือนเมื่อจบแต่ละช่วง', 'Also when Blackbird is behind other windows.': 'แม้ Blackbird จะอยู่หลังหน้าต่างอื่น', 'Remind me to come back': 'เตือนให้กลับมา', 'While studying, when you stop using Blackbird for this long.': 'ระหว่างช่วงเรียน เมื่อคุณไม่ได้ใช้ Blackbird นานเท่านี้', 'Minutes away': 'นาทีที่หายไป', 'Back to work': 'กลับมาเรียนต่อ',
    'Time for a break': 'ได้เวลาพัก', 'Time for a long break': 'ได้เวลาพักยาว', 'Still studying?': 'ยังเรียนอยู่ไหม', 'Your timer is running. Come back when you are ready.': 'นาฬิกายังเดินอยู่ พร้อมแล้วกลับมาได้เลย', 'Still studying? Your timer is running.': 'ยังเรียนอยู่ไหม นาฬิกายังเดินอยู่', 
    'The AI is still answering there. Try again when it is done.': 'AI ยังตอบอยู่ในนั้น ลองใหม่เมื่อเสร็จ', 'Lines, chats, handwriting, calendar, designs, exercises, AI notes, rules and settings in one file.': 'บรรทัด แชท ลายมือ ปฏิทิน งานออกแบบ แบบฝึก โน้ต AI กฎ และการตั้งค่า ในไฟล์เดียว', 'Delete my data': 'ลบข้อมูลของฉัน', 'Deletes everything Blackbird keeps on this PC, API keys too. Only your chats stay.': 'ลบทุกอย่างที่ Blackbird เก็บในเครื่องนี้ รวมถึงคีย์ API เหลือไว้แค่แชท', 'This deletes your lines, handwriting, calendar, designs kept in Blackbird, quizzes, flashcards, AI notes, rules, settings and API keys. Your chats, your PDFs and the files in your work folder stay. Export first if you may want any of it back: this can\'t be undone.': 'จะลบบรรทัด ลายมือ ปฏิทิน งานที่เก็บใน Blackbird ควิซ แฟลชการ์ด โน้ต AI กฎ การตั้งค่า และคีย์ API ส่วนแชท PDF และไฟล์ในโฟลเดอร์งานยังอยู่ ถ้าอาจอยากได้คืนให้ส่งออกไว้ก่อน เพราะย้อนกลับไม่ได้',
    // shell
    'Thai': 'ไทย', 'to start working,': 'เพื่อเริ่มทำงาน', 'or go to': 'หรือไปที่', 'to draw your letters': 'เพื่อวาดตัวอักษร', 'Stop editing join points': 'เลิกแก้จุดเชื่อม', "A handwriting file, also the web tool's": 'ไฟล์ลายมือ รวมไฟล์จากเว็บด้วย', 'Save your handwriting to a file': 'บันทึกลายมือเป็นไฟล์', 'A .ttf to install and type with in Word, Canva or anywhere': 'ไฟล์ .ttf ติดตั้งแล้วพิมพ์ได้ใน Word, Canva หรือที่ไหนก็ได้', 'Erase every letter you drew': 'ลบทุกตัวอักษรที่วาด', 'How thick the lines are': 'เส้นหนาแค่ไหน', 'Link letters that sit next to each other': 'เชื่อมตัวอักษรที่อยู่ติดกัน', 'Your handwriting': 'ลายมือของคุณ', 'Symbols': 'สัญลักษณ์', 'Font and handwriting': 'ฟอนต์และลายมือ', 'Text font': 'ฟอนต์ตัวอักษร', 'Thai text stays in LINE Seed.': 'ข้อความภาษาไทยยังใช้ LINE Seed', 'Draw your letters, and set the pen and how they join.': 'วาดตัวอักษร ตั้งค่าปากกาและการเชื่อมตัวอักษร',
    'Anthropic Sans is not on this PC': 'ไม่พบ Anthropic Sans ในเครื่องนี้', 'It belongs to Anthropic, so Blackbird cannot include it. If you have the font file, pick it once and Blackbird keeps it.': 'ฟอนต์นี้เป็นของ Anthropic Blackbird จึงใส่มาให้ไม่ได้ ถ้าคุณมีไฟล์ฟอนต์ เลือกครั้งเดียวแล้ว Blackbird จะเก็บไว้', 'Choose the file': 'เลือกไฟล์', 'That font file cannot be used': 'ใช้ไฟล์ฟอนต์นี้ไม่ได้',
    'Make slides or a poster': 'ทำสไลด์หรือโปสเตอร์', 'Draw my handwriting': 'วาดลายมือของฉัน', 'Hide or show the sidebar (Ctrl+B)': 'ซ่อนหรือแสดงแถบข้าง (Ctrl+B)', 'Hide or show the sidebar': 'ซ่อนหรือแสดงแถบข้าง',
    'Hand': 'ลายมือ', 'Chat': 'แชท', 'Lines': 'บรรทัด', 'Export': 'ส่งออก', 'Open': 'เปิด', 'Work folder': 'โฟลเดอร์งาน', 'Recent': 'ล่าสุด',
    'Open a PDF': 'เปิด PDF', 'Open a folder': 'เปิดโฟลเดอร์', 'Drop PDFs or a folder here': 'ลาก PDF หรือโฟลเดอร์มาวางที่นี่', 'Or': 'หรือ', 'or': 'หรือ', 'choose a PDF': 'เลือก PDF', 'Drop PDFs or a folder here, or': 'ลาก PDF หรือโฟลเดอร์มาวางที่นี่ หรือ', 'open a folder': 'เปิดโฟลเดอร์', 'Open a folder of PDFs': 'เปิดโฟลเดอร์ PDF', 'Open a PDF (Ctrl+O)': 'เปิด PDF (Ctrl+O)', 'Settings': 'การตั้งค่า', 'Views': 'มุมมอง', 'Panels': 'แผง',
    'Document': 'เอกสาร', 'Open PDFs': 'PDF ที่เปิดอยู่', 'My handwriting': 'ลายมือของฉัน', 'Drag to resize': 'ลากเพื่อปรับขนาด',
    'Chat (Ctrl+1)': 'แชท (Ctrl+1)', 'Lines (Ctrl+2)': 'บรรทัด (Ctrl+2)', 'Export the PDF with your handwriting (Ctrl+S)': 'ส่งออก PDF พร้อมลายมือของคุณ (Ctrl+S)',
    'Previous page': 'หน้าก่อน', 'Next page': 'หน้าถัดไป', 'Page number': 'เลขหน้า', 'Type a page and press Enter': 'พิมพ์เลขหน้าแล้วกด Enter',
    'Zoom in': 'ซูมเข้า', 'Zoom out': 'ซูมออก', 'Zoom in (Ctrl+scroll)': 'ซูมเข้า (Ctrl+เลื่อน)', 'Zoom out (Ctrl+scroll)': 'ซูมออก (Ctrl+เลื่อน)',
    'Zoom percent': 'เปอร์เซ็นต์ซูม', 'Type a zoom and press Enter': 'พิมพ์ค่าซูมแล้วกด Enter', 'Fit to width': 'พอดีความกว้าง',
    'No PDFs yet': 'ยังไม่มี PDF', 'Nothing open': 'ยังไม่ได้เปิดอะไร', 'Not found': 'ไม่พบไฟล์', 'Remove from Recent': 'เอาออกจากล่าสุด',
    'Open a PDF to start a chat.': 'เปิด PDF เพื่อเริ่มแชท', 'Open a PDF to see and edit its lines.': 'เปิด PDF เพื่อดูและแก้บรรทัด',
    'No handwriting yet: draw it first.': 'ยังไม่มีลายมือ: วาดก่อน', 'Go to Hand': 'ไปที่ลายมือ',
    'No handwriting yet': 'ยังไม่มีลายมือ', 'That file is not a handwriting export': 'ไฟล์นี้ไม่ใช่ไฟล์ลายมือที่ส่งออก',
    'That document is no longer open': 'เอกสารนั้นปิดไปแล้ว', 'Later': 'ภายหลัง', 'Restart': 'รีสตาร์ต',
    // calendar
    'Calendar': 'ปฏิทิน', 'Calendar: your plans and a countdown': 'ปฏิทิน: แผนของคุณและนับถอยหลัง', 'New plan': 'แผนใหม่', 'Goes in': 'อยู่ใน', 'A new module': 'วิชาใหม่', 'Set up your Brain first: open Brain in the sidebar.': 'ตั้งค่าสมองก่อน: เปิด สมอง ที่แถบด้านข้าง', 'Link something': 'ลิงก์สิ่งที่มีอยู่', 'Calendar plan': 'แผนในปฏิทิน', 'Brain topic': 'หัวข้อในสมอง', 'Exercise': 'แบบฝึกหัด', 'Past chat': 'แชทที่ผ่านมา', 'Nothing there yet': 'ยังไม่มีอะไรตรงนี้', 'Looked at your exercises': 'ดูแบบฝึกหัดของคุณ', 'Looked at your past chats': 'ดูแชทที่ผ่านมา', 'Edit plan': 'แก้ไขแผน', 'until': 'ก่อนถึง', 'Nothing planned yet': 'ยังไม่มีแผน', 'Click a day, or ask in the chat': 'คลิกวันที่ต้องการ หรือบอกในแชท',
    'Past': 'ผ่านไปแล้ว', 'Today': 'วันนี้', 'Tomorrow': 'พรุ่งนี้', 'Yesterday': 'เมื่อวาน', 'Every year': 'ทุกปี', 'What is it?': 'เรื่องอะไร', 'Title': 'ชื่อ', 'Date': 'วันที่', 'Time': 'เวลา', 'All day': 'ทั้งวัน', 'Hour': 'ชั่วโมง', 'Minute': 'นาที', 'Previous month': 'เดือนก่อน', 'Next month': 'เดือนถัดไป', 'Note': 'โน้ต', 'Add a note': 'เพิ่มโน้ต', 'Checklist': 'เช็กลิสต์', 'When': 'เมื่อไร', 'Type': 'ประเภท', 'Admission': 'เข้ามหาวิทยาลัย', 'Competition': 'การแข่งขัน', 'Schoolwork': 'เรื่องเรียน', 'Other': 'อื่นๆ', 'Task': 'งานย่อย', 'Add a task': 'เพิ่มงานย่อย', 'Remove task': 'ลบงานย่อย', 'Add a picture': 'เพิ่มรูป', 'Remove picture': 'เอารูปออก', 'That picture cannot be read': 'อ่านรูปนี้ไม่ได้',
    'Delete this plan': 'ลบแผนนี้', 'Delete plan': 'ลบแผน', "will be deleted. This can't be undone.": 'จะถูกลบ ย้อนกลับไม่ได้', 'Say what is coming, e.g. "Physics exam on 15 January at 9", or paste a picture of your timetable.': 'บอกว่ามีอะไรบ้าง เช่น "สอบฟิสิกส์ 15 มกราคม 9 โมง" หรือวางรูปตารางเรียน',
    // make
    'Yours': 'ของคุณ', 'Save': 'บันทึก', 'None yet': 'ยังไม่มี', 'Hex': 'รหัสสี', 'Click a circle to pick from colours, or type a hex': 'คลิกวงกลมเพื่อเลือกสี หรือพิมพ์รหัสสี',
    'The AI designs it from this, the look and the opening layout below.': 'AI จะออกแบบจากข้อความนี้ หน้าตา และเลย์เอาต์เริ่มต้นด้านล่าง',
    'Colours': 'สี', 'Dots': 'จุด', 'Sizes': 'ขนาด', 'Presets': 'ชุดที่ตั้งไว้', 'Add a colour': 'เพิ่มสี', 'Remove the last colour': 'ลบสีสุดท้าย',
    'Designs': 'งานออกแบบ', 'New design': 'งานใหม่',
    
    'Slides': 'สไลด์', 'Poster': 'โปสเตอร์', 'Post': 'โพสต์', 'Story': 'สตอรี่', 'Make it': 'สร้างเลย', 'or start empty': 'หรือเริ่มจากหน้าว่าง',
    'No pages yet': 'ยังไม่มีหน้า', 'Each page as a PNG image': 'แต่ละหน้าเป็นรูป PNG', 'Remove image': 'เอารูปออก', 'Drop an image': 'วางรูปที่นี่',
    'Delete this design': 'ลบงานนี้', 'Delete design': 'ลบงาน', 'Move up': 'เลื่อนขึ้น', 'Move down': 'เลื่อนลง',
    'Style': 'สไตล์', 'Colours and text size': 'สีและขนาดตัวอักษร', 'Background': 'พื้นหลัง', 'Text': 'ตัวอักษร', 'Accent': 'สีเน้น', 'Text size': 'ขนาดตัวอักษร',
    'Preset name': 'ชื่อชุดสี', 'Edit': 'แก้ไข', 'Reset': 'คืนค่าเดิม', 'Remove': 'ลบออก', 'Save': 'บันทึก', 'Name': 'ชื่อ', 'Add empty': 'เพิ่มหน้าเปล่า', 'PNG images': 'รูป PNG', 'Duplicate page': 'ทำสำเนาหน้า', 'Delete page': 'ลบหน้า', 'Move page up': 'เลื่อนหน้าขึ้น', 'Move page down': 'เลื่อนหน้าลง', 'One word': 'คำเดียว', 'Dark photo': 'รูปมืด', 'Text grid': 'ตารางข้อความ', 'Photo grid': 'ตารางรูป', 'Three lists': 'สามรายการ', 'Big number': 'ตัวเลขใหญ่', 'Icon and word': 'ไอคอนกับคำ', 'Ruled rows': 'แถวมีเส้นคั่น', 'Number card': 'การ์ดตัวเลข', 'Two halves': 'สองครึ่ง', 'Numbered list': 'รายการมีเลข', 'Label and columns': 'หัวข้อกับคอลัมน์', 'Circles by size': 'วงกลมตามขนาด', 'Two photos': 'สองรูป', 'Name this look': 'ตั้งชื่อลุคนี้', 'Save as preset': 'บันทึกเป็นชุดสี', 'Customise': 'ปรับเอง', 'Less': 'ย่อ', 'Export as PDF': 'ส่งออก PDF', 'Delete preset': 'ลบชุดสี', 'Add a dot colour': 'เพิ่มสีจุด', 'Remove the last dot colour': 'ลบสีจุดสุดท้าย',
    
    
    'Open folder': 'เปิดโฟลเดอร์', 'Change': 'เปลี่ยน', 'Open a work folder': 'เปิดโฟลเดอร์งาน', 
    'This folder is empty': 'โฟลเดอร์นี้ว่าง', 'Kept in Blackbird': 'เก็บใน Blackbird', 'Show in File Explorer': 'แสดงใน File Explorer', 'Close folder': 'ปิดโฟลเดอร์',
    'Design name': 'ชื่องานออกแบบ', 'Your rules': 'กฎของคุณ', 'Position': 'ตำแหน่ง', 'Line up or space out': 'จัดแนวหรือเว้นระยะ', 'Lock so it cannot move': 'ล็อกไม่ให้ขยับ', 'Unlock': 'ปลดล็อก', 'Line up with each other': 'จัดแนวกันเอง', 'Line up on the page': 'จัดแนวบนหน้า', 'Space out evenly': 'เว้นระยะเท่ากัน', 'Across': 'แนวนอน', 'Down': 'แนวตั้ง', 'Centre': 'กึ่งกลาง', 'Middle': 'กลาง', 'Top': 'บน', 'Bottom': 'ล่าง', 'Pick 3 or more': 'เลือก 3 ชิ้นขึ้นไป', 'Present': 'นำเสนอ', 'Present full screen (F5)': 'นำเสนอเต็มจอ (F5)', 'Back': 'ย้อนกลับ', 'Stop presenting': 'หยุดนำเสนอ', 'Stop presenting (Esc)': 'หยุดนำเสนอ (Esc)', 'Back (Left arrow)': 'ย้อนกลับ (ลูกศรซ้าย)', 'Next (Right arrow or Space)': 'ถัดไป (ลูกศรขวาหรือ Space)', 'File type': 'ชนิดไฟล์', 'Some pages': 'บางหน้า', 'Which pages': 'หน้าไหนบ้าง', 'Type': 'ชนิด', 'Pages': 'หน้า', 'Save to': 'บันทึกที่', 'Some': 'บางหน้า', 'Choose where': 'เลือกที่เก็บเอง', 'You pick the place next': 'เลือกที่เก็บในขั้นถัดไป', 'Folder': 'โฟลเดอร์', 'Mention in the chat': 'อ้างถึงในแชต', 'Open a folder, like in VS Code, to see its files here.': 'เปิดโฟลเดอร์ (แบบ VS Code) เพื่อดูไฟล์ในนั้นตรงนี้', 'Start from the suggested rules': 'เริ่มจากกฎที่แนะนำ', 'Design rules': 'กฎการออกแบบ', 'On this PC': 'ในเครื่องนี้', 'or a local one like Ollama': 'หรือในเครื่องอย่าง Ollama', 'sk-…, blank for Ollama': 'sk-… เว้นว่างถ้าใช้ Ollama', 'Claude Code and OpenCode use their own sign-in. Keys are encrypted on this PC and only ever sent to their API.': 'Claude Code และ OpenCode ใช้การลงชื่อเข้าใช้ของตัวเอง คีย์ถูกเข้ารหัสไว้ในเครื่องนี้ และส่งไปที่ API ของมันเท่านั้น', 'The AI keeps these in mind for every design in Make, before anything else.': 'AI จะยึดกฎเหล่านี้ก่อนอย่างอื่นในทุกงานของ Make', 'Saved': 'บันทึกแล้ว', 'e.g. Keep it plain. Titles under 8 words. Bold for titles only.': 'เช่น เรียบ ๆ หัวข้อไม่เกิน 8 คำ ตัวหนาเฉพาะหัวข้อ', 'Save rules': 'บันทึกกฎ', 'The AI reads these every time, before it designs.': 'AI อ่านกฎนี้ทุกครั้งก่อนออกแบบ', 'Cancel': 'ยกเลิก',
    'Back': 'กลับ', 'New slides': 'สไลด์ใหม่', 'New poster': 'โปสเตอร์ใหม่', 'New post': 'โพสต์ใหม่', 'New story': 'สตอรี่ใหม่', 'Look': 'หน้าตา', 'Opening layout': 'เลย์เอาต์เริ่มต้น', 'AI picks': 'ให้ AI เลือก',
    'Blank': 'หน้าว่าง', 'Three cards': 'การ์ดสามใบ', 'Cover': 'หน้าปก', 'Full photo': 'รูปเต็มหน้า', 'Photo and text': 'รูปกับข้อความ', 'Big statement': 'ประโยคเด่น', 'Three numbers': 'ตัวเลขสามตัว', 'Steps': 'ขั้นตอน', 'Gallery': 'แกลเลอรี', 'Compare': 'เปรียบเทียบ', 'Event': 'งานอีเวนต์', 'Ending': 'หน้าจบ',
    'Font': 'ฟอนต์', 'All text': 'ตัวอักษรทั้งหมด', 'Big': 'ใหญ่พิเศษ', 'Title': 'ชื่อเรื่อง', 'Heading': 'หัวข้อ', 'Sub': 'หัวข้อย่อย', 'Body': 'เนื้อหา', 'Caption': 'คำบรรยาย', 'Colours, font and text sizes': 'สี ฟอนต์ และขนาดตัวอักษร',
    'Add a page': 'เพิ่มหน้า', 'Add the first page': 'เพิ่มหน้าแรก', 'Add it empty': 'เพิ่มหน้าเปล่า', 'The AI is designing': 'AI กำลังออกแบบ', 'Pages show up here as it makes them.': 'หน้าจะขึ้นตรงนี้เมื่อ AI ทำเสร็จทีละหน้า',
    'Box': 'กล่อง', 'Circle': 'วงกลม', 'Line': 'เส้น', 'Arrow': 'ลูกศร', 'Image': 'รูป', 'Colour': 'สี', 'Fill': 'สีพื้น', 'Outline': 'เส้นขอบ', 'Corner': 'มุมโค้ง', 'Opacity': 'ความทึบ', 'Bold': 'ตัวหนา', 'Italic': 'ตัวเอียง', 'Group': 'จัดกลุ่ม', 'Ungroup': 'แยกกลุ่ม',
    'Bring to front': 'นำไปไว้หน้าสุด', 'Send to back': 'ส่งไปหลังสุด', 'Duplicate (Ctrl+D)': 'ทำซ้ำ (Ctrl+D)', 'Ask AI': 'ถาม AI', 'Ask the AI to change what is picked': 'ให้ AI แก้สิ่งที่เลือก', 'Choose image': 'เลือกรูป', 'Replace': 'เปลี่ยนรูป', 'Touch up': 'แต่งรูป',
    'Original': 'ต้นฉบับ', 'Vivid': 'สดใส', 'Warm': 'อุ่น', 'Soft': 'นุ่ม', 'Mono': 'ขาวดำ', 'Film': 'ฟิล์ม', 'Brightness': 'ความสว่าง', 'Contrast': 'คอนทราสต์', 'Warmth': 'ความอุ่น', 'Blur': 'เบลอ', 'Zoom': 'ซูม', 'Left and right': 'ซ้ายขวา', 'Up and down': 'บนล่าง', 'Show the whole image': 'แสดงทั้งรูป', 'Fill the box': 'เต็มกล่อง', 'Reset': 'คืนค่า', 'Any colour': 'สีอื่น', 'None': 'ไม่มี',
    'Looked at the design': 'ดูงานออกแบบ', 'Looked for images': 'หารูป', 'Looked at an image': 'ดูรูป', 'Looked for files': 'หาไฟล์', 'Read a file': 'อ่านไฟล์', 'Looked in a folder': 'ดูในโฟลเดอร์', 'Opened a web page': 'เปิดหน้าเว็บ',
    'Weak': 'จุดอ่อน', 'Weak: you missed questions here last time': 'จุดอ่อน: ครั้งก่อนตอบผิดในหัวข้อนี้', 'A weak topic is inside': 'มีหัวข้อที่เป็นจุดอ่อนอยู่ข้างใน',
    'Low': 'ต่ำ', 'Medium': 'กลาง', 'High': 'สูง', 'Permission': 'สิทธิ์', 'Auto': 'อัตโนมัติ', 'Remember': 'จำไว้', 'Ask': 'ถามก่อน', 'Opens websites by itself, asks for folders': 'เปิดเว็บได้เอง แต่ขอก่อนดูโฟลเดอร์', 'Asks once and keeps your answer': 'ถามครั้งเดียวแล้วจำคำตอบ', 'Asks again after a restart': 'เปิดแอปใหม่แล้วถามอีกครั้ง', 'Sites and folders you allowed': 'เว็บและโฟลเดอร์ที่คุณอนุญาต',
    'It can read pages on this site from now on. Settings, AI engines lists what you allowed.': 'AI อ่านหน้าในเว็บนี้ได้ตั้งแต่นี้ไป ดูสิ่งที่อนุญาตไว้ได้ใน ตั้งค่า เอนจิน AI', 'It sees the names in this folder from now on. Folders inside ask again.': 'AI เห็นชื่อไฟล์ในโฟลเดอร์นี้ตั้งแต่นี้ไป โฟลเดอร์ข้างในต้องขออีกครั้ง', 'It can read everything in this folder from now on. Settings, AI engines lists what you allowed.': 'AI อ่านทุกอย่างในโฟลเดอร์นี้ได้ตั้งแต่นี้ไป ดูสิ่งที่อนุญาตไว้ได้ใน ตั้งค่า เอนจิน AI',
    'The AI wants to open a website': 'AI ขอเปิดเว็บไซต์', 'The AI wants to look in a folder': 'AI ขอดูในโฟลเดอร์', 'Allow': 'อนุญาต', 'It can read pages on this site until you close Blackbird.': 'AI อ่านหน้าในเว็บนี้ได้จนกว่าคุณจะปิด Blackbird', 'It sees the names in this folder until you close Blackbird. Folders inside ask again.': 'AI เห็นชื่อไฟล์ในโฟลเดอร์นี้จนกว่าคุณจะปิด Blackbird โฟลเดอร์ข้างในต้องขออีกครั้ง', 'It can read everything in this folder until you close Blackbird. It changes nothing.': 'AI อ่านทุกอย่างในโฟลเดอร์นี้ได้จนกว่าคุณจะปิด Blackbird แต่ไม่แก้ไขอะไร', 'Saved the files': 'บันทึกไฟล์แล้ว',
    'Align': 'จัดแนว', 'Center': 'กลาง', 'Left': 'ซ้าย', 'Place': 'ตำแหน่ง', 'Top': 'บน', 'Middle': 'กลาง', 'Bottom': 'ล่าง', 'Flip': 'สลับข้าง',
    'Image on the other side': 'ย้ายรูปไปอีกข้าง', 'Smaller text': 'ตัวเล็กลง', 'Bigger text': 'ตัวใหญ่ขึ้น',
    'Start a design or open one on the left, then ask for changes here.': 'เริ่มงานใหม่หรือเปิดงานทางซ้าย แล้วสั่งแก้ที่นี่',
    // lines
    'Search lines': 'ค้นหาบรรทัด', 'Page': 'หน้า', 'all': 'ทั้งหมด', 'Show page (empty = all)': 'แสดงหน้า (ว่าง = ทั้งหมด)',
    'Type a page to show only its lines; empty shows all': 'พิมพ์เลขหน้าเพื่อแสดงเฉพาะบรรทัดของหน้านั้น ว่างไว้แสดงทั้งหมด',
    'Add a line by hand': 'เพิ่มบรรทัดเอง', 'Change colours and text': 'เปลี่ยนสีและข้อความ', 'No folder': 'ไม่มีโฟลเดอร์', 'Open another folder': 'เปิดโฟลเดอร์อื่น', 
    'New line': 'บรรทัดใหม่', 'Adds it to the page in view; drag it to any page': 'เพิ่มลงหน้าที่เห็นอยู่ ลากไปหน้าไหนก็ได้',
    'Ink': 'หมึก', 'Size': 'ขนาด', 'Spacing': 'ระยะห่าง', 'Delete': 'ลบ', 'Duplicate': 'ทำซ้ำ', 'Edit line': 'แก้บรรทัด', 'Line text': 'ข้อความบรรทัด',
    'Type a page to move this line there': 'พิมพ์เลขหน้าเพื่อย้ายบรรทัดนี้ไป', 'Delete selected lines': 'ลบบรรทัดที่เลือก',
    // chat
    'New chat': 'แชทใหม่', 'Chat history': 'ประวัติแชท', 'Earlier chat': 'แชทก่อนหน้า', 'Search chats…': 'ค้นหาแชท…',
    'No chats yet': 'ยังไม่มีแชท', 'No chat matches': 'ไม่พบแชท', 'Message Claude…': 'พิมพ์ถึง Claude…', 'Send': 'ส่ง', 'Send (Enter)': 'ส่ง (Enter)',
    'Stop': 'หยุด', 'Stop Claude': 'หยุด Claude', 'Working…': 'กำลังทำงาน…', 'Effort': 'ความพยายาม', 'low': 'ต่ำ', 'medium': 'กลาง', 'high': 'สูง',
    'Something went wrong.': 'มีบางอย่างผิดพลาด', 'Looked at the document': 'ดูเอกสาร', 'Read page': 'อ่านหน้า', 'Looked at page': 'ดูหน้า',
    'Wrote on page': 'เขียนในหน้า', 'Changed a line': 'แก้บรรทัด', 'Removed a line': 'ลบบรรทัด',
    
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
    'Available': 'ใช้ได้', 'Key saved': 'บันทึกคีย์แล้ว', 'No key yet': 'ยังไม่มีคีย์', 'Your own': 'ของคุณเอง', 'No models yet': 'ยังไม่มีโมเดล',
    'Your data': 'ข้อมูลของคุณ', 'Moving to another PC: export here, import there. Your API keys, PDFs and work folder (with your Brain modules) are not in the file, so bring those yourself.': 'ย้ายเครื่อง: ส่งออกที่นี่ แล้วนำเข้าที่เครื่องใหม่ ไฟล์นี้ไม่มีคีย์ API, PDF และโฟลเดอร์งาน (รวมโมดูลในสมอง) ต้องย้ายเอง',
    'Export everything': 'ส่งออกทั้งหมด', 'Lines, chats, handwriting, calendar, designs, rules and settings in one file.': 'บรรทัด แชท ลายมือ ปฏิทิน งานออกแบบ กฎ และการตั้งค่า ในไฟล์เดียว', 'Import a backup': 'นำเข้าข้อมูลสำรอง', 'Replaces what is here, except your chats. A copy is kept first.': 'แทนที่ข้อมูลในเครื่องนี้ ยกเว้นแชท โดยเก็บสำเนาไว้ก่อน', 'Import': 'นำเข้า', 'Import this backup': 'นำเข้าข้อมูลสำรองนี้',
    'Claude Code (MCP)': 'Claude Code (MCP)', 'Open a PDF first': 'เปิด PDF ก่อน', 'Update Info': 'อัปเดตข้อมูล',
    'Undo (Ctrl+Z)': 'เลิกทำ (Ctrl+Z)', 'Redo (Ctrl+Y)': 'ทำซ้ำ (Ctrl+Y)', 'Undo': 'เลิกทำ', 'Redo': 'ทำซ้ำ',
    'Open AI settings': 'เปิดการตั้งค่า AI', 'Try again': 'ลองอีกครั้ง', 'Stopped.': 'หยุดแล้ว', 'No AI is set up yet.': 'ยังไม่ได้ตั้งค่า AI',
    'Blackbird cannot reach your AI server. Check that it is running and that the address in AI settings is right.': 'Blackbird ติดต่อเซิร์ฟเวอร์ AI ไม่ได้ ตรวจว่าเซิร์ฟเวอร์ทำงานอยู่ และที่อยู่ในการตั้งค่า AI ถูกต้อง',
    'Your API key was refused. Check it in AI settings.': 'คีย์ API ถูกปฏิเสธ ตรวจคีย์ในการตั้งค่า AI',
    'Too many requests, or the account is out of credit. Wait a minute and try again.': 'ส่งคำขอมากเกินไป หรือเครดิตหมด รอสักครู่แล้วลองใหม่',
    'The AI service is busy right now. Try again in a moment.': 'บริการ AI ไม่ว่างตอนนี้ ลองใหม่อีกสักครู่',
    'That model was not found. Pick another one, or check the model names in AI settings.': 'ไม่พบโมเดลนี้ เลือกโมเดลอื่น หรือตรวจชื่อโมเดลในการตั้งค่า AI',
    'Uses its own sign-in.': 'ใช้การลงชื่อเข้าใช้ของตัวเอง',
    'Encrypted on this PC, only ever sent to that API.': 'เข้ารหัสไว้บนเครื่องนี้ ส่งไปที่ API นั้นเท่านั้น', 'OpenAI, or a local server such as Ollama.': 'OpenAI หรือเซิร์ฟเวอร์ในเครื่อง เช่น Ollama',
    'Encrypted on this PC. Leave blank for a local server.': 'เข้ารหัสไว้บนเครื่องนี้ ว่างไว้สำหรับเซิร์ฟเวอร์ในเครื่อง', 'Names, separated by commas.': 'ชื่อโมเดล คั่นด้วยจุลภาค',
    'Remove the saved key': 'ลบคีย์ที่บันทึกไว้',
    'Menus, buttons and tips. Your chats, lines and PDFs stay as they are.': 'เมนู ปุ่ม และคำแนะนำ ส่วนแชท บรรทัด และ PDF ของคุณไม่เปลี่ยน',
    'Look': 'รูปลักษณ์', 'Interface language': 'ภาษาของแอป', 'Language': 'ภาษา', 'Menus and buttons': 'เมนูและปุ่ม', 'Your chats and PDFs stay as they are.': 'แชทและ PDF ของคุณไม่เปลี่ยน',
    'Claude Code and OpenCode use their own sign-in. API keys are encrypted on this PC and only ever sent to that API.': 'Claude Code และ OpenCode ใช้การลงชื่อเข้าใช้ของตัวเอง คีย์ API ถูกเข้ารหัสไว้บนเครื่องนี้และส่งไปที่ API นั้นเท่านั้น',
    'Found on this PC': 'พบในเครื่องนี้', 'Not installed': 'ยังไม่ได้ติดตั้ง', 'Claude API': 'Claude API', 'OpenAI-style API': 'API แบบ OpenAI',
    'Key': 'คีย์', 'Address': 'ที่อยู่', 'Models': 'โมเดล', 'Remove': 'เอาออก', 'Save': 'บันทึก', 'Cancel': 'ยกเลิก', 'Copy': 'คัดลอก', 'Copied': 'คัดลอกแล้ว',
    'Gemini API': 'Gemini API', 'Gemini API key': 'คีย์ Gemini API', 'Get a free key': 'รับคีย์ฟรี', 'Opens Google AI Studio in your browser': 'เปิด Google AI Studio ในเบราว์เซอร์',
    'On a free key, Google may use what you send to improve its products.': 'ถ้าใช้คีย์ฟรี Google อาจนำสิ่งที่คุณส่งไปใช้ปรับปรุงผลิตภัณฑ์',
    'This model\'s limit for today is used up. Pick another model, or try again tomorrow.': 'โควตาวันนี้ของโมเดลนี้หมดแล้ว เลือกโมเดลอื่น หรือลองใหม่พรุ่งนี้',
    'Claude API key': 'คีย์ Claude API', 'OpenAI-style API key': 'คีย์ API แบบ OpenAI', 'API address': 'ที่อยู่ API', 'Model names, comma separated': 'ชื่อโมเดล คั่นด้วยจุลภาค',
    'Saved: type a new key to replace it': 'บันทึกแล้ว: พิมพ์คีย์ใหม่เพื่อแทนที่', 'Will be removed when you save': 'จะถูกเอาออกเมื่อบันทึก',
    'sk-… (blank for a local server)': 'sk-… (ว่างไว้สำหรับเซิร์ฟเวอร์ในเครื่อง)', 'Use from Claude Code': 'ใช้จาก Claude Code', 'Command': 'คำสั่ง',
    'Run this once in a terminal. Then Claude Code can write PDFs in your handwriting, also from your phone with claude --remote-control.': 'รันคำสั่งนี้ครั้งเดียวในเทอร์มินัล จากนั้น Claude Code จะเขียน PDF ด้วยลายมือของคุณได้ รวมถึงจากมือถือด้วย claude --remote-control',
    'Command that adds Blackbird to Claude Code': 'คำสั่งที่เพิ่ม Blackbird เข้า Claude Code',
  };
  // strings with a number or name inside
  const RX = [
    [/^last quiz "(.+)", (\d+) of (\d+) right$/, (t, a, b) => `ควิซล่าสุด "${t}" ถูก ${a} จาก ${b}`], [/^exploring (.+)$/, t => `กำลังสำรวจ ${t}`], [/^to review (.+)$/, t => `ต้องทบทวน ${t}`],
    [/^(\d+) of (\d+) topics known$/, (a, b) => `รู้แล้ว ${a} จาก ${b} หัวข้อ`],
    [/^(.+) is not in (.+): move it there first$/, (f, w) => `${f} ไม่ได้อยู่ใน ${w} ย้ายไปไว้ที่นั่นก่อน`],
    [/^(\d+) of (\d+) known$/, (a, b) => `รู้แล้ว ${a} จาก ${b}`], [/^Last quiz (\d+) of (\d+)$/, (a, b) => `ควิซล่าสุด ${a} จาก ${b}`], [/^Review on (.+)$/, d => `ทบทวน ${d}`],  
    [/^(\d+) questions?$/, n => `${n} ข้อ`], [/^(\d+) cards?$/, n => `${n} ใบ`], [/^(\d+) to review$/, n => `ต้องทบทวน ${n}`], [/^(\d+) cards? to review$/, n => `มี ${n} ใบให้ทบทวน`], [/^last (\d+) of (\d+)$/, (a, b) => `ล่าสุด ${a} จาก ${b}`], [/^best (\d+)(?: of (\d+))?$/, (a, b) => `ดีที่สุด ${a}${b ? ` จาก ${b}` : ''}`], [/^(\d+) of (\d+) right$/, (a, b) => `ถูก ${a} จาก ${b}`],
    [/^Question (\d+) of (\d+)$/, (a, b) => `ข้อ ${a} จาก ${b}`], [/^Question (\d+), (answered|blank)$/, (n, s) => `ข้อ ${n} ${s === 'blank' ? 'ยังว่าง' : 'ตอบแล้ว'}`], [/^(\d+) skipped, still to review\.$/, n => `ข้าม ${n} ใบ ยังต้องทบทวน`],
    [/^(\d+) of (\d+) answered$/, (a, b) => `ตอบแล้ว ${a} จาก ${b}`],
    [/^(\d+) forgotten, they come back sooner\.$/, n => `ลืม ${n} ใบ จะกลับมาเร็วขึ้น`], [/^Round (\d+) of (\d+)$/, (a, b) => `รอบ ${a} จาก ${b}`], [/^Round (\d+) starts now\.$/, n => `เริ่มรอบ ${n} แล้ว`], [/^Rest for (\d+) minutes\.$/, n => `พัก ${n} นาที`], [/^(\d+) done today$/, n => `วันนี้เสร็จ ${n} รอบ`], [/^(Made a quiz|Made flashcards): (.+)$/, (a, s) => `${TH[a]}: ${s}`],
    [/^in (\d+) days$/, n => `อีก ${n} วัน`], [/^(\d+) days ago$/, n => `${n} วันก่อน`], [/^(\d+) of (\d+) done$/, (a, b) => `เสร็จ ${a} จาก ${b}`], [/^(\d+) days? (\d\d:\d\d:\d\d)$/, (n, t) => `${n} วัน ${t}`],
    [/^(.+ · )?(\d+) lines? · (.+)$/, (p = '', n, t) => `${p}${n} บรรทัด · ${t}`],
    [/^(\d+) steps?$/, n => `${n} ขั้นตอน`],
    [/^(.+) · double-click to rename$/, n => `${n} · ดับเบิลคลิกเพื่อเปลี่ยนชื่อ`],
    [/^Drawing: (.+)$/, s => `ภาพวาด: ${s}`],
    [/^Background (\d)$/, n => `พื้นหลัง ${n}`], [/^Text (\d)$/, n => `ตัวอักษร ${n}`], [/^Accent (\d)$/, n => `สีเน้น ${n}`], [/^Dot (\d)$/, n => `จุด ${n}`],
    [/^Page (\d+)$/, n => `หน้า ${n}`], [/^Page (\d+) of (\d+)$/, (a, b) => `หน้า ${a} จาก ${b}`],
    [/^Waiting (\d+) s for the API's limit…$/, n => `รอ ${n} วินาทีตามขีดจำกัดของ API…`],
    [/^(\d+) models?$/, n => `${n} โมเดล`],
    [/^Found on this PC · (\d+) models$/, n => `พบในเครื่องนี้ · ${n} โมเดล`],
    [/^Blackbird (.+) is ready$/, v => `Blackbird ${v} พร้อมแล้ว`],
    [/^Delete these (\d+) lines \(Del\)$/, n => `ลบ ${n} บรรทัดนี้ (Del)`],
    [/^Not drawn yet: (.+)$/, s => `ยังไม่ได้วาด: ${s}`],
    [/^Take (.+) out of this chat$/, s => `เอา ${s} ออกจากแชทนี้`], [/^(.+) was moved, changed or deleted\.$/, s => `${s} ถูกย้าย แก้ไข หรือลบแล้ว`], [/^(.+) is not here: open its folder, or it was deleted\.$/, s => `ไม่พบ ${s}: เปิดโฟลเดอร์ของมัน หรือมันถูกลบไปแล้ว`],
    [/^Remove (.+) from the list$/, s => `เอา ${s} ออกจากรายการ`], [/^Moved (\d+) files to (.+)\.$/, (n, w) => `ย้าย ${n} ไฟล์ไปที่ ${w} แล้ว`], [/^Moved (.+) to (.+)\.$/, (f, w) => `ย้าย ${f} ไปที่ ${w} แล้ว`], [/^Show all (\d+)$/, n => `แสดงทั้งหมด ${n}`],
    [/^Draw (.+)$/, s => `วาด ${s}`],
    [/^All (\d+)$/, n => `ทั้งหมด ${n}`], [/^(\d+) pages?$/, n => `${n} หน้า`], [/^This page \((\d+)\)$/, n => `หน้านี้ (${n})`], [/^output in (.+)$/, s => `output ใน ${s}`], [/^Export (.+)$/, s => `ส่งออก ${s}`],
    [/^Type pages between 1 and (\d+), like 1-3, 5$/, n => `พิมพ์หน้าระหว่าง 1 ถึง ${n} เช่น 1-3, 5`],
    [/^Could not reopen (.+): moved or deleted\.$/, s => `เปิด ${s} อีกครั้งไม่ได้: ถูกย้ายหรือลบแล้ว`],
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
  const SKIP = '#vc,.pt,.pd,.year,.mk,.csel,.wh span,.you,.ai,.hlist span,.rname,.tab span,script,style,title';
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

  window.bbPrefs = { lang, get now() { return { lang: root.lang }; }, tr };
})();
