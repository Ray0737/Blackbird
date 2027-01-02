# How to make a Brain preset

For anyone, person or AI, who writes the preset files. You only write Markdown. The code that reads it and the screen in the app are done: put a file in this folder and it shows up in Blackbird, in Brain, Add a preset.

## What a preset is

A ready map of one exam or subject. The student picks it once, and every topic is on their Brain map as Unexplored. From there the app does the rest: the AI teaches a topic, a quiz with at least 80% right makes it Known, and weak topics get a red bar.

So a preset is only the list of topics, in the right order, down to the smallest one. It holds no lessons, no questions and no answers.

## How deep to go

Go down until you reach the lowest point, then stop.

```
A-Level Maths 1                 the preset (one file)
  Numbers and algebra           part      #
    Logic                       chapter   -
      Tautology                 topic       -      the lowest point
```

A topic is the lowest point when all three are true:

1. It can be taught in one sitting, about 5 to 15 minutes.
2. You can ask 3 to 5 different questions about it alone.
3. Splitting it again would give pieces that are never asked separately.

| Too big | Right | Too small |
|---|---|---|
| Logic | Tautology | p ∨ ¬p is a tautology |
| Trigonometry | Law of cosines | cos 60° = 1/2 |
| Mechanics | Free fall | g = 9.8 m/s² |
| English grammar | Subject and verb agreement | "Everyone" takes a singular verb |

The pieces under Too small are facts inside a topic. Put them in the third field of its line (see below) when the topic needs it, not on a line of their own.

Most chapters need 4 to 10 topics. If a chapter has more than 12, put one more level between. If it has 1 or 2, join it with the chapter next to it, unless the exam lists it on its own.

For an exam of skills, like TGAT, the lowest point is one question type or one skill: "Strengthen or weaken an argument", "Finish a conversation at the airport".

The Coder site's roadmap has the same idea: module, chapter, then single items.

## The file

One file for each exam paper, named in small letters with dashes, like `a-level-maths-1.md`. The name of the file is the id of the preset. **Never rename it after a release**: the app uses it to know that the preset is already on someone's map.

```
---
name: A-Level Maths 1
name_th: A-Level คณิตศาสตร์ประยุกต์ 1
group: A-Level
code: 61
exam: TCAS70
format: 30 questions in 90 minutes: 25 with 5 choices and 5 where you shade a number. 100 marks.
source: https://www.mytcas.com/blueprint/a-level-61-math1/
checked: 2027-01-03
---

# Numbers and algebra | จำนวนและพีชคณิต | 15-17
- Logic | ตรรกศาสตร์
  - Truth tables | ตารางค่าความจริง
  - Tautology | สัจนิรันดร์ | Always true. Show it with a table, or by looking for a case that is false
```

### The top, between the two `---` lines

| Field | Needed | What goes in it |
|---|---|---|
| `name` | yes | The name in English, at most 80 characters |
| `name_th` | yes | The name in Thai |
| `group` | yes | `TGAT`, `TPAT`, `A-Level` or `Other`: where it is listed |
| `code` | no | The official number of the paper |
| `exam` | no | The year it was written for, like `TCAS70` |
| `format` | no | Questions, minutes, question types and marks, in English. The AI reads this, so its quizzes look like the real exam. At most 300 characters |
| `source` | yes | The link to the official page the topics come from |
| `checked` | yes | The day you compared it with that page, as year-month-day |

### The topics

- `# ` starts a part, a strand of the exam. Parts sit side by side on the map. The third field is the number of questions, `15-17` or `20`. Leave it out when the exam does not say.
- `- ` is a chapter. Two more spaces put a line under the one above it: `  - ` is a topic, `    - ` is one level deeper. Three levels at most.
- The fields of a line are split by ` | `: English, then Thai, then an optional note.
- The note is for the AI, in English: what to cover, or where the exam stops. At most 300 characters. Write one only when the title does not say it.
- Empty lines are fine. Any other line is an error.

### Rules for titles

- English and Thai are both needed. Use the Thai words of the official page or the IPST (สสวท.) textbooks, not your own translation. For a language exam the word itself can be the same in both.
- Short: 2 to 5 words, at most 120 characters.
- No title may be used twice in one file, in either language. Links between topics go by title. Write "Graphs of sine" and "Graphs of logarithms", not "Graphs" twice.
- No ` > ` and no ` | ` inside a title.
- Start with a capital, no full stop at the end, and no numbering: the order of the lines is the order on the map.
- Order the lines as you would teach them. What a topic needs comes before it.

### Size

60 to 200 lines is normal. More than 250 is an error: split the exam or go up one level.

## How to make one

1. Open the official page of the paper. Copy its strands as parts, with their numbers of questions, and its chapters as chapters.
2. Open the Thai curriculum for those chapters (the indicators and core content, ตัวชี้วัดและสาระการเรียนรู้แกนกลาง) and list what is in each one.
3. Cut each chapter down to its lowest points.
4. Take out what the exam does not cover. If you are not sure, leave it out.
5. Add the Thai titles, then the notes that are needed.
6. Run the check, then look at it in the app.

`a-level-maths-1.md` in this folder is a full one. Copy its shape.

## Only for yourself

You do not need this folder. In Blackbird: Brain, Add a preset, From a file. It takes the same format with fewer rules: only `name` is needed at the top, and a title can be in one language.

```
---
name: My biology midterm
---

# Cells
- Cell structure
  - Cell membrane
  - Organelles
```

If something is wrong, it says which line. Adding a file with the same name again replaces the old one. A map you already added does not change.

## Where it comes from

- Use the official page first. `asset/TCAS-exams.md` has the parts, question counts and times of all papers in English.
- Do not copy sample questions, answers, or paragraphs from a site, a book or a tutoring school. Names of topics are fine.
- Do not guess a number of questions. Leave it out.
- If an AI wrote the list, a person compares each chapter with the official page before `checked` gets a date.
- Nothing about a real student, school or teacher goes in a file. They are public.

## Check it

```sh
node check/presets.check.mjs
```

It reads every file in this folder and says which line is wrong:

```
presets/a-level-physics.md line 24: "Waves" is there twice (line 11)
```

Then open the app with `npm start`, Brain, Add a preset. Open the row to see the whole list, and add it. Use a test folder, not your own Brain. Look at it in Thai too (Settings, General).

## What to make

One file each. The links go after `https://www.mytcas.com/blueprint/`.

| File | Code | Official page | Done |
|---|---:|---|---|
| `tgat-1-english.md` | 91 | `tgat1-91/` | written |
| `tgat-2-thinking.md` | 92 | `tgat2-92/` | written |
| `tgat-3-workforce.md` | 93 | `tgat3-93/` | written |
| `tpat-1-medical.md` | | Not on mytcas: use the กสพท announcement | written |
| `tpat-2-arts.md` | 20 | `tpat2-20/` | written |
| `tpat-3-engineering.md` | 30 | `tpat3-30/` | written |
| `tpat-4-architecture.md` | 40 | `tpat4-40/` | written |
| `tpat-5-education.md` | 50 | `tpat5-50/` | written |
| `a-level-maths-1.md` | 61 | `a-level-61-math1/` | written |
| `a-level-maths-2.md` | 62 | `a-level-62-math2/` | written |
| `a-level-science.md` | 63 | `a-level-63-sci/` | written |
| `a-level-physics.md` | 64 | `a-level-64-phy/` | written |
| `a-level-chemistry.md` | 65 | `a-level-65-chem/` | written |
| `a-level-biology.md` | 66 | `a-level-66-bio/` | written |
| `a-level-social.md` | 70 | `a-level-70-soc/` | written |
| `a-level-thai.md` | 81 | `a-level-81-thai/` | written |
| `a-level-english.md` | 82 | `a-level-82-eng/` | written |
| `a-level-french.md` | 83 | `a-level-83-fra/` | written |
| `a-level-german.md` | 84 | `a-level-84-deu/` | written |
| `a-level-japanese.md` | 85 | `a-level-85-jpn/` | written |
| `a-level-korean.md` | 86 | `a-level-86-kor/` | written |
| `a-level-chinese.md` | 87 | `a-level-87-chn/` | written |
| `a-level-pali.md` | 88 | `a-level-88-bal/` | written |
| `a-level-spanish.md` | 89 | `a-level-89-esp/` | written |

`written` = the file passes the check. It still needs a person: compare each chapter with the official page, read the Thai titles, and see it on the map. Then change it to `yes`.

## It is done when

- [ ] The check passes.
- [ ] Every chapter on the official page is there, and nothing that is not on it.
- [ ] Every lowest line passes the three tests in How deep to go.
- [ ] Someone who reads Thai has read the Thai titles.
- [ ] `source` opens, and `checked` is the day you compared.
- [ ] You saw it on the map in English and in Thai.
- [ ] Its row in the table above says yes.
