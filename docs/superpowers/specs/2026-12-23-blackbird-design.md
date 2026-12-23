# Blackbird: design

Date: 2026-12-23. Project 2 of 2. Project 1 (handwriting words and joins in `Website - Coder/pdf.html`) is live; this app only imports its export file.
Name "Blackbird" and folder `Program - Blackbird/` chosen by Ray.

## Why

Ray often has a PDF that must be filled in by hand. Today the path is either pdf.html (Ray types each line and places it) or hand-cli (an AI writes into the PDF blind and Ray sees the result only at the end). Ray wants to tell an AI what to write, watch each line appear on the page in Ray's own handwriting, and fix anything by hand, all in one local program.

Success: open a PDF, type one instruction in a chat ("fill Q1–Q5 on page 2, answer in Thai"), watch the answers land under their questions in Ray's handwriting, nudge one or two, and save a PDF that looks handwritten.

## Goals (version 1)

1. **Windows desktop app** (Electron), opens PDFs in tabs like pdf.html.
2. **Two panes:** chat on the left, live document on the right.
3. **Chat like the VS Code Claude panel**, not a terminal: Ray's messages as bubbles on the right; AI replies rendered as markdown; tool steps folded into one expandable line ("▸ 3 steps"); input box with model picker, effort picker, Stop button.
4. **AI drives the document through app tools**, each one changing the open document at once:
   - `doc_info()`: page count, page sizes, the lines already on each page
   - `page_text(page)`: text items with position and size (pdf.js text layer)
   - `page_image(page)`: the page as a PNG, for scans with no text layer
   - `write_line(page, x, y, text, size?, width?, color?)`: returns the id and any characters with no drawing
   - `edit_line(id, changes)` and `delete_line(id)`
   - Coordinates: PDF points from the top-left of the page as shown, the same as hand-cli's `pageMap`
5. **Ray edits too:** drag, resize, retype and delete lines, the same as pdf.html. Ray's edits and the AI's go through the same document state, so neither overwrites the other.
6. **Handwriting from the export file:** it reads `my-handwriting.json` v1 or v2 (drawn words and join setting included) with the same `readExport`. It finds the file the way hand-cli does (last path used, then the newest `Downloads/my-handwriting*.json`), and Import picks another.
7. **Save** writes a PDF with the handwriting baked in as vector strokes (same method as pdf.html `outBytes`). Lines autosave per PDF, so reopening a PDF brings its lines back.
8. **Plain UI for now:** rectangles, LINE Seed, hover goes darker or brighter. Polish comes later.

## Non-goals (version 1)

- Notes, workbooks, HTML slides (later projects, built on this frame).
- Drawing handwriting (pdf.html stays the place for that).
- Mac or Linux builds, code signing, auto-update.
- Several chats per document; chat history beyond resuming the last session.

## Anti-goals

- The AI reaching files, shell or web beyond its document tools without Ray turning that on.
- Losing a line Ray moved because the AI wrote at the same moment.
- Raw JSON or terminal text showing up in the chat.
- Extra cost: it must run on Ray's Claude subscription login, not a pay-per-use API key.

## Approaches considered

- **A. Desktop app with the AI wired straight in. CHOSEN by Ray.** The app owns the document state and hands the AI tools that change it, so updates are instant and edits never clash. Most work up front.
- **B. Desktop app watching files.** The AI edits a notes file through hand-cli and the app redraws on change. Least new AI code, but updates lag, and simultaneous edits can lose one side.
- **C. Local web page plus a background server.** No installer, quicker to build, works from an iPad on the same Wi-Fi. But it's a browser tab, not a program, and the server must be running first.

## Decided by Ray

- Version 1 is only the PDF handwriting job; notes and slides come later.
- Chat looks like the VS Code Claude panel, not a terminal.
- Approach A.
- Handwriting comes from the pdf.html export; the app has no drawing screen.
- PDFs only (text PDFs and scans).

## My calls (Ray can override)

- **AI engine:** the app spawns the `claude` CLI (`-p --input-format stream-json --output-format stream-json --verbose`) so it runs on Ray's subscription login. The chat UI is drawn from the stream-json events. (The Agent SDK with an API key would bill per use.)
- **How the tools reach the app:** the Electron main process serves an MCP endpoint over HTTP on `127.0.0.1`, random port, with a random token header, passed to the CLI with `--mcp-config`. One process, no extra bridge script.
- **AI permissions:** only the document tools are allowed (`mcp__doc__*`); Bash, Edit, Write and Web tools are turned off. A setting can loosen this later.
- **Plain JavaScript, no framework.** This reuses pdf.html's vanilla code directly.
- **pdf.js and pdf-lib from npm**, not the CDN, so the app works offline.
- **`hand.js` is copied** from `Website - Coder/` with a `ponytail:` comment naming the source; upgrade path = a shared package if the copies drift.
- **One chat per open PDF**, and its CLI session id is stored so reopening resumes it.
- **Lines are saved per PDF** in the app data folder, keyed by a hash of the PDF bytes.

## Left to the builder

- How to split pdf.html's viewer and note code into the app's renderer files.
- Markdown rendering in the chat (a small renderer, or the one Website - Coder already has in `md.js`).
- The model and effort lists in the pickers (from what the installed CLI accepts).
- Window layout details: pane resize handle, tab strip, status line.
- The check: one Node self-check per non-trivial module (the tool handlers on a fake document, and the stream-json event parser on recorded output), plus a headless end-to-end run that opens a PDF, sends a scripted instruction, and checks that a line lands.
