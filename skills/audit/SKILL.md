---
name: audit
description: "In-depth round audit. /audit [round] — audits Worker changes against their harness files and writes an HTML report with the results and user decisions in the round folder. Without a round, takes the oldest round not yet done."
argument-hint: "[round folder name or path]"
disable-model-invocation: true
effort: xhigh
---

# /audit [round]

Use it in a **new session** after every harness in the round is `(done)`. To quickly look at only this session's work, use `/check`.
The done mark is `(done)`; the older mark `(종료)` means the same. Older round folders named `-N차` have the same round number as `-rN`.

## 1. Set the scope
- Read the project rules file (AGENTS.md or CLAUDE.md) and its "AI work settings" section (titled `AI work settings` or `AI 작업 설정`). If the user name is needed and you cannot find it, ask and stop.
- Target folder
  - With an argument, the `{argument}` · `{argument}(done)` · `{argument}(종료)` folder under the harness location (a full path also works).
  - Without one, list the subfolders of my harness folder oldest first (by date; on the same day, compare round numbers as numbers — `261209-r10` comes after `261209-r9`), and take the first one with no done mark in the name. If there is none, say "No round to audit" and finish.
- Check that every harness in the folder is done. If not, tell the user which Agents remain and stop (you would touch files still being edited).
- For each harness, read "Scope" · "Owned files" · "User decisions" · "Incident log" · "Done criteria" · "Final report". Intended choices written in user decisions · incident log are not findings.
- Target list = each harness's "Final report › By file" + "Owned files". Compare it with `git diff HEAD --stat` · `git ls-files --others --exclude-standard`.
  - In the list but not in the diff → the report may be missing something, a change may have been reverted, or it may have been committed midway. Check with `git log --since` whether it went into a commit during the round, and whether the file content matches the final report.
  - In the diff but not in the list → it may be a change outside the round (earlier uncommitted work · another session). Do not fix it; only report it.

## 2. Audit — a reviewer who did not see the writing
- If the target is small (roughly 10 files or fewer), look at it yourself. Use the same criteria as "What to look at" in the `harness-reviewer` definition (below).
- If it is large, launch reviewers in parallel in one response.
  - Claude Code: the `harness-reviewer` subagent (has read-only tools only).
  - Codex: give spawn_agent the body of `.claude/agents/harness-reviewer.md` as the instruction (if it is not in the repository, `~/.claude/agents/harness-reviewer.md`).
  - One per group + one for the seams (files several groups touched · shared contracts · changes that meet in one screen or flow).
  - If there are many groups (the default subagent concurrency limit is 20), bundle groups with nearby owned files and give each reviewer 2–3 groups.
- Give reviewers: the harness path (spec) · the target file list · the diff file path · the rules file location. Save `git diff HEAD -- {files}` as a `.patch` file in a temp folder (the scratchpad, if there is one). Do not give them your guesses or conclusions.
- Do not say "done" before you have received and checked every reviewer result.

## 3. Confirm
- Confirm each finding by opening the code yourself. Drop it if the evidence is weak or it is style · taste.
- Rerun each harness's "Done criteria" check commands on the whole round's state (each command once). Check that they still pass with all Agents' changes mixed. If you cannot see a hands-on confirm item yourself, leave it "unconfirmed".
- Check TODO closing: with `grep -n`, look only at each harness's "Scope" TODO lines to see they were closed by the closing rule. A finished line still open, or an unfinished line closed, is a finding.
- Check the logs: for each harness, `## Progress` · `## Final report` (by file · verification) must not be empty. Empty ones are findings.

## 4. Fix
- If this audit needs a decision on whether to fix something, make a `review` report in the same round as below. Write the problem · evidence · result of each choice, by severity. Give the report link and wait on that fix until the user sends back the answer they chose and copied in the HTML. Do not ask again what the user has already decided.
- Edit with the editing tool in "AI work settings". Do not fix changes outside the round.
- Record each confirmed unresolved defect as one line in my TODO. Ask about next-round product decisions in the final report, and do not fix a particular option into the TODO before the decision.
- After fixing, rerun the related checks. If the fix was wide, show only the fixed parts to one reviewer again.

## 5. Report · wrap up
- In the language the user writes in, so non-developers can read it: the verdict and evidence per harness, the check commands and results (including why any were not run), what was fixed and the remaining risks.
- Add `(done)` to the end of the round folder name only when all of the below are finished. E.g. `mv "{harness location}/261121-r2" "{harness location}/261121-r2(done)"`, then confirm the new name with `ls`.
  - Received and checked every reviewer result · fixed the chosen findings · put what could not be fixed in the TODO · checks pass again
  - If unconfirmed items remain, put the list and whether to close the round in a `review` report and get the user's decision.
  - If anything remains, do not add the mark; say what remains.
- Do not touch the done marks in harness file names.
- When the closing conditions are met, generate the `final` report in the round, then close the folder. For a round already closed, update it in place. Check `audit-report.html` at the final path, and give the link and key results in chat. If you closed the folder, end with "In-depth audit fully complete".

## Generating the HTML report
- Use the project's `.claude/skills/audit/` resources first; otherwise this skill's install folder. There is no need to read or rewrite the fixed template. With the editing tool, write only a JSON file with the structure below in a temp folder. Empty lists are empty arrays.

```json
{
  "summary": "this audit's result in one or two sentences",
  "harnesses": [{"name":"Agent name","status":"match","detail":"evidence for the verdict"}],
  "checks": [{"name":"check command or hands-on item","status":"pass","detail":"result, or why it was not run"}],
  "fixes": ["actual fix and its effect"],
  "risks": ["remaining risk and impact"],
  "decisions": [{"question":"what the user must decide","context":"target TODO or file, and why a choice is needed","options":["a concrete choice and its result"]}]
}
```

- A harness verdict is one of match · mismatch · unconfirmed; a check is one of pass · fail · not run. Put in `review` only what needs approval now, and in `final` only real decisions to carry into the next round. State unrun items and closing decisions already made in the results too. Make the final HTML even when there are no decisions.
- From the repository root, run `node "{skill folder}/scripts/render-report.mjs" "{target round folder}" "{temp JSON path}" review`, or with `final` as the last argument. If generation fails, correct the input and run again. The report is one file, `audit-report.html` in that round (leave an older `검수보고서.html` there as it is); keep the input JSON outside the round.
