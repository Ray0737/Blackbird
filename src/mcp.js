// The document tools the AI gets, served as MCP (JSON-RPC 2.0). Transport-free: main.js feeds it HTTP bodies.
// call(name, args) runs a tool against the open document; a result of { image } is sent as a PNG, anything else as JSON text.
import { STARTS } from '../renderer/make-free.js';

const pos = 'PDF points from the top-left corner of the page as shown';
const num = description => ({ type: 'number', description });
const page = { type: 'integer', minimum: 1, description: 'Page number, from 1' };
const style = {
  size: num('Handwriting size in points, 4 to 200. Default 16, about a normal pen'),
  width: num('Box width in points, 10 to 5000. Text wraps inside it. Default 240'),
  spacing: num('Extra gap between letters in font sizes, -0.5 to 2. Default 0'),
  color: { type: 'string', description: 'Ink colour as #rrggbb. Default #111111' },
};
// the draw tool's description, shared with the CLI's pdf_write notes
export const DRAW = `Draw by hand in a box on the page (x, y = its top-left, w, h = its size, in ${pos}). shapes is a list; every coordinate is a share of the box, 0 to 1 from its top-left, y down (-0.5 to 1.5 allowed for a label just outside):
{ mark: 'circle' | 'tick' | 'cross' | 'underline' } fills the whole box: to circle a multiple-choice answer, make the box the letter or choice with a few points spare around it;
{ line: [x1, y1, x2, y2], arrow?: true } (arrow head at the second end); { poly: [x, y, x, y, ...] } a joined line through the points, for a graph curve;
{ oval: [cx, cy, rx, ry] }; { dot: [x, y] } a plotted point; { text: 'v (m/s)', x, y, size? } a label in the user's handwriting, x, y = its top-left.
For a graph: two lines with arrows as axes, a text label with the unit at the end of each, dots for points, a poly for the curve. Returns the id; delete_line removes it.`;
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

// files and web pages, in every chat. Outside the work folder the user is asked first, once for each folder and each site (src/reach.js)
const FILE_TOOLS = [
  { name: 'find_files', description: 'Find files by part of their name (case ignored): in the work folder, or anywhere under folder when you give one.', inputSchema: obj({ match: { type: 'string' }, folder: { type: 'string', description: 'The full path of a folder on this PC, for a search outside the work folder' } }, ['match']) },
  { name: 'read_file', description: 'Read a file as reference: text (notes, markdown, code, CSV, JSON), the words of a PDF, or a picture. path as the user pasted it: relative to the work folder, or the full path of any file on this PC.', inputSchema: obj({ path: { type: 'string' } }, ['path']) },
  { name: 'list_folder', description: 'Look around the files on this PC: the folders and files in one folder. With no path: where to start (Desktop, Documents, Downloads...).', inputSchema: obj({ path: { type: 'string', description: 'The full path of a folder' } }) },
  { name: 'open_page', description: 'Open a web page and read it as text with its links: an article, a GitHub repository or file, a PDF or a picture on the web. It reads only: no signing in, no forms.', inputSchema: obj({ url: { type: 'string' } }, ['url']) },
];
// every chat: what the models tell each other. main.js puts the handoff and the context of this file in the prompt; read_context is for any other file
const NOTE_TOOL = { name: 'save_notes', description: 'Update the notes that every AI model of this user reads. Send only what changes, each one whole: keep what is still true and drop what is not. Short plain lines, at most 4000 characters each.',
  inputSchema: obj({ about: { type: 'string', description: 'For every chat: how the user likes things, what they corrected, what they are studying. Keep the "## Weak topics" part as it is' }, here: { type: 'string', description: 'The context of the file you are working on (or of chats with no file), for a model that has never seen it: what it is, what is in it, what is done, what was decided, what is next' },
    topics: { type: 'array', items: { type: 'string' }, description: 'The topics on the Brain map that this file is about, as brain_info names them: "Module > Topic"' }, file: { type: 'string', description: 'Only when here and topics are about another file in the work folder: its path' }, handoff: { type: 'object', description: 'HANDOFF.md, for everything at once. Send only the parts that change', properties: { working: { type: 'string', description: 'What the user is working on, and for when' }, decided: { type: 'string', description: 'What is decided and should not be asked again' }, next: { type: 'string', description: 'What comes next, the first thing first' } } } }) };
const CONTEXT_TOOL = { name: 'read_context', description: 'The context that was written for another file, module or chat, by its name.', inputSchema: obj({ name: { type: 'string' } }, ['name']) };
// the chats in Notebook: a quiz or cards to study from. Blackbird shows them in the chat, keeps them in Exercises and marks the answers
const STUDY_TOOLS = [
  { name: 'make_quiz', description: 'Give the user a quiz they answer in Blackbird. Mix multiple choice (choices, with answer word for word one of them) and short answers (no choices; accept lists other right ways to write it). why = one line on why it is right, shown after a wrong answer. page = the PDF page it comes from.',
    inputSchema: obj({ title: { type: 'string', description: 'The topic, in a few words' }, questions: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, choices: { type: 'array', items: { type: 'string' } }, answer: { type: 'string' }, accept: { type: 'array', items: { type: 'string' } }, why: { type: 'string' }, page }, required: ['q', 'answer'] } } }, ['title', 'questions']) },
  { name: 'make_cards', description: 'Give the user flashcards to study in Blackbird: front = a question or a word, back = a short answer. One fact a card. page = the PDF page it comes from.',
    inputSchema: obj({ title: { type: 'string', description: 'The topic, in a few words' }, cards: { type: 'array', items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' }, page }, required: ['front', 'back'] } } }, ['title', 'cards']) },
];
export const TOOLS = [
  { name: 'doc_info', description: 'Pages of the open PDF (size in points) and the handwritten lines already on them.', inputSchema: obj({}) },
  { name: 'page_text', description: `The printed text on a page, each piece with x, y, w, h in ${pos}. Empty for a scanned page: use page_image then.`, inputSchema: obj({ page }, ['page']) },
  { name: 'page_image', description: 'A picture of the page (PNG). Use it to see a scanned page or check how your lines look.', inputSchema: obj({ page }, ['page']) },
  { name: 'write_line', description: `Write text on a page in the user's handwriting. x, y = top-left of the text box, in ${pos}. Returns the line id, any characters the user has not drawn yet, and w/h: the size the handwriting actually fills, in points.`,
    inputSchema: obj({ page, x: num('Left edge, points'), y: num('Top edge, points'), text: { type: 'string', description: 'What to write. \\n starts a new line' }, ...style }, ['page', 'x', 'y', 'text']) },
  { name: 'edit_line', description: 'Change a line you or the user wrote: its text, place, size, width or colour.',
    inputSchema: obj({ id: { type: 'string' }, page, x: num('Left edge, points'), y: num('Top edge, points'), text: { type: 'string' }, ...style }, ['id']) },
  { name: 'delete_line', description: 'Remove a handwritten line or drawing.', inputSchema: obj({ id: { type: 'string' } }, ['id']) },
  { name: 'draw', description: DRAW, inputSchema: obj({ page, x: num('Left edge of the box, points'), y: num('Top edge of the box, points'), w: num('Box width, points'), h: num('Box height, points'),
    shapes: { type: 'array', items: { type: 'object' }, description: 'The shapes, in shares of the box (see the tool description)' }, size: num('Pen size like a writing size, 4 to 200. Default 16; labels are written at it'), color: style.color }, ['page', 'x', 'y', 'w', 'h', 'shapes']) },
  ...FILE_TOOLS, ...STUDY_TOOLS, NOTE_TOOL, CONTEXT_TOOL,
];
// a chat in Notebook can hold several PDFs and designs, and start a design of its own
const CHAT_TOOLS = [
  { name: 'new_design', description: 'Start a new, empty design in this chat: slides, a poster, a post or a story. Only when the user asks for one and it is not a change to a design already here. The design tools then work on it. Answers with how to go on.',
    inputSchema: obj({ name: { type: 'string', description: 'A short name' }, format: { type: 'string', enum: ['slides', 'poster', 'post', 'story'], description: 'slides 16:9, poster A4, post square, story tall' } }, ['name', 'format']) },
  { name: 'use_file', description: 'When this chat has more than one PDF, or more than one design: pick the one the PDF tools or the design tools work on, by its name.', inputSchema: obj({ name: { type: 'string' } }, ['name']) },
];
// the Brain (renderer/brain.js): its tutor reads and writes the lessons; the user picks the topics
const BRAIN_INFO = { name: 'brain_info', description: 'The modules in the user\'s Brain: every topic and how well they know it (Unexplored, Exploring, Review, Known), their last quiz and what they missed. In the Brain tab: the module on screen.', inputSchema: obj({}) };
const TO_BRAIN = { name: 'add_to_brain', description: 'Put topics on the user\'s Brain map, in a module brain_info names or a new one. Only when the user asks for it.', inputSchema: obj({ module: { type: 'string', description: 'The module, as brain_info names it; another name starts a new module' }, topics: { type: 'array', items: { type: 'object', properties: { title: { type: 'string', description: 'A few words' } }, required: ['title'] } }, under: { type: 'string', description: 'A topic of that module to put them under, as brain_info names it. Leave out for the top' } }, ['module', 'topics']) };
const EDIT_BRAIN = { name: 'edit_brain', description: 'Change a module on the user\'s Brain map: rename it, rename its topics, move them, or remove them. Only what you send changes; lessons and notes stay with their topic. The user is asked before anything is removed. Only when the user asks for it.', inputSchema: obj({ module: { type: 'string', description: 'The module, as brain_info names it' }, rename: { type: 'string', description: 'A new name for the module' }, remove: { type: 'boolean', description: 'true removes the whole module' },
  topics: { type: 'array', items: { type: 'object', properties: { topic: { type: 'string', description: 'The topic, as brain_info names it' }, rename: { type: 'string', description: 'Its new title' }, under: { type: 'string', description: 'The topic it goes under; empty = the top of the module' }, part: { type: 'string', description: 'The group it belongs to, only at the top of the module' }, remove: { type: 'boolean', description: 'true removes it, with every topic under it' } }, required: ['topic'] } } }, ['module']) };
export const BRAIN_TOOLS = (pdf, design) => [
  BRAIN_INFO, EDIT_BRAIN,
  { name: 'add_topics', description: 'Put new topics on the map: under the topic this chat is about, or straight in the module when it is about the module. They show at once. Topics that are on the map already are left out.', inputSchema: obj({ topics: { type: 'array', items: { type: 'object', properties: { title: { type: 'string', description: 'A few words, in the language of the module' }, part: { type: 'string', description: 'Only for a whole module: the group it belongs to' } }, required: ['title'] } } }, ['topics']) },
  { name: 'suggest_links', description: 'Suggest topics from OTHER subjects that go with a topic of this module. Each shows as a faded branch on the map that the user can explore or wave away. Nothing is added until they do.', inputSchema: obj({ links: { type: 'array', items: { type: 'object', properties: { topic: { type: 'string', description: 'The topic of this module it goes with, as brain_info names it. Leave out for the topic on screen' }, subject: { type: 'string', description: 'The other subject, such as Math' }, title: { type: 'string', description: 'The topic in it, a few words, such as Trigonometry' }, why: { type: 'string', description: 'How it helps, in under 10 words' } }, required: ['subject', 'title', 'why'] } } }, ['links']) },
  { name: 'read_topic', description: 'A topic\'s lesson, the user\'s own notes on it, and what they missed in its last quiz. The topic on screen when no title is given.', inputSchema: obj({ title: { type: 'string', description: 'A topic of this module, as brain_info names it' } }) },
  { name: 'write_lesson', description: 'Write the whole lesson of the topic on screen, as Markdown. It replaces the lesson that is there; the user\'s own notes are kept apart and stay.', inputSchema: obj({ summary: { type: 'string', description: 'One sentence that goes under the title' }, text: { type: 'string', description: 'The lesson, from the first box to the recap, without the title' } }, ['summary', 'text']) },
  ...(pdf ? TOOLS.filter(t => ['doc_info', 'page_text', 'page_image'].includes(t.name)) : []), ...(design ? DESIGN_TOOLS.filter(t => ['design_info', 'see_page'].includes(t.name)) : []), ...FILE_TOOLS, ...STUDY_TOOLS, ...PLANS, NOTE_TOOL, CONTEXT_TOOL,
];
// a design: the AI lays out free pages from elements (renderer/make-free.js checks every value)
const FIELDS = { type: 'object', description: 'Fixed-layout pages only: the layout\'s fields (design_info: layouts); items is a list for layouts that take one.' };
const LOOK = { type: 'object', description: 'Fixed-layout pages only: align center|left, place middle|top|bottom, bg paper|back1 to back5|ink|accent, flip true, size 0.7 to 1.5.',
  properties: { align: { type: 'string', enum: ['center', 'left'] }, place: { type: 'string', enum: ['middle', 'top', 'bottom'] }, bg: { type: 'string', enum: ['paper', 'back1', 'back2', 'back3', 'back4', 'back5', 'ink', 'accent'] }, flip: { type: 'boolean' }, size: { type: 'number' } } };
const px = description => ({ type: 'number', description });
const EL = { type: 'object', properties: {
  id: { type: 'string', description: 'A short name such as title or card1-text. Needed in change; made up for you in add if left out' }, t: { type: 'string', enum: ['text', 'rect', 'oval', 'line', 'image', 'draw'] },
  x: px('Left, px'), y: px('Top, px'), w: px('Width, px'), h: px('Height, px. Not for text: its height follows the words'), rot: px('Turn in degrees'), opacity: px('0 to 1'), g: { type: 'string', description: 'Group name: elements with the same g move together' },
  text: { type: 'string', description: 'Words; \\n starts a new line, *word* takes the accent colour' }, style: { type: 'string', enum: ['big', 'title', 'heading', 'sub', 'body', 'caption'] }, size: px('Text size in px, only when no style fits'), bold: { type: 'boolean' }, italic: { type: 'boolean' }, align: { type: 'string', enum: ['left', 'center', 'right'] }, color: { type: 'string', description: 'Text colour: a theme name or hex' }, lh: px('Line height, 0.8 to 3'), font: { type: 'string', enum: ['seed', 'sans', 'serif', 'mono'] },
  fill: { type: 'string', description: 'rect, oval: a theme name, hex or none' }, stroke: { type: 'string', description: 'Outline or line colour' }, sw: px('Outline or line width, px'), r: px('Corner radius, px (rect, image)'), up: { type: 'boolean', description: 'line: rises from bottom left to top right' }, arrow: { type: 'boolean' },
  src: { type: 'string', description: 'image: a name from list_images, or slot' }, fit: { type: 'string', enum: ['cover', 'contain'] }, zoom: px('image: 1 to 5'), px: px('image: which part shows, 0 left to 100 right'), py: px('image: 0 top to 100 bottom'), adj: { type: 'object', description: 'image touch-up: bright, contrast, sat (100 = unchanged), warm, blur (0 = none); design_info: photoLooks has ready sets' },
  shapes: { type: 'array', description: 'draw: SVG paths in a 100 by 100 box, back to front. Keep w and h equal, or the drawing stretches', items: { type: 'object', properties: { d: { type: 'string' }, fill: { type: 'string' }, stroke: { type: 'string' }, sw: { type: 'number' } }, required: ['d'] } } } };
const list = (items, description) => ({ type: 'array', items, description }), ids = d => list({ type: 'string' }, d);
const OPS = { bg: { type: 'string', description: 'Page background: a theme colour name or hex' }, add: list(EL, 'New elements, drawn on top in this order; each needs t'), change: list(EL, 'Changes to elements by id: only the values that change; null clears one'), remove: ids('Element ids to take away'), front: ids('Element ids to bring to the front'), back: ids('Element ids to send to the back') };
export const DESIGN_TOOLS = [
  { name: 'design_info', description: 'The user\'s rules and the open design: page size, colours, text sizes, opening layouts with the ids to fill, what each element takes, and every page with its elements. Call it first.', inputSchema: obj({}) },
  { name: 'add_page', description: 'Add a page from an opening layout (start; blank by default) and fill it in the same call with change, add and remove. at = the page number it gets (default: last). Answers with every element\'s place and real height, and any problems to fix.',
    inputSchema: obj({ start: { type: 'string', enum: Object.keys(STARTS) }, ...OPS, at: { type: 'integer', minimum: 1 }, layout: { type: 'string', description: 'Only to match an older design: a fixed layout instead of start' }, fields: FIELDS, look: LOOK }) },
  { name: 'edit_page', description: 'Change one page in one undoable step: add, change, remove, front, back and bg. Send only what changes. An older fixed-layout page takes layout, fields and look instead.', inputSchema: obj({ page, ...OPS, layout: { type: 'string' }, fields: FIELDS, look: LOOK }, ['page']) },
  { name: 'delete_page', description: 'Remove a page of the design.', inputSchema: obj({ page }, ['page']) },
  { name: 'move_page', description: 'Move a page so it becomes page number to.', inputSchema: obj({ page, to: { type: 'integer', minimum: 1 } }, ['page', 'to']) },
  { name: 'set_design', description: 'Name the design and set its size and look. Call it first on a design with no pages: format (the size cannot change once there are pages), then preset (one of the user\'s own, from design_info) or your own theme. On a design that has pages, change colours only when the user asks.',
    inputSchema: obj({ name: { type: 'string' }, format: { type: 'string', enum: ['slides', 'poster', 'post', 'story'], description: 'slides 16:9, poster A4, post square, story tall. Only while there are no pages' }, preset: { type: 'string', description: 'The name of one of the user\'s presets; theme then changes it' }, save_as: { type: 'string', description: 'Also keep this look as a preset with this name. Only when the user asks to keep it' }, theme: { type: 'object', description: 'Any of paper (background), backs: up to 5 more background colours (named back1 to back5), ink (text), inks: up to 4 more text colours (ink2 to ink5), accents: up to 4 more accent colours (accent2 to accent5), accent (marked words), as #rrggbb; dots: 1 to 6 colours for the section dots; size: 0.7 to 1.5 for all text; font: seed, sans, serif or mono; type: the size of each text style, e.g. { title: 96 }, in px on a 1080-px short side', properties: { font: { type: 'string' }, type: { type: 'object' }, paper: { type: 'string' }, backs: { type: 'array', items: { type: 'string' } }, inks: { type: 'array', items: { type: 'string' } }, accents: { type: 'array', items: { type: 'string' } }, ink: { type: 'string' }, accent: { type: 'string' }, dots: { type: 'array', items: { type: 'string' } }, size: { type: 'number' } } } }) },
  { name: 'see_page', description: 'A picture (PNG) of one page of the design as it will export. Check it after making pages: text that is cut off or crowded means shorten it.', inputSchema: obj({ page }, ['page']) },
  { name: 'list_images', description: 'The pictures you can use as an image\'s src: the ones in the work folder and the ones the user added.', inputSchema: obj({}) },
  { name: 'see_image', description: 'Look at one picture from list_images before you use it.', inputSchema: obj({ src: { type: 'string' } }, ['src']) },
  { name: 'export_design', description: 'Write the design to the work folder\'s output folder as a PDF, or as one PNG per page. Only when the user asks for the files.', inputSchema: obj({ type: { type: 'string', enum: ['pdf', 'png'] } }, ['type']) },
];
// a chat in Notebook: the design tools are always there, since a design can start in the middle of a turn; the PDF tools only with a PDF, which the user opens
export const chatTools = pdf => [...(pdf ? TOOLS.slice(0, TOOLS.indexOf(FILE_TOOLS[0])) : []), ...CHAT_TOOLS, ...DESIGN_TOOLS, ...FILE_TOOLS, ...STUDY_TOOLS, ...PLANS, BRAIN_INFO, TO_BRAIN, EDIT_BRAIN, NOTE_TOOL, CONTEXT_TOOL];
// Calendar: the user's plans (renderer/plans.js checks every value)
const PLAN = { title: { type: 'string', description: 'Short name, in the user\'s language' }, date: { type: 'string', description: 'YYYY-MM-DD, common era' }, time: { type: 'string', description: 'HH:MM in 24 hours; empty = all day' }, note: { type: 'string', description: 'Anything worth keeping: place, what to bring' }, yearly: { type: 'boolean', description: 'Comes back every year, like a birthday' }, kind: { type: 'string', enum: ['admission', 'competition', 'exam', 'school', 'work', 'study', 'other'], description: 'Its type. admission = applying to a university and the tests for it (SAT, IELTS, TCAS); competition = contests and hackathons; exam = exams and tests at school; school = homework and assignments; work = a job or a project for someone; study = a day to study; other = the rest' }, tasks: { type: 'array', description: 'Its checklist, in order. Replaces the whole list: to tick or add one, send every task again', items: { type: 'object', properties: { text: { type: 'string' }, done: { type: 'boolean' } }, required: ['text'] } } };
const PLANS = [ // in every chat: the calendar, and what the other parts of Blackbird hold
  { name: 'exercises', description: 'The quizzes and flashcards in Exercises, with the last results. With a title: that one, with its questions and answers.', inputSchema: obj({ title: { type: 'string' } }) },
  { name: 'past_chats', description: 'The user\'s past chats with you in Notebook, the Brain and the Calendar. With a title (or part of it) or an id: what was said in that one.', inputSchema: obj({ title: { type: 'string' }, id: { type: 'string', description: 'From the list, when titles are alike' } }) },
  { name: 'ask_where', description: 'Show buttons under your reply that ask where the plan you just wrote goes: the calendar, the Brain, both or nowhere. Call it once, after writing the plan in the chat, when the user has not said where.', inputSchema: obj({}) },
  { name: 'list_plans', description: 'Today\'s date, weekday and time, and every plan with its id, its next day and how many days are left. Call it first.', inputSchema: obj({}) },
  { name: 'add_plan', description: 'Add one plan to the calendar.', inputSchema: obj(PLAN, ['title', 'date']) },
  { name: 'edit_plan', description: 'Change a plan: only the values that change; an empty time or note clears it.', inputSchema: obj({ id: { type: 'string' }, ...PLAN }, ['id']) },
  { name: 'add_study_plan', description: 'Spread what to learn over the days before an exam that is in the calendar: one plan for each study day with its topics as a checklist, and the last days to review everything. Only when the user wants it in the calendar.', inputSchema: obj({ exam: { type: 'string', description: 'The id of the exam, from list_plans' }, topics: { type: 'array', items: { type: 'string' }, description: 'What to learn, the first thing first' }, modules: { type: 'array', items: { type: 'string' }, description: 'Modules of their Brain: all their topics are added, and the known ones are only reviewed' }, start: { type: 'string', description: 'YYYY-MM-DD, today when left out' }, days: { type: 'array', items: { type: 'integer' }, description: 'The weekdays they study, 0 = Sunday; every day when left out' }, replace: { type: 'boolean', description: 'true makes it again when this exam has one: study days that are not done go to the recycle bin' } }, ['exam']) },
  { name: 'delete_plan', description: 'Delete a plan. Only when the user asks for it.', inputSchema: obj({ id: { type: 'string' } }, ['id']) },
];
export const PLAN_TOOLS = [...PLANS, ...FILE_TOOLS, ...STUDY_TOOLS, BRAIN_INFO, TO_BRAIN, EDIT_BRAIN, NOTE_TOOL, CONTEXT_TOOL];
const NAMES = new Set([...TOOLS, ...CHAT_TOOLS, ...DESIGN_TOOLS, ...PLAN_TOOLS, ...BRAIN_TOOLS(true)].map(t => t.name));

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

// tools = the list this chat may use (chatTools() in Notebook, PLAN_TOOLS for the Calendar; TOOLS is what the CLI and the checks use)
export async function handleRpc(msg, call, tools = TOOLS) {
  const { id, method, params = {} } = msg ?? {};
  if (id === undefined || id === null) return null; // a notification: nothing to answer
  if (method === 'initialize') return ok(id, { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'blackbird', version: '0.1.0' } });
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools });
  if (method === 'tools/call') {
    const text = t => ({ type: 'text', text: t });
    if (!NAMES.has(params.name) || !tools.some(t => t.name === params.name)) return ok(id, { content: [text(`Unknown tool ${params.name}`)], isError: true });
    try {
      const r = await call(params.name, params.arguments ?? {});
      return ok(id, { content: [r?.image ? { type: 'image', data: r.image, mimeType: 'image/png' } : text(typeof r === 'string' ? r : JSON.stringify(r))] });
    } catch (e) {
      return ok(id, { content: [text(e.message || String(e))], isError: true });
    }
  }
  return fail(id, -32601, `Method not found: ${method}`);
}
