# Blackbird Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows Electron app: chat (left) drives the `claude` CLI, which fills the open PDF (right) in Ray's handwriting through app tools; Ray edits lines by hand; Save writes the PDF.

**Architecture:** Main process: window, per-PDF store, one `claude -p` process per chat turn (resumed by session id), and a localhost MCP endpoint whose tool calls are forwarded to the renderer. Renderer: owns the document (pdf.js viewer + lines), runs the tools against it, draws the chat. Pure logic in small Node-checkable modules: `parse.js` (stream-json to chat items), `mcp.js` (JSON-RPC), `doc.js` (line model + tool handlers).

**Tech Stack:** Electron, pdfjs-dist 4.10.38, pdf-lib 1.17.1, plain ES modules, Node `assert` checks, playwright-core (dev, end-to-end only).

**Spec:** `docs/superpowers/specs/2026-12-23-blackbird-design.md`

## Global Constraints

- Runs on Ray's subscription: spawn `claude`, never use an API key.
- CLI flags every turn: `-p --input-format stream-json --output-format stream-json --verbose --tools "" --strict-mcp-config --setting-sources "" --mcp-config <json> --allowedTools mcp__doc --model <m> --effort <e>` plus `--resume <sid>` after the first turn. (Recorded 2026-12-23 on CLI 2.1.295: init / rate_limit_event / assistant / result lines.)
- AI tools only: `doc_info, page_text, page_image, write_line, edit_line, delete_line`. Coordinates = PDF points from the top-left of the page as shown (scale-1 viewport).
- MCP endpoint on `127.0.0.1`, random port, random bearer token, wrong token = 401.
- `hand.js` copied from `Website - Coder/hand.js` with a `ponytail:` source comment.
- UI: plain rectangles, LINE Seed, hover darker. Chat looks like the VS Code Claude panel (user bubbles right, markdown replies, tool steps folded, model + effort pickers, Stop).
- No raw JSON or terminal text in the chat.

## Review Focus

1. A turn whose CLI process dies or prints junk: the chat shows one error line and the input unlocks. Test in Task 1 (parser) and Task 4 (agent exit).
2. The AI writes while Ray drags a line: both changes survive (one document, tools and UI both go through `doc.js`). Test in Task 3.
3. `write_line` off the page or on a page that doesn't exist: clear tool error, nothing added. Test in Task 3.
4. A tool call arriving when the tab it belongs to is closed: the tool returns an error, no crash. Test in Task 4 (bridge).
5. Text with characters that have no drawing: `write_line` reports them so the AI can say so. Test in Task 3.

---

### Task 1: Project scaffold + stream-json parser

**Files:** Create `package.json`, `.gitignore`, `src/parse.js`, `check/parse.check.mjs`, `check/rec1.jsonl` (copy of the recorded run).

**Interfaces:**
- Produces: `parseLine(line: string) -> Item[]` where Item is one of
  `{kind:'init', session}` · `{kind:'text', text}` · `{kind:'tool', id, name, input}` · `{kind:'toolResult', id, ok}` · `{kind:'done', ok, error?}` · `{kind:'error', text}`. Unknown types (rate_limit_event, other system) give `[]`. Non-JSON gives `[]`.

- [ ] Step 1: tests: rec1 lines give `init` (session `f6547407-…`), `text` "Hello there, friend!", `done ok`; an assistant line with a `tool_use` block gives a `tool` item; a `user` line with `tool_result` (is_error true) gives `toolResult ok:false`; `result` subtype `error_during_execution` gives `done ok:false`; `"garbage"` gives `[]`; `thinking` blocks give nothing.
- [ ] Step 2: run `node check/parse.check.mjs`: FAIL.
- [ ] Step 3: implement; `package.json` with `"type":"module"`, scripts `start: electron .`, `check: node check/run.mjs` (runs every `check/*.check.mjs`), deps electron, pdfjs-dist@4.10.38, pdf-lib@1.17.1; dev playwright-core. `git init`.
- [ ] Step 4: PASS. Step 5: commit `feat: stream-json parser`.

### Task 2: MCP JSON-RPC handler

**Files:** Create `src/mcp.js`, `check/mcp.check.mjs`.

**Interfaces:**
- Produces: `TOOLS` (array of MCP tool definitions with JSON-schema inputs for the 6 tools) and `handleRpc(msg, call: (name, args) => Promise<result>) -> Promise<response|null>`. Handles `initialize` (protocolVersion echo, `capabilities:{tools:{}}`, serverInfo `blackbird`), `notifications/*` → null (HTTP 202), `tools/list`, `tools/call` (result `{content:[...] , isError?}`; thrown errors become `isError:true` text), unknown method → JSON-RPC error -32601.
- A tool result value may be a string/object (sent as text JSON) or `{image: base64png}` (sent as `{type:'image', data, mimeType:'image/png'}`).

- [ ] Steps: tests for each method + image result + thrown error → FAIL → implement → PASS → commit `feat: MCP handler`.

### Task 3: Document model and tool handlers

**Files:** Create `src/doc.js`, `check/doc.check.mjs`.

**Interfaces:**
- Produces: `createDoc({pages: [{w,h}], lines?, glyphs, layoutFn}) -> doc` with
  `doc.info()`, `doc.write({page,x,y,text,size=16,width=240,color='#111111'}) -> {id, missing}`, `doc.edit(id, changes)`, `doc.remove(id)`, `doc.lines` (array of `{id,page,x,y,text,size,w,color}`), `doc.onChange(fn)`.
  Validation: page integer in range, x/y finite and inside the page, size 4–200, width 10–5000, color `#rrggbb`, text non-empty ≤ 2000 chars; otherwise throw `Error` with a plain message. `missing` comes from `layoutFn(text, glyphs, {size,width}).missing`.
  `page_text` / `page_image` are not here (they need pdf.js); the renderer adds them.
- [ ] Steps: tests for write/edit/remove, each validation error, missing chars, and "Ray drags line A while AI writes line B → both present" (two edits in a row on one doc) → FAIL → implement → PASS → commit `feat: document model`.

### Task 4: Electron shell, agent turns, MCP bridge

**Files:** Create `main.js`, `preload.cjs`, `src/agent.js`, `src/store.js`, `check/agent.check.mjs`.

**Interfaces:**
- Consumes: `parseLine` (T1), `handleRpc`, `TOOLS` (T2).
- Produces (preload `window.bb`): `openPdf() -> {name, bytes, key}`, `loadState(key) -> {lines, session}`, `saveState(key, state)`, `savePdf(name, bytes)`, `findHandwriting() -> json|null`, `pickHandwriting() -> json|null`, `send(tabKey, text, {model, effort})`, `stop(tabKey)`, `onItem((tabKey, item) => …)`, `onTool((callId, tabKey, name, args) => …)`, `toolReply(callId, result|{error})`.
- `src/agent.js`: `runTurn({claudeCmd, args, text, onItem}) -> {stop()}`; writes the one user message as stream-json to stdin, ends stdin, feeds stdout lines to `parseLine`; on exit without a `done` item it emits `{kind:'done', ok:false, error:'Claude stopped: <last stderr line>'}`.
  `// ponytail: one CLI process per turn, resumed by session id; upgrade = keep one process open per tab if start-up lag bothers`
- MCP server in main: `http.createServer` on `127.0.0.1:0`; POST `/mcp/<tabKey>` with the bearer token; `tools/call` is forwarded to the renderer with a call id and waits up to 60 s; a tab that no longer exists answers an error.
- `--append-system-prompt`: "You fill the PDF that is open in Blackbird, in the user's handwriting. Use only the doc tools. Find where answers go with page_text (or page_image if page_text is empty), write each answer with write_line under or beside its question, keep inside the page, and tell the user briefly what you placed. Coordinates are PDF points from the top-left of the page."
- `src/store.js`: JSON per PDF at `userData/docs/<sha256>.json`; last handwriting path in `userData/settings.json`; `findHandwriting` = settings path, else newest `Downloads/my-handwriting*.json`.
- [ ] Steps: test `runTurn` against a fake CLI (a tiny node script that prints rec1 lines; and one that exits 1 with stderr) → FAIL → implement → PASS; test store round-trip in a temp dir; commit `feat: electron shell, agent, MCP bridge`.

### Task 5: Renderer: tabs, PDF view, lines, handwriting, save

**Files:** Create `renderer/index.html`, `renderer/app.js`, `renderer/style.css`, `renderer/hand.js` (copy), `renderer/fonts/` (LINE Seed woff2 copied from Website - Coder `assets/fonts/`).

**Interfaces:**
- Consumes: `createDoc` (T3), `window.bb` (T4), `layout`, `pathD`, `readExport` (hand.js).
- Behaviour: tab strip (Open, close); pdf.js `PDFViewer` with one SVG line layer per page (ported from pdf.html `paintLayer`), drag to move, right-edge drag to resize width, double-click to retype, Delete key removes; every change through `doc` then `saveState`. `page_text(page)` → `[{str,x,y,w,h}]` from `getTextContent` mapped to top-left points; `page_image(page)` → PNG at 1.5× of one page, base64. Handwriting: on start `findHandwriting()`, button "Handwriting…" to pick; status shows "Handwriting: 336 letters, 12 words" or "No handwriting file". Join setting read from the file's absence → default `'en'` (dropdown in status bar). Save → pdf-lib, same stroke method as pdf.html `outBytes`.
- [ ] Steps: manual-plus-scripted check (Task 7 covers it end to end); `node check/run.mjs` stays green; commit `feat: PDF view, lines, save`.

### Task 6: Chat panel

**Files:** Create `renderer/chat.js`, `renderer/md.js` (small markdown: paragraphs, **bold**, *italic*, `code`, fenced code, `-`/`1.` lists, `#` headings, escaped HTML), `check/md.check.mjs`.

**Interfaces:**
- Consumes: `bb.send/stop/onItem`.
- Behaviour: one chat per tab. User bubble right. `text` items append to the current reply as markdown. Consecutive `tool`/`toolResult` items fold into one line "▸ N steps" (click to expand: tool names + short args). `done ok:false` shows one plain error line. Input: textarea (Enter sends, Shift+Enter newline), model select (Opus / Sonnet / Haiku → `opus`/`sonnet`/`haiku`), effort select (low/medium/high, default medium), Send ↔ Stop while running. Model and effort saved in localStorage.
- [ ] Steps: md tests (escaping `<script>`, bold, list, code fence) → FAIL → implement → PASS; commit `feat: chat panel`.

### Task 7: End-to-end check

**Files:** Create `check/e2e.mjs` (not part of `check/run.mjs`; run by hand), `check/sample.pdf` (generated with pdf-lib: "1. What is 2+2?").

- [ ] Step 1: playwright-core `_electron.launch`, open sample.pdf through a test hook (`BB_OPEN` env var read in main), send "Write the answer to question 1 under it." with model haiku, wait ≤ 120 s for a line in the doc, assert its page = 1 and y is below the question's y; screenshot to the scratchpad.
- [ ] Step 2: run it; PASS. Commit `test: end to end`.
