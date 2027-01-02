<img src="renderer/icon.svg" width="56" alt="">

# Blackbird

The AI assistant for students. It teaches you, plans your study days, and writes on your PDFs in your own handwriting. It makes slides and posters too.

- **Writing.** You draw your alphabet once. Then you open a PDF and ask, "answer all the questions on page 9". The AI reads the page, finds where each answer goes and writes it in your handwriting, with circles, ticks and simple graphs where they are needed. You can move, resize or change any line yourself, then save a normal PDF.
- **Graphic design.** In any chat in Notebook, ask for slides, a poster, a post or a story and the AI designs the pages by your rules, on a page you can also edit by hand. Export as PDF or PNG.
- **Studying.** Ask it to teach you something, from the PDF you have open or from nothing at all. It explains a small part, then quizzes you or makes flashcards, and what you miss comes back sooner. Maps of the Thai entrance exams (TGAT, TPAT, A-Level) are ready to add.
- **Automation.** The same handwriting engine runs without the window, as a command line tool and an MCP server, so Claude Code or another AI tool can fill PDFs (or a whole folder of them) for you.

Blackbird is a desktop app (Electron) that runs on your own computer. Your handwriting and your documents stay on your machine.

**Download:** [Blackbird-Setup.exe for Windows](https://github.com/Ray0737/Blackbird/releases/latest) · **Project page:** [learnc0de.vercel.app/solution/blackbird](https://learnc0de.vercel.app/solution/blackbird), where you can also draw your handwriting in the browser.

## What it does

- **Your handwriting.** In My handwriting you draw every letter: Thai (consonants, vowels, tone marks, digits), A–Z, a–z, bullets, symbols, Greek and math signs. You can draw several versions of a letter so the writing doesn't look stamped.
- **Start by chatting.** Notebook opens as a chat: ask anything, with or without a file. Open or drop a PDF or a folder when you need one, and what you typed goes along.
- **One chat for everything.** The AI explains, writes on a PDF or makes a design, whichever you ask for. A chat can hold several PDFs and designs at once ("make 6 slides from this PDF"): they are in the sidebar under Notebook files, and the bar over the page goes between them (double-click a design there to rename it). Taking a file out of a chat never deletes it.
- **Add a file.** In the + menu: any file you pick moves into the work folder (never over another file). A PDF or a design opens in the chat; anything else is mentioned in your message, so the AI reads it. With no folder open, you pick one first.
- **The web and your files.** The AI can open a web page (an article, a GitHub repository) and look through folders on your PC to read text files, PDFs and pictures. Permission, in the menu under the message box next to the model and effort, says when it asks. Auto (the default): websites open by themselves, each new folder asks. Remember: every new site and folder asks once, and Settings, AI engines lists your answers. Ask: the same, forgotten when Blackbird closes. A link you paste opens without asking. It only reads. Places that hold keys, passwords or system files stay closed, and so do addresses on your own network.
- **A tutor.** In every chat in Notebook. It explains one part at a time, then offers Quiz me, Flashcards, Explain more and Next part. With a PDF open it uses the PDF and what it knows, and each question links to its page.
- **Exercises.** Every quiz and set of flashcards, with your scores. A quiz shows one question at a time: mark it for review, cross out choices, jump with the map of questions, and check your work before Submit. Written answers are marked by the answer key, then checked by the AI you picked in the chat (the question, the key and your answer go to it). A timer is there for quizzes and flashcards; it runs only when you start it. Past runs keep the last 5 of a quiz and the last 3 of a set of flashcards, answers included, and Save run keeps one for good. The Log tab lists every run of every set. Questions you miss become cards. A card you forget comes back in ten minutes, one you know after 1, 3, 7, 14, then 30 days.
- **Export as a web page.** The export button on a quiz or a set of flashcards saves one `.html` file that looks and works like the player in the app, on any computer or phone, without Blackbird or the internet. Only multiple choice questions go along, because a page has no AI to check written answers. Your scores and the name of your PDF stay out of it. The answers are inside the page, so it is for practice, not for a real test.
- **Publish to GitHub Pages.** For developers, in Settings, Developer: sign in with the GitHub login Git keeps on this PC (your browser opens if there is none), see what Git and GitHub say, and the export button can also put the page online and copy its link. It goes in a public repo of your own, `blackbird-quizzes`, the only repo Blackbird touches. Blackbird asks first every time, keeps no token, and the AI cannot do it. Take down removes a page; old versions stay in the history of the repo.
- **Timer.** Pomodoro: 25 minutes of study, 5 of rest, a longer break after 4 rounds, all editable. It notifies you when to rest and when to come back, and reminds you when you stop using Blackbird in the middle of a round (with an off switch).
- **History.** Every past chat in one list, each with the files it works with. Opening a chat opens its files too; if one was moved or deleted, the chat still goes on without it. The search at the top (Ctrl+K from anywhere) looks through everything: chats, plans, Brain topics with their lessons and your notes, exercises and files.
- **Recycle bin.** In History. Plans, chats, exercises, topics, modules and designs you delete stay there for 30 days. Restore returns them to where they were, and Empty deletes them all for good.
- **Brain.** Your second brain, as a map. Choose the folder it is saved in first; nothing is written before that. Type a title, like Physics M.5, and it is on the map. Click any title for its menu: Talk with AI opens its chat in Notebook with "Teach me ..." ready to send, and Explore more grows new topics under it, as deep as you like. Each topic is Unexplored, Exploring, Review or Known. A quiz with at least 80% right makes it Known, or you tick it yourself, and it comes back for review after 3, 7, 14, 30, then 60 days. A red bar after a title is a weak spot: you missed questions there in the last quiz. You can also keep your own notes on a topic, and ask for a written lesson. Start from a PDF if you like, or from a preset (below). Add context file puts a file from your work folder beside the map: lines show which topics each one is about, and you change them by clicking. Everything is files in a `brain` folder.
- **Presets for the Thai entrance exams.** In the Brain, Add a preset puts a whole exam on your map, from its parts down to the smallest topic: TGAT1 to 3, TPAT1 to 5 and the 16 A-Level papers of TCAS70, in English and Thai. Look through the topics before you add one, and change its language later from the menu of its title: your progress stays. The AI knows the format of the exam, so quizzes can follow it. These lists are a first version, so check them against the official page. What each exam is: [TCAS exams](asset/TCAS-exams.md).
- **Your own preset.** From a file, in the same popup, adds a map from a Markdown file, and says which line is wrong if there is a mistake. [How to write one](presets/HANDOFF.md).
- **A second brain is a workspace for your AI, not a fancy user interface.** It holds the handoff, the context and the memory the AI works from. That decides how good the next answer is, and whether you can stop, change to another AI and go on from the same place.
- **One page for every AI.** Brain, Handoff. `HANDOFF.md` says what you are working on, what is decided and what comes next. Every chat (Notebook, Calendar, Brain) and every model reads it before it answers, with what your Calendar, Exercises and map say right now, so you can switch model and go on. Under Brain, Files, each file also has its own context: what it is, what is done, what is next. The AI keeps them up to date and you can change anything. The notes about you are in Settings, under Notes and rules.
- **Chat that writes on the page.** Say "answer questions 1 to 5 on page 2" and the lines land in your handwriting.
- **Math written properly.** `x^2`, `x_i` and `{top}/{bottom}` come out as raised and lowered letters and stacked fractions with a straight bar. Math, physics and chemistry answers follow a fixed layout: the given values, then one equation per line, then a one-line answer with its unit.
- **Thai done right.** Vowels and tone marks are measured so they sit clear of the letter below them.
- **Natural writing.** Each copy of a letter bends a little its own way, so even a letter drawn once never repeats exactly. The messy slider in My handwriting sets how much; at 0 every copy is identical. A letter drawn in several versions never uses the same version twice in a row, and an `x` between two numbers ("12 x 3") is written as your `×`.
- **Marks and graphs.** The AI can circle a multiple-choice answer, tick or cross a box, underline, and draw simple graphs and diagrams (axes with arrows, labels in your handwriting, plotted points, curves). They show in Lines as drawings and can be moved, resized, recoloured, duplicated or deleted like lines.
- **Edit by hand.**
  - The Lines panel lists every line and its page, with search and a page filter.
  - The bar over the page adds a line, and sets the page, size, spacing and ink of the lines you picked.
  - Drag a line anywhere on any page.
  - Select several lines (Ctrl or Shift + click, a dragged box, or Ctrl+A), then move, resize or delete them together.
- **Calendar.** The next year as squares, coloured by type (university, competition, school exam, assignment, work, study plan, other), with a countdown to the next plan and every plan below. The row of types shows one of them at a time, or all. Hover a day for its plans, click it to add one, or tell the chat beside it ("Physics exam on 15 January at 9"); it can also change and delete plans. A plan can come back every year, and can carry a checklist to tick off.
- **Study plan.** Make a study plan, in the popup of an exam or a new plan: pick the days you study, and modules from your Brain or your own topics. Blackbird spreads them over the days before the exam, what you are forgetting first, and keeps the last days for review. Every chat can make one too ("make a study plan for my physics exam"). Making it again replaces only the days you have not done.
- **Help.** At the bottom of the sidebar: a few cards on what each part does and what it works with. The manual, in Settings, has the steps, how to set up each AI (the free ones first) and every keyboard shortcut. Settings, MCP explains how to use Blackbird from Claude Code and Claude Desktop.
- **Replies that read well.** Tables, nested lists, tick boxes, quotes, code and web links are drawn properly, and a button copies the reply.
- **Move to another PC.** Settings, Your data: one file with your lines, handwriting, calendar, designs, exercises, AI notes, rules and settings (see [Where your data lives](#where-your-data-lives)).
- **Delete my data.** In the same place: deletes everything Blackbird keeps on this PC, API keys too. Only your chats stay.
- **The same + everywhere.** Notebook, the Brain and the Calendar offer the same things in +. Link something puts a Calendar plan, a Brain topic, an exercise or a past chat in your message (`@plan "title"`), and the AI looks it up. It can also look by itself: every chat reads your Calendar, Brain, Exercises and History. New plan and New topic add one from any chat, and the AI in any chat can add plans and topics when you ask.
- **Select several.** Press Select in the Calendar, Exercises, History or on the Brain map, click what you want, then delete all of it at once. Plans can also change type together, and topics can be marked as known. Esc or Done ends it.
- **Pictures in the chat.** Paste a screenshot, drop a picture on the chat or add one from +, up to 5 a message, e.g. an exam timetable for the Calendar.
- **Open a whole folder.** The folder button in the sidebar opens every PDF in a folder, listed in the sidebar by name (the first 50).
- **One file list.** Notebook files holds the files of this chat, then everything else you worked on, PDFs (the last 12) and designs, newest first. Work folder under it is the folder you have open.
- **Slides, posters, posts and stories.** Ask for one in a chat and a design canvas opens beside it: the AI works on it and you touch it up.
  - **Start.** Say what it is for. The AI picks the size (slides 16:9, poster A4, post or story), one of your presets or a new look, and the layouts. "New design" in the + menu, or "make a new design" under a new chat, lets you pick the size and the first layout yourself (three cards, cover, one word, big number, dark photo, ruled rows, numbered list and more). "+ Page" adds one more page either way.
  - **Edit.** The panel beside the chat holds every colour, the font and a size for each text style, for this work only. Remove a colour you don't need, reset one thing or all of it, or save the look as your own preset. The page stays in view while you change it.
  - **Your rules.** Plain words the AI reads before it designs, e.g. "one idea per page, never use red". They live in Settings, under Notes and rules.
  - **Work in a folder.** Open a folder and it works like an editor: each design is a `.blackbird.json` file, your rules are `rules.md`, pictures come from `images/` and exports go to `output/`. Changes made by another program show up when you come back to the window. Nothing is uploaded or pushed anywhere.
  - **Folder tree.** The sidebar shows the work folder as a tree like VS Code's. The @ button next to a file puts `@path` in the chat, and the AI can look up and read text files in the folder (notes, code, a brief), also from a path you paste.
  - **Touch up by hand.** Click to pick, drag to move (it snaps), pull the corners, turn, double-click to type. Add text, boxes, circles, lines, arrows and images. Photos have looks (vivid, warm, soft, mono, film), brightness, contrast, blur and crop. "Ask AI" sends what you picked to the chat.
  - **Pages.** All pages sit one under another, like a PDF viewer. Scroll freely; the editing tools show once you click a page.
  - **Export.** The icon next to the file name. Pick PDF or PNG, all pages, this page or some ("1-3, 5"), and whether to save into the folder's `output/` or choose a place. Saving a handwritten PDF asks the same.
  - **Line up, lock, present.** Position lines things up (left, centre, right, top, middle, bottom) on the page or with each other, and spaces 3 or more out evenly. While dragging, pink lines show edges, middles and equal gaps. A group gets one box: its corners scale everything, text too. Lock keeps a thing from moving. Present (F5) shows the pages full screen; arrows, space or a click go on, Esc leaves.
- **Viewer.** Zoom (buttons, a typed percent or Ctrl+scroll), fit to width, and jump to a page.
- **Save.** Gives the original PDF with your handwriting added as vector strokes.

## Keyboard shortcuts

| Keys | Does |
|---|---|
| Ctrl+O / Ctrl+S | Open a PDF / export it with your handwriting (or the design on screen) |
| Ctrl+1 / 2 / 3 | Chat / Lines / My handwriting |
| Ctrl+E | Notebook |
| Ctrl+B | Fold or open the sidebar |
| Ctrl+K | Search everything |
| Ctrl+F | Search the lines |
| Ctrl+N | New chat |
| Ctrl+Tab, Ctrl+Shift+Tab / Ctrl+W | Next, previous file in the chat / take it out of the chat |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in / out / fit width (Ctrl+scroll too). With no file on screen: make the whole app bigger / smaller / normal |
| PageUp, PageDown, Home, End | Previous, next, first, last page |
| Ctrl+A | Select every line |
| Ctrl+click / Shift+click | Add one line to the selection / in Lines, select the whole range |
| In the Calendar, Exercises, History and the Brain map: Ctrl+click | Start Select and add one |
| Shift+click, Shift+Up / Down | Select the range from the last one, up or down |
| Ctrl+A / Delete or X / Ctrl+S or Esc | Select all / delete what is selected (it asks first) / end Select |
| Ctrl+S in a plan, a topic or a line | Save it |
| Arrow keys (Shift = ×10) | Nudge the selected lines by 1 point |
| Ctrl+D | Duplicate the selected lines |
| Delete / Esc | Delete the selected lines / clear the selection |
| Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) | Undo / redo line changes, yours or the AI's (100 steps) |
| Ctrl+Z (in My handwriting) | Undo the last stroke |

The keys work on the file on screen. They also work with a Thai keyboard on. The selection keys work when you are not typing in a box.

## The AI engines

Pick the engine and model in the chat's picker: first the provider, then one of its models, each with a few words on what it is good for. The ⚙ button opens Settings at AI engines: what you can use now on the left, keys you paste on the right. The list at the side of Settings has the rest: general, notes and rules, your data, MCP and the manual.

| Engine | Needs | Billing |
|---|---|---|
| Claude Code | [Claude Code](https://claude.com/claude-code) installed and signed in once (`claude` in a terminal) | Your Claude subscription |
| OpenCode (beta) | [OpenCode](https://opencode.ai) installed | Whatever OpenCode is signed in to, including its free models |
| Claude API (beta) | A Claude API key | Per use, on that key |
| Gemini API (beta) | A Gemini API key, free from [Google AI Studio](https://aistudio.google.com/apikey) | Free within Google's limits, or per use if billing is on |
| OpenAI-style API (beta) | An address, a key and model names. Works with OpenAI, OpenRouter, or a local server such as Ollama (no key needed) | Depends on the provider |

Claude Code is the engine Blackbird is tested with end to end. The beta engines work in the checks but have had less real use.

Every engine gets only Blackbird's own tools: page info, page text, page image, write, edit and delete a line, draw, find and read files, and open web pages. Outside the work folder Blackbird asks you first. Claude Code runs with all its own tools turned off. OpenCode runs with its shell, file and web tools turned off.

On a free Gemini key, start with 3.5 Flash-Lite. Each step the AI takes is one request, and Google gives Flash-Lite many more free requests a day than its other models; your own limits are in [AI Studio](https://aistudio.google.com/rate-limit). Blackbird waits by itself when the per-minute limit is reached. Google may use what you send on a free key to improve its products, so keep private PDFs off it.

API keys are encrypted with Windows' own per-user encryption (Electron `safeStorage`). They are sent only to the API you chose. The app's page can see whether a key is saved, never the key itself.

## Getting started

The easy way: download `Blackbird-Setup.exe` from the [latest release](https://github.com/Ray0737/Blackbird/releases/latest) and run it. Windows may warn that the app is from an unknown publisher, because the installer is not code-signed; choose More info, then Run anyway.

To run it from source you need Node.js 20 or newer, and Windows (the only system tested so far).

```sh
npm install
npm start
```

Then:

1. Open **My handwriting** (in Settings, in **Start with**, or Ctrl+3) and draw your letters. The counter shows how many are left.
2. Click **Open** and pick a PDF.
3. In **Chat**, choose an engine and model, then say what to write, e.g. "Answer questions 1 to 5 on page 2 in Thai."
4. Fix anything you like in **Lines** or straight on the page, then click **Export** (top right).

If you already have a handwriting export from the web version (`my-handwriting.json`), Blackbird picks it up from your Downloads folder. You can also import it from My handwriting.

## Use it from an AI (CLI and MCP)

`cli/blackbird-cli.mjs` writes in your handwriting without the app window, and doubles as an MCP server so Claude Code, Claude Desktop or another AI tool can fill PDFs for you. It reads the handwriting you drew in Blackbird (`%APPDATA%/blackbird/handwriting.json`), or `--glyphs file`, `HW_GLYPHS`, or the newest `my-handwriting*.json` in Downloads. It uses the same engine as the app (`renderer/hand.js`).

With the app installed, no Node or clone is needed: the CLI ships inside it. Open Settings, MCP, copy the line under Claude Code and run it once in a terminal. It runs the CLI with the app's own Node (`ELECTRON_RUN_AS_NODE=1`). From source:

```sh
cd cli
npm install
node blackbird-cli.mjs status                     # which handwriting, how many letters drawn
claude mcp add blackbird -s user -- node "C:/path/to/Blackbird/cli/blackbird-cli.mjs" mcp
```

Tools: `handwriting_status`, `pdf_info`, `pdf_text` (lines with positions, to find where answers go), `pdf_image` (a PNG of a page, so the AI can see a scanned page and check its writing; rendered with `@napi-rs/canvas`), `pdf_list` (the PDFs in a folder, with page counts and whether they have text, so the AI can work through a whole folder), `pdf_write` (always a new file, never the input; a note can also be a drawing: a circle mark, a tick, a graph) and `handwriting_svg`. Run `node blackbird-cli.mjs --help` for the commands. To use it from your phone, start `claude --remote-control` on the PC in the folder with your PDFs and open that session in the Claude app; the work and the files stay on the PC.

## Where your data lives

Everything is in Electron's user-data folder (`%APPDATA%/blackbird` on Windows):

- `handwriting.json`: your drawn letters.
- `chats/<id>.json`: every chat in Notebook: its words and which PDFs and designs it works with. `chats/moved.json` says that the chats from before 2027-01-02, which were kept inside the files below, have been copied here; those copies are left alone.
- `docs/<hash>.json`: the lines on each PDF, keyed by a hash of the PDF's contents.
- `exercises.json`: quizzes and flashcards with scores.
- `notes/about.md` and `notes/<key>.md`: the AI's notes.
- `plans.json`: the Calendar's plans. Its chat is in `docs/ca1e0da5.json`.
- `ai.json`: AI settings, with keys encrypted.
- `designs/<id>.json`: designs that are not in a work folder, with their pages and images. A work folder holds its own designs, rules, images and exports.
- `bin/`: the recycle bin: a list, and copies of the files that were deleted. It is not in an export.
- `before-import.json`: what was here before the last import.
- `recent.json`: the paths of the last 12 PDFs you opened. Only these paths can be reopened from the start page.

To move to another PC, use Settings, Your data: Export everything writes all of this to one file, and Import a backup reads it there. API keys are left out (Windows encrypts them for one PC), and so are your PDFs and the work folder, which you copy yourself. Chats are in the file as a record, but an import leaves them out. A PDF finds its lines again when you open it, wherever it is.

PDFs are never changed in place. Save always writes a new file.

## Project layout

```
main.js            window, files, AI engines, the local tool server
preload.cjs        the only bridge between the page and main.js
src/
  agent.js         runs one CLI turn (Claude Code or OpenCode)
  api.js           the tool loop for the API-key engines
  parse.js         CLI output -> chat items
  mcp.js server.js the document tools, served on localhost with a random port and token
  doc.js           the handwritten lines; every change goes through here
  design.js        a design's pages, with undo; every change goes through here
  reach.js         files outside the work folder and web pages: what is asked first, what stays closed
  work.js          the work folder: designs, rules.md, images/ and output/ as files
  brain.js         the Brain's modules in the work folder; presets.js reads the ready ones
  context.js       HANDOFF.md and the context of each file, shared by every chat and model
  grade.js         how the AI marks written answers
  bin.js           the recycle bin; search.js one search over everything
  backup.js        everything in one file for another PC, and back in
  webpage.js       a quiz or a set of cards as one .html file; github.js puts it on the user's GitHub Pages
  store.js         saved state, handwriting and encrypted keys
renderer/
  app.js           the files of the chat on screen, viewer, lines on the page, the Lines panel, save
  chat.js          the chat panel; md.js draws the replies
  hand.js          the handwriting engine (layout, math, Thai marks)
  hand-editor.js   the Hand panel
  calendar.js      the Calendar: the year, countdown, plans and its chat; plans.js its days and checks
  notebook.js      the chats and the files each one works with; study.js the rules for quizzes and cards
  exercises.js     the quiz and card player and the Exercises view
  developer.js     Settings, Developer, and the export button of Exercises
  timer.js         the Timer; pomo.js its rules
  history.js       every past chat, the search and the recycle bin; help.js the cards and the manual; notes.js the AI's notes
  brain.js         the Brain; brain-rules.js its topics, quizzes and review days; lesson.js draws a lesson; context.js its Handoff and Files pages
  make.js          designs: start by hand, the editor, the AI's tools
  make-canvas.js   picking, dragging, typing and the bar over the page
  make-free.js     what can be on a page, the opening layouts, text styles; make-layouts.js formats and palettes; make.css the page style
  make-print.html  the hidden page that draws designs for export and for the AI's see_page
presets/           ready maps for the Brain, one outline for each exam; HANDOFF.md says how to write one
check/             checks (see below)
cli/               blackbird-cli: the handwriting as a command line tool and MCP server (no window)
```

## Building the installer

```sh
npm run dist
```

This writes `dist/Blackbird-Setup.exe` (electron-builder, NSIS), plus `latest.yml` and `Blackbird-Setup.exe.blockmap`. Installed apps update themselves from GitHub releases (electron-updater): attach all three files to a release tagged `v<version>`, so the app finds `latest.yml`, downloads the new setup in the background and installs it on quit or from its Restart popup. The app icon is `renderer/icon.png`, drawn from `renderer/icon.svg`.

## Checks

```sh
npm run check   # fast logic checks, no window: handwriting, math, documents, parsers, API loop, key storage
npm run ui      # drives the real app with no AI: lines, selection, zoom, pages, Hand, chat history, AI settings
npm run ui:make # the same for designs: one in a folder, touch-ups, the AI's tools, exports, a small window
npm run ui:select # select several, and the keys for it
npm run ui:plus # the + menu, the Brain page and Notebook together
node check/presets-ui.mjs <folder for pictures> # Add a preset, in English and Thai
npm run ui:more # Calendar types, study plan, recycle bin, search, Settings, Help
npm run ui:study # the tutor, a PDF and a design in one chat, Exercises, Timer, History, notes and Delete my data, with a stand-in for Claude (not on Windows)
npm run ui:brain # the Brain: its folder, the map, exploring, talking, lessons, your notes, quizzes, files and their topics, the shared context (not on Windows)
npm run e2e     # one real Claude Code turn (uses your subscription)
cd cli && npm run check   # the CLI and MCP server: page corners, text positions, writing, tools
```

`npm run ui` uses a throwaway data folder, so it never touches your real handwriting or keys.

## Known limits

- API-key chats keep their full context only while the app is open. After a restart they continue from the earlier messages as plain text, without the earlier tool steps or page images.
- OpenCode's free models are rate-limited. When the limit is hit, the chat shows OpenCode's message, and a turn that goes completely silent stops after 2 minutes.
- Lines saved into the PDF are drawn strokes, not text, so they can't be selected or searched in a PDF reader.

## Built with

[pdf.js](https://mozilla.github.io/pdf.js/) for viewing, [pdf-lib](https://pdf-lib.js.org/) for saving, [Electron](https://www.electronjs.org/), and the LINE Seed Sans TH font (SIL Open Font License 1.1).

## License

[MIT](LICENSE). pdf.js (Apache 2.0), pdf-lib (MIT) and LINE Seed (OFL 1.1) keep their own licenses.
