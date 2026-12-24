// The document tools the AI gets, served as MCP (JSON-RPC 2.0). Transport-free: main.js feeds it HTTP bodies.
// call(name, args) runs a tool against the open document; a result of { image } is sent as a PNG, anything else as JSON text.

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
];
const NAMES = new Set(TOOLS.map(t => t.name));

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

export async function handleRpc(msg, call) {
  const { id, method, params = {} } = msg ?? {};
  if (id === undefined || id === null) return null; // a notification: nothing to answer
  if (method === 'initialize') return ok(id, { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'blackbird', version: '0.1.0' } });
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools: TOOLS });
  if (method === 'tools/call') {
    const text = t => ({ type: 'text', text: t });
    if (!NAMES.has(params.name)) return ok(id, { content: [text(`Unknown tool ${params.name}`)], isError: true });
    try {
      const r = await call(params.name, params.arguments ?? {});
      return ok(id, { content: [r?.image ? { type: 'image', data: r.image, mimeType: 'image/png' } : text(typeof r === 'string' ? r : JSON.stringify(r))] });
    } catch (e) {
      return ok(id, { content: [text(e.message || String(e))], isError: true });
    }
  }
  return fail(id, -32601, `Method not found: ${method}`);
}
