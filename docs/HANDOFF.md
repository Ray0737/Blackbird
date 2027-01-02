# Blackbird handoff (2027-01-03, updated for v1.4.0)

Written for the next session on Blackbird. Read this first, then `README.md`. Ray may be editing UI components at the same time: check `git status` and `git diff` before touching `renderer/`, and never overwrite his changes.

## Brain presets (2027-01-03, v1.4.0)

- **Split of the work**: the code and the screen are done. Others write the files in `presets/`, and `presets/HANDOFF.md` is their guide. All 24 papers are written and pass the check, but nobody has compared them line by line with the official pages yet: see the table there.
- **Reading**: `src/presets.js`. Every mistake has its line; a file with a mistake is left out of the app and fails `check/presets.check.mjs`. No AI and no network.
- **Adding** (`bb:brainPreset`): makes an ordinary module in the language of the app, with `preset: { id, exam, format }` in its module.json. The AI gets `format`, so quizzes look like the exam. A preset is not added twice. A newer file does not change a module that is already on a map.
- **Language**: Change to Thai / English in the title's menu renames the topics through the normal edit, so progress, links and file contexts stay. Lessons that are already written, and topics the user renamed or added, stay as they are. Switching the app's language does not do it by itself: it changes the user's files.
- **The user's own**: From a file (`bb:presetAdd`) checks a `.md` and copies it to `brain/presets/` in the work folder; the same file name replaces the old one. Its id starts with `my-`. Only `name` is needed there, and one language is enough (`own` in `readPreset`). Mistakes show in the popup, in Thai too: a new error message needs its words in `prefs.js`.
- **Big modules**: `infoOf()` sends untouched lowest topics as names only (`unexploredUnder`) above 60 topics, or five presets would fill the AI's context.
- After adding, chapters start folded (`bb-brain-fold`, which keeps the last 500).

## Export a quiz, Settings Developer (2027-01-02, v1.4.0)

- Ray's choices: export only in Exercises, for quizzes and flashcards, the same look as the app, only multiple choice on the web, GitHub for developers in Settings.
- **The page** (`src/webpage.js`) holds the real `exercises.js`, `study.js` and `style.css`, with a small stand-in for `bb` that keeps runs in localStorage. So a change to the player changes the export too. If `exercises.js` starts to use another import while it plays, add it to the stand-ins there. `webSet()` decides what leaves the PC: add no field without thinking about privacy.
- **GitHub** (`src/github.js`): login from `git credential fill`, asked each time, never saved, logged or sent to the page. `github.json` holds only the login name and the published links. Only the repo `blackbird-quizzes`. Commits carry the no-reply address. Publish has no AI tool, and must not get one.
- **Not tried with the real GitHub yet**: whether the login of Git Credential Manager may turn Pages on. If it may not, the app shows where to do it by hand.
- Checks: `web.check.mjs`, `github.check.mjs`, and `node check/web-ui.mjs <shots dir>` (the app, then the pages in a browser; GitHub is pretend).

## The web and the whole PC, weak topics (2027-01-02, v1.3.0)

- **A PDF keeps its place**: `showChat` does not load the PDF again when the next chat has the same one, and `t.at` (place and zoom) brings any other back while the app is open.
- **Weak topics**: `isWeak()` in brain-rules.js. A red bar at the end of the title on the map, on a folded title when a weak topic is inside, and a count in the row of states. Not a dot: red dots are Review.

- **Description**: "The AI assistant for students" (README, package.json). It was "An AI illustrator" before.
- **Tools** in every chat: `open_page`, `list_folder`, and `read_file` / `find_files` with a full path. Rules are in src/reach.js (check/reach.check.mjs), the popup is `reach()` in app.js, page to text is renderer/page-text.js.
- **Asking**: main answers `{ need }` until the page calls `bb.reachAllow(id)`. **Permission** (`bb-permit`: auto by default, remember, ask) sits with model and effort in one menu (`dropdown(sel, ico, also)` in ui.js); the page tells main with `bb.reachMode`. Auto opens websites, never folders. Remember keeps answers in reach.json, listed in Settings, AI engines; the other two keep them in memory. A yes for a drive or the home folder covers the names in it, not what is below. An address in the user's own message needs no question.
- **Never open**, even after a yes: hidden folders, AppData, Blackbird's own data, Windows, files named like keys or passwords, network shares, and addresses on this PC or the home network (checked again when it connects and after every redirect). Keep it so: a page can try to steer the AI into sending private files out.
- Not done: search on the web, pages that need a sign-in or are drawn by a script, Word files.

## Study plan, recycle bin, search, Settings sections, Help, quizzes like Bluebook (2027-01-02, v1.2.0)

- **Plan types** are `KINDS` in plans.js. The id `school` is now called Assignment and `exam` is School exam, so old plans keep working. The filter is kept in `bb-cal`; types with no plans are not shown.
- **Study plan**: `studyPlan()` in plans.js is the only place that spreads topics. The popup (`studyPop`) and the tool `add_study_plan` both go through `study()` in calendar.js. A study day has `exam: <plan id>`. Days that are done stay when it is made again. The countdown skips study days.
- **Recycle bin**: src/bin.js. main.js copies into it before it deletes; the page calls `bb.binPut` for plans, exercises and Calendar chats. An item leaves the bin only after `putBack` in app.js worked. 30 days. Files of the work folder go to Windows' recycle bin as before, too.
- **Search**: src/search.js, called by `bb:search`. It reads everything each time (see its ponytail note).
- **Settings**: one `<section data-sec>` for each `data-set` button. `openAiSettings(to)` takes the section: gen, ai, notes, move, mcp, m-start, m-ai, m-write, m-study, m-keys; `rules` opens notes at the design rules.
- **Settings spacing**: the description sits 4px under the page title, every part starts 44px down.
- **Calendar chat**: Open chat / Close chat beside Select (`openChat` in calendar.js, kept in `bb-cal-chat`). Ctrl+N, a mention and a chat picked in History open it.
- **Notes at the bottom** (`toast(text, kind)` in ui.js): a filled rectangle with square corners. Dark = `Notification:`, `'warn'` = yellow `Caution:`, `true` = red `Error:`.
- **Brain map**: `letGo()` clears the picked title on Esc, a click beside the titles, or a click on a title.
- **Help**: renderer/help.js. `LIST` = the cards, and their steps are used again in the manual; `MAN` = the manual's topics (rows `m-<topic>` at the end of Settings, all in `data-sec="help"`), with the setup of every AI; `MCP` = Settings, MCP. English and Thai side by side. Change a feature, change its entry there. Setup facts checked 2027-01-02: OpenCode's free models work with no sign-in. The cards open by themselves once, at the first start (`bb-help`); never in the checks, unless `BB_HELP=1`.
- **Written answers**: the key marks first (`isRight`), then `bb:grade` in main.js asks the picked AI once (`askOnce`, no tools, 60 s) with the prompt in src/grade.js. The AI has the last word; no AI or an unreadable reply keeps the key's marks and the page says so. Tested live with Claude Sonnet (7 of 7 as expected, 3.5 s). OpenCode's free model had reached its limit, so that path is not tested for marking.
- **Clock**: `timer()` in exercises.js, for quizzes and flashcards, never starts by itself; a run keeps its time as `ms`.
- **Runs**: `set.runs` holds the last 5 of a quiz and 3 of a set of cards, plus every one with `saved` (`keepRuns` in study.js; `set.best` remembers the best score of those dropped). A quiz run has `given`, `ok`, `why`; a round of cards has `cards: [[id, yes | no | skip]]`. It is saved the moment there is a score and corrected when the AI or Count it as right changes it. Past runs open from the Log tab (every kept run of every set, by day; Select deletes them into the recycle bin as kind `run`), from the clock in the Exercises list and from the result page.
- **Choices** may differ only in quotes, spaces or capitals (12 and "12"); `checkQuiz` refused those before.
- Not tested with a real AI: `add_study_plan`, `ask_where` and `edit_brain` chosen by a model.

## One Notebook: chats own their files (2027-01-02, pushed to main, no version bump)

Make is no longer a tab. This replaces what older notes below say about Files, Make, `tutor.js`, `TUTOR_PROMPT`, `lobby` and where chats are kept.

- **A chat** is `chats/<32 hex>.json`: `{ title, at, engine, sid, files: [{ kind: 'pdf' | 'design', key, name }], on, log }`. `renderer/notebook.js` holds the open ones; `NB.now` is the one on screen and `on` is the file beside it. `docs/<hash>.json` holds only lines, name and path; a design holds no chats. The Calendar's chats stay in `docs/ca1e0da5.json`.
- **Old chats** are copied once by `store.moveChats()` at start, before the window opens (checked in `check/chats.check.mjs`). The originals are left alone and `chats/moved.json` marks it done. If the copy fails half way it starts over without doubles.
- **Opening a file** adds it to the chat on screen. From an empty start page, a file that already has a chat goes on with its newest one. New chat is empty; + over the chat keeps the files. Closing a file takes it out of the chat and deletes nothing.
- **Prompt** (main.js `promptOf`): `CHAT_PROMPT`, then `PROMPT` + `PDF_PROMPT` when there is a PDF and `MAKE_PROMPT` when there is a design, then the notes. With both it must stay under the Windows command line limit (32,767 characters; the check allows 24,000). `MAKE_PROMPT` comes back from `new_design` in the turn that starts the first design.
- **Tools** (src/mcp.js `chatTools(pdf)`): `new_design`, `use_file`, the design tools, study, notes and files always; the PDF tools only with a PDF. A design's picture is `see_page`, a PDF's is `page_image`. They run on the files of the chat the turn belongs to (`chatTool` in app.js), even when another chat is on screen. The first time a turn changes a file, `reveal` brings it up.
- **Notes** stay with the file (PDF hash, design id, or `f11e5c4a` for chats with no file), not with the chat.
- **Delete my data** keeps `chats/`, the Calendar's chats, and the name and path of the PDFs they work with. Designs go.
- **One file on screen at a time** (Ray tried side by side and did not want it): `#items` (in `#tabbar`, the only bar over the page: with the buttons, `#fileBtns`, right after the open file's name; make.js fills `#mkTools`) or Ctrl+Tab goes between them, and `c.on` is the one shown. `#docPane` is a grid; `#makeMain` lies over `#docBody`.
- The Chat, Lines and Edit switch is icons only, with the name on hover.
- **Add a file** (`addFile()` in app.js, `work.take()`): moves, never copies, the user's file into the work folder. On another drive it copies, then deletes; if the delete fails nothing is moved.
- **Shortcuts** read `keyOf(e)` (ui.js), not `e.key`: with a Thai layout on, Ctrl+S has the key ห.
- **Sidebar**: two sections, Notebook files (`#openList`, only what the chat on screen has open; recent PDFs and designs are in `#earlier`, a popup behind the clock button `#recent`) and Work folder.
- **Start page**: no buttons in the box; + opens files, and `home.note` is the line under it.
- **Saves** wait 300 ms; `pagehide` writes what is still waiting.
- **Not done:** a run with a real model, Windows, and letting the AI open a PDF from the work folder by itself.

## Brain (2027-01-02, on a branch, no version bump)

Ray asked for a second brain in its own tab. The first version (suggested topics to tick, a lesson written on opening) was not what he wanted. It is now **a map like his Coder site's Roadmap page**: he types a title, clicks it, and picks Talk with AI or Explore more.

- **Folder first**: the first page has a label on every box and shows what will be made. Nothing is written before Create my Brain (`brain.home()`, `brain.use()`, `bb:brainUse`). Chosen folders are kept in `brain.json` in the app's data; a folder that has modules already counts as chosen. The chosen folder is the work folder.
- **Files**: `brain/<module>/module.json` (the topics, their state, and `up` = the topic each grew out of), `NN Title.md` (a lesson, only when asked for) and `NN Title.notes.md` (his own notes). `src/brain.js` is the only writer and every path goes through `work.pathOf`. A `.md` he puts in a module's folder becomes a topic. Removing a topic takes the ones under it too, and moves files to the recycle bin.
- **States** (`renderer/brain-rules.js`, pure): Unexplored, Exploring (talked about or opened), Known (a quiz of 3 or more questions with 80% right, or ticked by hand), Review (3, 7, 14, 30, 60 days after that). The AI has no tool that marks a topic.
- **Screen**: `renderer/brain.js`. `at.chat` = a chat is open beside the map, `at.page` = a lesson in place of the map, `brain.wide` = the map alone. Its chats are a second notebook, `BN` in app.js, saved in `chats/` with `brain: { m, t }`; `brainTool` runs their tools.
- **Suggestions** (`suggest_links`, `links` in module.json, `.bsug`): topics of other subjects, such as Trigonometry (Math) under Simple harmonic motion, as a faded branch. Nothing is added until he picks Explore it (`sugMenu`); then the branch leads to the topic in its own subject. Explore more suggests them too.
- **Write with AI** on the Handoff page runs in a chat of its own, out of sight, with `brain: { m: FILES, t: null }`.
- **Files** (`filesHTML` in context.js): a folder tree on the left (`.ftree`, the same lines as What it makes), the picked entry on the right with its topics and what the AI knows, in a box to edit. One screen, no second page.
- **Lines on the map** are drawn by `lines()` from where the rings and dots are (`treeOf` for the topics, `.btree`; files in `.blinks`), not with CSS borders, so every end meets its dot. `check/brain-ui.mjs` tests each joint.
- **Full screen** (`big` in brain.js, `body.bigmap`): the map over the whole window with no sidebar or title. Everything on it works the same, and the chat opens beside it. Esc or the same button leaves, and so does going anywhere else.
- **The plus** (`plus`, `grow`, `growAdd` in brain.js): beside a topic he points at it adds one under it; at the end of a part's line (`.btip`) it adds to that part. He types, Enter adds and the box stays for the next one; the spark button asks the AI instead (Explore more).
- **Explore more** runs in the topic's own chat, out of sight (`runs`). `add_topics` puts topics on the map at once. When the AI added nothing, or no AI is set up, that chat opens to show why.
- **Prompt and tools**: `BRAIN_PROMPT` (main.js) and `BRAIN_TOOLS` (src/mcp.js). Notebook and Calendar chats have `brain_info`, `add_to_brain` and `edit_brain` (rename, move, remove; `edit` in brain.js, `editModule` in brain-rules.js). Removing always asks him first. A rename also changes the names in other subjects' branches and in the files' contexts.
- **Lessons** (`renderer/lesson.js`): Markdown with callouts, folds and math.
- **The same page for every AI** (`src/context.js`, `notesOf` in main.js): `brain/HANDOFF.md` has three parts, Working on, Decided and Next; other text in it is kept. `brain/context/<file>.md` is the context of one file, with its key, the topics it is about and who wrote last in the front matter. Every chat's system prompt gets the handoff, `<app_now>` (Calendar, Exercises, map, made fresh by `nowPage`), its own file's context and one line for each other file; `read_context` gives the rest. Without a brain folder the handoff and the notes live only in the app's data; with one, the files win.
- **Files on the map**: `FILES` in brain.js is a module that is made up from the contexts. `lines()` draws which topics a file is about; the link mode changes them, and `save_notes` can too, but only with topics that are on the map (`checkPlaces`).
- **Tabs**: Map, Handoff and Files (`renderer/context.js`), which took the place of the progress notes. Laid out by the UI repository article on c0der.vercel.app: the title with the tabs as plain words under it, one column of 820px in the middle, and like Settings: a short name, a few words, then the box, with space between the parts and no cards. Keep the names and hints to a few words. Boxes are filled, at least 3 lines tall, and grow. On the first page each line of the last box is a title. About you stays in Settings.
- **Exercises** (`renderer/exercises.js`, he asked for the look of Claude Code desktop): what is due in a box, then one line for each set under To do and Done, with All, Quizzes and Flashcards as tabs. A quiz (`exam`) follows College Board's Bluebook: one question at a time, bookmark, cross out, map of questions, a page to check your work, then every question down one page, marked. Its result is saved at once, or after the AI has marked the written answers, or when he leaves it if one can still be counted as right (`settle`; `settle.busy` while the AI reads). Flashcards stay one at a time in one filled box. In a chat it has a thin border.
- **Coder is gone** on Ray's word: no import and no links to the site.
- **Not done:** a run with a real model, and Windows.

## Where things are

- **Repo:** https://github.com/Ray0737/Blackbird. Local branch `master`; push with `git push origin HEAD:main`.
- **Pushed:** `5413264` = **v1.0.6** (Settings page, themes, Thai, the engine fix), tagged and released on GitHub with all three files.
- **v1.0.7** (2026-12-25): tagged; Ray uploads Blackbird-Setup.exe, latest.yml and the .blockmap to the GitHub release by hand. Holds everything below: Make, folder tree + @ mention, find_files/read_file, export popup, stacked pages, rules and engines in Settings (Claude API now sits above OpenAI-style on the right; left = found on this PC).
- **Version:** **1.4.0** (2027-01-03: Brain presets for TGAT, TPAT and A-Level, your own presets, quizzes as a web page, GitHub Pages in Settings, Developer). **1.3.0** (2027-01-02: the AI opens web pages and reads files on the PC, Permission, one menu for model, effort and permission, weak topics on the map). **1.2.1** (2027-01-02: Settings spacing, notes that say Notification / Caution / Error, the Calendar chat closes, a picked title on the map lets go). **1.2.0** (2027-01-02: one Notebook, the Brain map, study plans, recycle bin, search, Help, quizzes marked by the AI, the Log). 1.1.0 was the Claude desktop look, Calendar, pictures in chat, export and import. Do not bump it or move a tag without asking Ray. Ray makes releases by hand: there is no `gh` CLI.
- **After v1.0.6 (pushed, no new version or tag):** features A, B+D, E and F below, a GitHub-style drop box, and Ray's UI edits: the theme picker is gone, so Settings is Language plus AI engines.
- **Website:** a separate repo, `Website - Coder/`, deployed by Vercel to learnc0de.vercel.app. Its Blackbird page is `solution/blackbird.html` + `blackbird.css`, last commit `f78b950`. Its `hand.js` is an older copy that has drifted from the app's: it does not get engine fixes by itself.

## What the app is

Electron app: a chat (Claude Code, OpenCode, or an API key) fills an open PDF in the user's own handwriting.

- `main.js`: the window, files, AI turns (`PROMPT` = the system prompt), the localhost MCP endpoint, auto-update.
- `src/doc.js`: the only place lines change, for both the AI and the mouse. It checks every value, and records undo (100 steps; a batch is one step).
- `src/mcp.js`: the AI's document tools (`doc_info`, `page_text`, `page_image`, `write_line`, `edit_line`, `delete_line`, `draw`). The renderer runs them on the open tab (`TOOLS` in `renderer/app.js`).
- `renderer/hand.js`: the handwriting engine. `layout(text, glyphs, opts)` gives `{ strokes, width, height, missing }`. The app, its export and the CLI all use it.
- `cli/blackbird-cli.mjs`: the same engine without the window, plus a stdio MCP server. Tools: `handwriting_status`, `pdf_info`, `pdf_text`, `pdf_image`, `pdf_list`, `pdf_write`, `handwriting_svg`. It ships inside the installer.

The layout is Claude desktop style (since 2027-01-01; older notes below describe the VS Code layout it replaced):
- One sidebar (`#nav`): New chat, Notebook (called Files until 2027-01-02; the code still says `files`, and so do older notes), Calendar, Exercises, Timer, History, then Notebook files and the work folder, with Settings at the bottom. Ctrl+B folds it to icons. My handwriting is a page with no row here: open it from Settings, Start with or Ctrl+3.
- Chat in the middle (`#right`), switching between Chat and Lines (Edit for a design).
  The switch is hidden until the PDF has a line; + in the message box adds one by hand.
- A row in Lines is only the words and the page. Page, size, spacing, ink, duplicate and delete are in the bar over the page (`#lctx`, `lineTools()` in app.js), for every picked line at once. It is not redrawn while you type in it.
- Move to another PC (`src/backup.js`, Settings, Your data): one JSON with a fixed list of file names. Import leaves chat history out (Ray's choice) and keeps the chats already on the PC. A new data file must be added to `JSONS` there, or it stays behind.
- **Talk with AI opens in Notebook** (Ray, 2027-01-02): it is still a Brain chat (`BN`), shown in the Notebook view while `guest` in app.js holds its id. Only a lesson, or an Explore more that added nothing, has its chat beside it in the Brain. A new chat has "Teach me <topic>" in its box already (`teach` in brain.js), not sent.
- The + menu is one list, `adds()` in app.js, for all three kinds of chat. Plan tools are in every chat (`PLANS` in src/mcp.js) and always run in `planner.tool`; `exercises` and `past_chats` run in `SPACE` in app.js. `@plan`, `@topic`, `@exercise` and `@chat` are explained to the AI in `LINKS` (main.js). A module folds on the map (`folds`, kept) and in the sidebar (`openSide`, until the app closes). Check: `node check/plus-ui.mjs`, also on Windows.
- **Where a plan goes** (Ray, 2027-01-02): a plan with several steps is written in the chat first, then the AI calls `ask_where` and chat.js shows Calendar, Brain, both, Not now under the reply (`WHERE`). The rule is in `LINKS` (main.js). An event with a day is added at once.
- Select (`selecting()` in ui.js) is shared by the Calendar, Exercises, History and the Brain map: a row needs `data-sel` = its id, the page draws `SELECT` where the button goes. Only visible rows can be chosen. Check: `node check/select-ui.mjs`, also on Windows.
- Calendar (`renderer/calendar.js`, days and checks in `renderer/plans.js`): plans change only through `put` and `drop`, saved to `plans.json` on every change. A plan's `kind` gives its colour (`KINDS` in plans.js). Its checklist is its `tasks` (`{ text, done }`); `edit_plan` replaces the whole list. Its chat has the fixed key `PLAN_KEY`, its own prompt and `PLAN_TOOLS`, and is in the page only while the Calendar shows. Its day and time popups are our own (`popup()` in ui.js). Not done: reminders (nothing pops up when a plan is due).
- Replies are drawn by `renderer/md.js` (own small markdown, checked in `check/md.check.mjs`): tables, nested lists, tasks, quotes, lines, code, links. Everything is escaped; only http(s) links are clickable and open through `bb:openLink`. Not done: LaTeX math.
- Settings, AI engines: the left column lists every engine and whether it is ready; the right one holds the keys.
- Pictures in any chat (chat.js `addPics`): shrunk to 1568 px JPEG in the page, sent as `images`; only a small copy stays in the chat's log. Claude Code and the API engines get them as content blocks, OpenCode as `--file` (never run for real). After a restart an API chat remembers the words, not the pictures.
- The pixel bird on the start page and in empty chats is `renderer/bird.js`. It hops when clicked and flaps while files are dragged in.
- The document on the right (`#docPane`), one bar on top with the chat's files and, next to the open one, Present and Export (a white one is in the page bar); the sidebar's Notebook files list switches and closes files too. On Windows there is no title bar: `--win` in `style.css` keeps room for the window buttons.
- The look follows the "UI repository" article on c0der.vercel.app. Nothing in the app is bold; `make.css` is the user's own slides and keeps bold.

## Tutor and chat-first pages (2027-01-01, after v1.1.0, no version bump)

- **Layouts** (`shape()` in app.js): `body.solo` = a chat with the whole window (no file on screen, or a design with no pages); `body.wide` = a view with no chat (Exercises, Timer, History). A chat made with `home` shows its start page while it is empty and solo.
- **Prompts** (main.js): tools `make_quiz` and `make_cards` check every value in `study.js`, and answer with an error the AI can fix.
- **After an explanation** chat.js shows the `next()` links (a reply of 160+ characters with nothing written or made).
- **Quiz result**: goes to the AI with the next message, unseen (`c.note`, `NB.tell`). Missed questions go to the set `missed` and to "## Weak topics" in the notes; knowing a missed card twice takes its topic out again.
- **Notes**: about you in Settings, Notes and rules; the handoff and the context of each file in Brain, Handoff and Files. `save_notes` in every chat, 4000 characters each (the Windows command line holds 32,767). What a chat needs is in its system prompt on every turn; `read_context` is for the other files.
- **Designs**: `set_design` takes `format` (only with no pages), `preset` and `save_as`. By hand: `o.hand`.
- **Timer**: the page counts, main.js holds the alarm and watches for you leaving (`powerMonitor` idle time, or the window not in front). Settings in `bb-timer`.
- **Delete my data**: `wipeData` in backup.js. A new data file is deleted only if it is listed there.
- **Folding**: `.sec[data-sec]` with `foldBtn()` in its h2 (ui.js), remembered in `bb-shut`.
- **Checks**: `npm run ui:study` with `check/fake-claude.mjs`, which talks to the real MCP server. On Linux `npm run ui` skips saving API keys.
- **Not done**: a run with a real model, and anything on Windows (the notifications above all).

## Done (pushed)

- **Bundled CLI/MCP.** AI settings has a Copy button that gives one `claude mcp add` line (IPC `bb:mcpCommand`). It runs the CLI with `ELECTRON_RUN_AS_NODE=1`.
- **Auto-update.** electron-updater, publishing to GitHub. The popup is `#upd`. Test hook: `BB_UPDATE_URL`.
  - Every release must attach **`Blackbird-Setup.exe`, `latest.yml` and `Blackbird-Setup.exe.blockmap`**, tagged `v<version>`.
- **CLI `pdf_image`.** Uses `@napi-rs/canvas` **0.1.100**: pdfjs 4.10 crashes with canvas 1.x. Verified with real `claude -p` on an image-only PDF and from the packaged app.

## Engine fix (done, in v1.0.6)

Files: `renderer/hand.js`, `check/hand.check.mjs`, `main.js` (`PROMPT`), `cli/blackbird-cli.mjs`.

1. **No back-to-back repeats.** Each letter used to pick its version by a hash of its position alone, so with 3 or more versions the same version often came twice in a row.
   - Now `pickV` remembers the last version per letter inside one `layout()` call and steps to the next one.
   - Test: "versions + times" in `check/hand.check.mjs`. It fails on the old engine.
2. **× for the letter x.** An `x`/`X` between two digits ("12 x 3", "2x10^3") is drawn as the user's `×`, only if they drew one. `2x + 1` keeps the letter.
   - The app's `PROMPT` and the CLI's `pdf_write` description now also say never to type the letter x for times.
3. **Ray's real handwriting** (`%APPDATA%/blackbird/handwriting.json`) has **1 version for 332 letters**, and its style has **`messy: 0`**. At messy 0 every copy is identical by design, so feature E shows nothing until the messy slider in Hand is raised (1 is the default).

## Done after v1.0.6 (pushed, version still 1.0.6)

Ray picked E, B, D, A and F, and not C. All of it goes through the existing paths: tools in `src/mcp.js` + `TOOLS` in `renderer/app.js` + the CLI, stored changes through `src/doc.js`.

### E. More natural writing
- `hand.js` `draw()`: each copy bends with two smooth sine waves across the cell, seeded by `hash(k)`, amplitude `BEND` (0.016 cells) × `st.messy`. Marks share the base letter's bend. Join anchors bend too, so connectors still meet.
- Check "natural ok": a straight 3-point stroke gets bent at messy 1, stays exact at messy 0, and two identical calls match. It fails on the old engine.
- Not done: baseline drift along a line. The website's `Website - Coder/hand.js` copy has not been updated.

### B + D. Marks and drawings: one `draw` tool
- Ruling: **one tool, not two** (`draw_mark` + `draw`). A mark is just a shape: `{ mark: 'circle'|'tick'|'cross'|'underline' }` fills the box. The arrow mark became `{ line: [...], arrow: true }`. There is no `axes` shape: axes are two arrow lines plus `text` labels, which the tool description and PROMPT explain.
- Storage: a line `{ id, kind: 'draw', page, x, y, w, h, shapes, size (pen, default 16), color, by }`. `doc.draw()` checks it; `edit` accepts `h` and `shapes`; text on a drawing is refused.
- `hand.js`: `checkShapes(shapes)` (the one validator, used by doc.js and the CLI) and `sketch(shapes, w, h, glyphs, { seed, size, join, style })`, which returns the same shape as `layout()`. Shapes are in 0..1 of the box (-0.5..1.5 allowed): `mark`, `line` (+`arrow`), `poly`, `oval`, `dot`, `text` (+`x`, `y`, `size`).
  - Lines bow and wave slightly; ovals start anywhere, drift and do not close exactly.
  - Everything is seeded by the line id, so it redraws the same, also in the export.
- App: `strokesOf(n)` in `app.js` serves on-screen, `page_image` and export for both kinds. `copyOf()` duplicates either kind (Ctrl+D, Lines). Lines shows "Drawing: circle" rows with size and ink only. Double-click edit skips drawings. Drag-scaling scales `h` too.
- CLI: a `pdf_write` note with `w`, `h`, `shapes` instead of `text` is a drawing; it is seeded by page:x:y. The tool text comes from `DRAW` in `src/mcp.js`.
- PROMPT: multiple choice and tick boxes use draw marks; graphs use arrow-line axes with unit labels, dots and a poly; check with page_image afterwards.

### A. Open a whole folder
- IPC `bb:openFolder` in `main.js`: `pdfsIn(dir)` returns the PDFs directly in the folder, in name order, numbers sorted naturally, capped at 50. They go through `readPdf`, so each joins the recent list.
- UI: a folder button `#openDir` next to + in the Files header, and an "Open a folder" link `#openDir2` under "Open a PDF" on the start page. Both have Thai words in `prefs.js`. Ray may want to move them.
- Test hook: `BB_OPEN=<folder>` opens every PDF in it.
- Not done: no notice when a folder has more than 50.

### Drop box (start page, Chat and Lines; replaced by the chat start page, see the next section but one)
- Start page: one bordered box with a page icon, "Drop PDFs or a folder here", then "Or choose a PDF or open a folder" and Ctrl+O.
- Chat and Lines with no PDF show the same words, small and plain, with no border until files are dragged over.
- Drop works anywhere on the window. `preload.cjs` gives `bb.pathOf(file)` through `webUtils.getPathForFile`, and IPC `bb:openPaths` opens PDFs and folders (via `pdfsIn`), skips everything else, and caps at 50.
- Not tested: a real drag from Explorer, which Playwright cannot do. `openPaths` was tested directly.

### F. Batch
- CLI tool and command `pdf_list({ folder })` / `list <folder>`. It returns `{ name, path, pages, hasText }` per PDF (text checked on page 1), the first 200.
- Not done: in-app "do all open PDFs". The AI turn sees one tab. Ask Ray if he wants it.

### C. Handwriting from a photo (not picked; plan kept)
- Print a grid sheet with corner markers, then photograph it.
- Straighten the photo, cut each box out, keep the dark ink, trace it to a skeleton, then review before saving.
- Do it in the renderer with canvas. Ask Ray about the sheet layout first.

### Checked
- `npm run check`: 8 ok, including "natural ok", "drawings ok" and "doc drawings ok".
- `cli`: "blackbird-cli ok", with drawings, refusals and `pdf_list` order (a2, b9, b10; a subfolder is ignored).
- `npm run ui`: ui ok.
- A throwaway Electron run opened a folder of 3 PDFs as 3 tabs in order, then:
  - called `draw` for a circle mark, a graph, a tick and a cross;
  - checked that a bad mark is refused and that the export got bigger;
  - checked that the Lines rows list the drawings and that a duplicate works.
  - The `page_image` picture looked right.

## Make, second version: a canvas for the AI (2026-12-24, pushed to main, version still 1.0.6)

Ray asked for "a canva but for AI": designs by his rules from a clean start, preset colours, font sizes and pictures per work, a work folder with output like VS Code, a look like Claude Desktop, and light touch-ups by hand.

- **Flow:** `renderer/make.js`. Home (three cards) -> setup (what it is for, look, opening layout) -> editor. "+ Page" shows the same choice for one page. The look shows presets only; colours, font and sizes open with Customise.
- **Free pages:** `{ layout: 'free', bg, els: [...] }`, kinds text, rect, oval, line, image, draw. `renderer/make-free.js` holds the checks (`checkEl`, `checkFree`), `freeHTML`, the 12 opening layouts (`STARTS`), text styles and fonts. Still data, never AI HTML. Colours are theme names or hex. `ph: true` marks sample words, which are never exported; `g` groups elements. The old fixed-layout pages below still open and edit.
- **By hand:** `renderer/make-canvas.js`: pick, drag with snapping, resize, turn, type, the bar (`.ctx`), photo touch-up, copy and paste.
- **Work folder:** `src/work.js`: `<name>.blackbird.json`, `rules.md`, `images/`, `output/`. Paths cannot leave the folder. It watches the folder and also checks again when the window gets focus. Designs in a folder save picture names, not data; their chats are in `userData/design-chats`. Test hook: `BB_WORK=<folder>`.
- **AI tools:** design_info (with the rules), add_page, edit_page, delete_page, move_page, set_design, page_image, list_images, see_image, export_design. Adds and edits answer `problems` (runs off the page, overlaps, sample words left).
- **Text sizes** are bigger than the first version (slides: title 84, body 30) because they are full-size pixels on a 1920 page. Change `make-free.js` if Ray wants them smaller.
- **Small windows:** under 1000 px the file list folds away when a design opens. The bar and page list follow the middle's own width (`@container` in `style.css`).
- **Also fixed:** folding the sidebar moved the other columns into its place and broke the layout.
- **Checked on Linux only:** `npm run check` (agent.check fails there with or without this work: it expects Windows paths), `npm run ui:make`, and a stand-in for Claude Code that drove the real tool server. `npm run ui` stops at saving an AI key on Linux, also before this work.
- **Not done:** no run with a real AI model yet, and none on Windows. Do both before a release.

## Make, first version (fixed layouts, still supported)
Second activity button (between Files and Hand). Slides 1920×1080, poster 1240×1754 (A4), post 1080×1080, story 1080×1920.
- Pages are data, never AI HTML: `renderer/make-layouts.js` has FORMATS, PALETTES (sub4 default, main, sub1, sub2, sub3), 9 LAYOUTS with field limits, `checkPage` (plain errors, word cap per format) and `pageHTML` (full px size, `--u` = short side / 1080, `*word*` = accent, x between digits = ×).
- `src/design.js`: add, edit, remove, move, copy, set, undo/redo (100). `check/make.check.mjs` covers it.
- AI: a chat started from Make sends `kind: 'design'`, so main.js uses `MAKE_PROMPT` and only `DESIGN_TOOLS` (design_info, add_page, edit_page, delete_page, move_page, set_design, page_image) for that key. Every add/edit answers `fits: false` if text runs off the page.
- Export: main.js draws pages in a hidden offscreen window (`renderer/make-print.html`, no scripts). Windows display scaling shrinks that window, so it zooms to the real size and resizes the capture. PDF via printToPDF, PNG one file per page (`name-1.png`...).
- Saved in `userData/designs/<32 hex>.json`.
- Customising (Ray asked 12-24): design `theme` = paper, ink, accent, dots (1–6), size (0.7–1.5), hex only (`checkTheme`), set from a preset or freely (palette becomes 'custom'). Your own presets in localStorage `bb-make-presets` (max 20). Style panel under the bar. Page `look` = align center|left, place middle|top|bottom, bg paper|ink|accent, flip, size (`checkLook`); controls under the page; the AI is told to vary looks so decks don't look stamped. Old designs with only `palette` still load.
- Checked: npm run check 9 ok, ui ok, cli ok; a scratch e2e (start screen, empty design, tool calls, typing + undo, PDF 2 pages at 810×810 pt, 2 PNGs, all 4 formats screenshotted); one real Claude Code run made 3 slides in 24 s with no page errors.
- Not done: the fits check rarely fires because the word caps catch long text first.

## Checks (run before saying anything works)

- `npm run ui:make -- <shots dir>`: Make end to end, no AI, with a throwaway folder.
- `npm run ui:study -- <shots dir>`: tutor, Exercises, Timer, History, notes, Delete my data (Linux and macOS).
- `npm run ui:brain -- <shots dir>`: the Brain end to end (Linux and macOS). `SHOT_SCALE=2` makes sharp pictures.
- `npm run check`: 16 unit checks (agent.check needs Windows), each prints `ok` (`hand.check.mjs` prints several lines).
- `npm run ui -- <shots dir>`: Playwright Electron run with a throwaway `BB_DATA` folder. It is sometimes flaky ("box select missed"); rerun it once.
- `cd cli && npm run check` prints `blackbird-cli ok`.
- Real AI test: `claude -p "<task>" --strict-mcp-config --mcp-config <cfg.json> --tools "" --allowedTools mcp__blackbird --model sonnet`, with a config that runs `node cli/blackbird-cli.mjs mcp`. Make test PDFs with pdf-lib in a temp folder. An image-only "scan" is a `pdfImage` PNG embedded in a new PDF.
- Build: `npx electron-builder --win nsis --publish never -c.directories.output=<folder outside Documents>`. The default `dist/` fails with EBUSY on `dist/win-unpacked.tmp`.

## Ray's UI rules

**Fonts and text**
- LINE Seed font. Minimal, small fonts. Nothing bold in the app, titles included (bold only inside the user's own slides).
- Title and subtitle sit tight together; put space between groups instead.
- No eyebrow labels: no small label above a heading.

**Shapes and lines**
- Plain looks: thin 1px lines and spacing rather than filled grey boxes.
- No pills, and no bubble borders or focus rings on inputs (use an underline).
- Curves are allowed.

**Behaviour**
- Hover changes colour or background, nothing else. Warnings are red.
- Use the app's own popups (`dialog.pop`), never the browser's native dialogs.

Ray works by screenshot: change something, take a Playwright screenshot, show it, adjust. Ask before deciding where a new button goes.

## Do not

- Commit `REA/` (it is gitignored). It holds a third party's copyrighted page, the repo is public, and none of its code may be copied.
- Commit secrets. API keys live only in Electron `safeStorage` (`userData/ai.json`) and never go to the renderer. Scan the diff before every push.
- Use real user data in tests or recordings: use `BB_DATA=<temp dir>`. Reading Ray's handwriting file to check output is fine; changing it is not.
- Edit files with Git Bash `sed -i` (it breaks CRLF files) or Python's default encoding (cp874 on this PC): open with `encoding='utf-8', newline=''` and keep each file's line endings.
- Build anything that forges signatures or official documents (see the Fair use terms on the website).
- Commit or push without Ray asking.

## Look panel + icons (12-24, after 3a67256)
- New designs start plain (#ffffff / #111111, accent #6b6b6b, one dot), palette 'custom', no preset highlighted. Colour controls always open (no Customise toggle).
- Look grid: Colours (Background, Text, Accent, Dots as balls), Text (font, all text, sizes), Presets (built-in + yours, Save as preset).
- `theme.backs`: up to 5 more backgrounds, named back1..back5 (unset = paper). Usable as page look bg, free-page bg and element colours; AI tools and prompt know them.
- Icons are Phosphor regular (MIT), same as the Coder site: `<symbol>`s in index.html with viewBox 256, `.i` is filled. Paths were taken from BakIm's installed @phosphor-icons/react; ids unchanged.

- No built-in presets any more (Ray 12-24): Sub 4 / Main / Sub 1-3 are gone from the app and from the AI (`set_design` has no palette). `PALETTES` stays only so old files saved with a palette name open with their colours. Presets = only the user's own (localStorage `bb-make-presets`).
- Colour popup `renderer/colour-pick.js` (own, no native dialog): hex box (applies as you type, Enter closes), colour square + hue bar (drag previews on the circle, letting go commits), this design's colours, 24 defaults; Escape or a click outside closes. Opens from every circle in Colours; the Hex row edits the picked circle too.
- Setup page is up to 1180 px wide with more space between rows. The Make ResizeObserver works on the next frame (it looped and showed "ResizeObserver loop completed..." as a red toast).
- Setup page: header = title + size line, post/story choice on the right, a 3-row box to type in, note + buttons in one row. Look = three parts split by lines (Colours, Text, Presets); short pairs side by side (Text | Accent, Font | All text, Yours | Save), stacked under 640 px (container query).
- Several text and accent colours: `theme.inks` (ink2-ink5) and `theme.accents` (accent2-accent5), up to 4 each, like backs; unset ones fall back to ink / accent. In the element colour picker and known to the AI.
- Three cards opening: heading top left, three columns with a two-colour icon (bulb, puzzle, trophy; ink + accent) over a centred title and text, no boxes; on tall and square pages the icon sits left of the words. Each card keeps an invisible holder rect (`card{n}`) so it drags as one.
- Tall pages (story, poster) are taller than the screen: drawPages zooms by min(width, height) fit and shot() captures just the page rect, so page_image and PNG export are no longer stretched.

## Make: same parts as Files and Hand (2026-12-24, after 2373baa)

- **Edit panel:** the look controls (Colours, Text, Presets) moved from above the page into the right panel, beside Chat (`#makeEdit`, `setPanel('edit')`, Ctrl+2). They used to push the page away and block scrolling. The "Edit" button by the design's name opens the same panel. `paintPanel` and `looks()` in `make.js`; the setup page uses the same rows.
- **Same places as the other two:** Export (`#mkExport`, PDF or PNG images) at the top right, 26 px `.btn`, undo / page / zoom in the floating bar at the bottom right (`#mzoom`, Ctrl +, -, 0). Page up, down, copy and delete sit in the bar over the page (`pageTools`).
- **Setup and Add a page:** a title bar that stays while you scroll (`.gbar.mgbar`, from Hand) with Back, the title, "Start by hand" or "Add empty", and "Make it".
- **Remove and reset:** the colour popup has Reset and Remove (Delete key on a circle too). `dropColour` in `design.js` moves what used the colour to the first one, in one undo step. Each group and each size has its own reset.
- **Opening layouts:** 5 more from Ray's reference PDFs and pictures: One word, Dark photo, Text grid, Photo grid, Three lists. `MAKE_PROMPT` has a grid and page-rhythm part from the same references.
- **Icons:** Make = palette, design files = layout (`i-design`), Edit = note-pencil (`i-edit`).
- **File list:** folded by a narrow window, it opens again when the window is wide; folded by hand, it stays folded.
- **How Ray builds slides** (measured on the 43 pages of the DebtWise and Samsung decks, at 1920 px): side margin 108; plain pages have a 40 bold header at the top left, bold 40 to 80 for names and numbers, 23 to 33 for text; full-colour and photo pages use light 107 to 167 words with a 30 line under them. Two full colours (blue, red) take turns with black-darkened photos. c0der: label in column 1 of 4, items in the other 3, tall dark photos with the name at the bottom left.
- **9 more layouts from that:** Big number, Icon and word, Ruled rows, Number card, Two halves, Numbered list, Label and columns, Circles by size, Two photos. Gallery is now tall dark photos with names. Wide pages use the 108 margin, boxes have square corners, and photo shades are black, not the text colour. `MAKE_PROMPT` says when to use which.
- **References:** template.systems on Instagram needs a login; its own site gives product names only, so its grids come from the two pictures Ray sent. Of the Drive file (Eleven Labs deck) only the cover opened.
- **Still not done:** a run with a real AI model, and one on Windows.
- Reference files: the AI has find_files (by part of a name, deeper walk, 50 hits) and read_file (text only, 200k chars, path as pasted: absolute, relative, quoted, \\ or /, or starting with the folder's own name). Both stay inside the work folder, so opening the big Coding folder reaches every project. Pictures point to see_image.
- Design list shows a format icon (Phosphor presentation / image-square / device-mobile / article) instead of the ratio box; deleting a design uses ask() like clearing the handwriting (filled red button).
- Folder tree (ui.js treeHTML/toggleDir/mentionIn), the same in Files (#wtree) and Make: one shared work folder, folders start folded and open on click with no depth limit (work.list(open)), @ on a row puts @path / @"path" in that view's chat. In Files a PDF opens as a tab and a design opens in Make; the Files folder button now opens the work folder (bb.openFolder is gone; dropping a folder still opens its PDFs). The PDF chat also has find_files/read_file.
- Export popup (ui.js exportPop) in Files and Make: type (Make: PDF/PNG), pages (all, this one, some like 1-3, 5 via make-layouts pageList), and where (output in the work folder, or pick a place). PNG files are named by their real page number.
- Make view shows every page one under another (32 px apart); the current page is the editable .frame, the others .pframe pictures. Scrolling never picks a page: until one is clicked (cur.live) every page is a picture and the edit tools stay hidden; clicking the space around the pages puts them away again. Design rules live in Settings (#rulesT, like Claude's Instructions box, saved 600 ms after typing); rules.md in the folder list opens Settings there (no Your rules link in the side bar). Paragraph boxes (rules, Make's brief, a line's text) share one filled rounded style. Make icon: Phosphor paint brush.

## v1.0.8 (2026-12-25, tagged; Ray uploads the release by hand)

- **Export popup** (`exportPop` in ui.js): a small Settings-style list, one dropdown per row (File type, Pages, Save to), Cancel + Export. "Some pages" opens a Which pages row.
- **Canvas** (make-canvas.js): several picked or a group = one `.sb.grp` box with 8 handles (`resizeAll`: corners scale all and text size, sides stretch). Resizing snaps the pulled edge (`lines()`, `edge()`), Ctrl skips snapping. Moving also snaps to the middle between the nearest neighbours (equal gaps, pink marks `.guide.gap`). Position popup (`pop === 'pos'`): `lineUp(a)` and `spread(ax)` work on units (a group or one element); one unit lines up on the page. `lock: true` (in BOX of make-free.js) = picked but not dragged, no handles, arrows and Delete do nothing.
- **Present** (make.js `present()`): `.show` overlay, requestFullscreen, arrows/space/click/Home/End, Esc or leaving full screen closes and keeps the page you got to. F5 when focus is in Make.
- Lines' "Drawing: …" row now has Thai (RX in prefs.js).

## Gemini API (2026-12-26, no version bump)

- Its own engine `gemini` with its own key (`#kG` in Settings, under Claude API), models in `GEMINI` (src/api.js). It runs through the OpenAI-style loop at Google's OpenAI address.
- Free limits are per project and only shown in AI Studio. Reported by others in Dec 2026: Flash-Lite about 15 a minute and 500 a day, the rest 5 a minute and 20 a day. One tool step = one request, so Flash-Lite is first.
- `runApi` waits out a 429 that says when to retry (up to 65 s, 3 times per step, item kind `wait`, never saved in the log); the daily limit fails at once with its own message.
- Tool calls go back to Gemini exactly as they came: `extra_content` holds the thought signature it requires.
- Not done: a run with a real Gemini key.

## Building on this PC

- If `npm run dist` stops with `EBUSY ... win-unpacked.tmp`, a program watching this folder (most likely VS Code) holds the file. Build outside the workspace: `npx electron-builder --win nsis --publish never --config.directories.output=<a folder in %TEMP%>`.
- The UI checks open real windows: a mouse moving over them can make a hover check fail. Run it again before looking for a bug.

## Open items

- Ray's handwriting has messy 0: suggest raising it so E shows.
- OpenCode's live tool flow has never been tested with a real model.
- The Claude Desktop steps on the website were written from memory, not checked in the app.
