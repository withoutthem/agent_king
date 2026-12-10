---
name: distribute
description: "/distribute N [intent] — splits the open lines of my TODO section into exactly N Worker groups whose owned files do not overlap, and writes N harness files. If N is text such as 'recommended number of Agents', decides N itself. Does not edit code or the TODO."
argument-hint: "N (or 'recommended number of Agents') [distribution intent]"
disable-model-invocation: true
effort: xhigh
---

# /distribute N [intent]

Splits my TODO into Worker groups and writes harness files. Distribution only — it does not edit code or the TODO.
There is no upper limit on the number of Workers. 20 or more, make exactly N.

## 1. Arguments · project values
- If `$ARGUMENTS` starts with an integer of 1 or more, that number N = the number of harness files to make. Make **exactly N**. Text after it (e.g. `mostly frontend`) is the distribution intent.
- If it does not start with an integer, read the whole text. If it leaves the Worker count to you (e.g. `recommended number of Agents` · `your call`), decide N yourself — a suitable number that keeps the rules in 4 (no owned-file overlap · similar group sizes). Treat the rest of the text as the distribution intent, and put the chosen N and why in the final report. The Worker count field in the AgentKing distribute window passes text this way.
- If there is no argument or the Worker count cannot be worked out, ask "How many groups?" and stop.
- Read the "AI work settings" section of the project rules file (AGENTS.md or CLAUDE.md; the section may be titled `AI work settings` or `AI 작업 설정`): user name · TODO location · harness location · editing tool · check commands. Where it differs from this skill, the section wins. If there is no such section, ask for the TODO location and stop.
- If the project splits sections · folders per person and you cannot find the user name, ask for it and stop.
- Get today's date `YYMMDD` with `date +%y%m%d`.

## 2. Collect target lines
- Do not read the whole TODO. Find section line numbers with `grep -n '^## '` and read only my section. If my section has `### Common done criteria` (or `### 공통 완료 기준`), read it too.
- Target = a line that starts with `- [ ]` and has content. Indented sub-lines belong to their parent line. Drop `- [x]` lines and empty lines.
- If there are 0 target lines, say "No lines to distribute" and stop (make no files).
- Number the target lines T1, T2 … in order. Use these numbers in the assignment table · harness · report.

## 3. Do not overlap with work already running
- Under the harness location, in every person's folder, find harness files without the done mark `(done)` (older files use `(종료)`) in the name (`find {harness location} -name '*.md' ! -name '*(done)*' ! -name '*(종료)*'`). Read only the `## Owned files` section of those files (older files: `## 소유 파일`).
- In Claude Code, also check sessions running in the same repository with `ListAgents` (skip this in Codex).
- Another person's harness files only become visible after they push and you pull. Put the result "checked other people's unfinished harness files (as of last pull)" in the report.

## 4. Split into groups
- Assign the target lines to N groups **with nothing missing and nothing duplicated**. The rules, in this order:
  1. Owned files do not overlap — lines that change the same file · the same screen go into one group.
  2. They do not overlap with the owned files of the unfinished harness files found in 3 either.
  3. Groups are about the same size.
- If there are fewer target lines than N, ask before making anything: "M target lines < N — split lines to make N, or reduce to M?"
- If an overlap truly cannot be avoided, write the overlapping file · part and which side edits first in "Running alongside" of both harness files.
- Name each group's Agent `{PascalCase}Agent` (e.g. `PreviewAgent`). Names must be unique.
- **Assignment table check**: before writing harness files, make a `T number → Agent` table and count that target lines = assigned lines, with 0 missing · 0 duplicated. If anything is off, split again.
- Confirm the code facts a group needs (file · line · current behavior) with `grep -n` and reading the needed parts. Write anything you could not confirm as "unconfirmed". Do not write guesses.
- Include only what the TODO says. Do not add features that exist only in design docs or extras that look nice.
- Do not settle product decisions the TODO leaves open (screen layout · buttons · wording · flow · what to delete) in "Implementation guide". Put them in the "User decisions" table with a recommendation. Do not leave lines that need a decision as "not distributed" either — the Worker asks at the start and closes them in that session.
- For lines waiting on someone else, write in the harness where the change will go, and have the Worker tidy the TODO after the user confirms.
- Do not make audit-only Agents. Auditing is done by `/check` in the Worker session and by `/audit` in a new session after the round.

## 5. Folders · files
- In the harness location, count the folders whose names start with `{YYMMDD}-` (including those with `(done)`, and older names `-N차` · `(종료)`). Round = count + 1. Create `{harness location}/{YYMMDD}-r{round}/` (e.g. `261209-r2`).
- Make only one `{AgentName}.md` per group (Write tool). Do not make other files such as bug docs or summaries.
- Write only what applies to this Worker. Rules common to all Workers (how to read · ask · check · git · finish) are in the `/start` skill.
- Size: 3–8 KB of body, not counting the log sections. Write code facts one per line as `file:line — fact`. Do not copy design docs; point to them with §.
- Do not write secrets · key values. Use `[brackets]` only for citing sources.

## 6. harness template

``` markdown
# {AgentName} — {one-line goal}

## Scope
- TODO: `{TODO file}` · find with `grep -n "{unique phrase}" {TODO file}`
- Assigned lines, verbatim (copy as is, do not change):
  - T{n}: {TODO line verbatim}
- Not doing: {adjacent work · other Agents' share}

## Owned files (do not edit anything else)
- {path}
- Shared files: {TODO file, etc.} — re-read right before editing, and touch only my lines

## Running alongside
- {AgentName}: {scope in one line · owned paths · where they might overlap}
- Other people: {overlapping unfinished harness files and files, or "no overlap (checked at distribution)"}

## Current state (code facts checked at distribution)
- `{file:line}` — {fact}

## Implementation guide (distribution defaults — ask if you need to go another way)
1. {what the TODO decided · order that follows from the code facts}

## User decisions (ask all at once at the start)
| TODO line | Question | Recommendation | What happens if chosen |
|---|---|---|---|
(if none, "None")

## Done criteria
- Check: `{command}` — exit code 0
- Confirm: {where · what to do · what must appear}
- Common done criteria: {if present, "Follow the TODO's `### Common done criteria`"}

## Read first (only these parts)
1. {file + part}

## Progress (append one `- HH:mm:ss one line for non-developers` per step)

## Incident log

## Final report
### By file
### Verification (command · result)
### This round (3 lines for non-developers)
### Remaining
```

- The `## Progress` and `## Final report` headings are protocol text that AgentKing and the Stop hook look for. Keep them exactly as written.
- Write the check in the done criteria as a command that gives pass/fail. Pick, from the check commands in "AI work settings", the ones for the module this group changes. Use commands that run the same on macOS · Windows (npm scripts · gradlew), not commands for one OS only (`open`, `⌘` shortcuts, etc.).
- Do not write "works well" in confirm items. Write where to look · what to do · what must appear.

## 7. Final report
Report briefly to the user, in the language the user writes in.
- The round folder path you made
- If you decided N yourself, the number and why
- Assignment table: for each Agent, its T numbers and a one-line summary, and the table check result (M target lines = M assigned · 0 missing · 0 duplicated)
- How overlaps were avoided, and any that were not
- Lines left out and why
- Number of "User decisions" questions
- Next step: launch Workers with "Run Workers" on the AgentKing round card (without the app, in a new session per Worker: `/start {AgentName} {round folder}`). Each Worker adds `(done)` to its harness name when it finishes. When the whole round is `(done)`, run `/audit {round}` in a new session.
