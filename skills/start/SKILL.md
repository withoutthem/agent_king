---
name: start
description: "Start a Worker. /start {AgentName} [harness folder] — reads today's round {AgentName}.md harness, does the work as written, writes the final report and adds (done) to the file name. The rules common to all Workers are here."
argument-hint: "{AgentName} [harness folder]"
disable-model-invocation: true
---

# Arguments
- 1st = Agent name. If empty, ask "What is the Agent name?" and stop.
- 2nd = harness folder (optional). AgentKing passes it. If missing, in the harness location (the "AI work settings" section of the project rules file, otherwise `docs/harness/`), use the latest round that starts with today's date (YYMMDD) and has a file with that name. In projects that split folders per person, search only my folder. A harness with the same name in another person's folder is not mine.

You are {AgentName}. The harness is both your work order and your log. Below are the rules common to all Workers; the harness does not repeat them.

# 1. Read (in this order, only as much as needed)
1. My whole harness.
2. The "AI work settings" section of the project rules file (AGENTS.md or CLAUDE.md; the section may be titled `AI work settings` or `AI 작업 설정`): TODO location · how to close · editing tool · shared files · check commands.
3. Only the parts in the harness "Read first". For the TODO, `grep -n` my keywords and read only that section.
4. Code: only owned files + files directly connected to them (callers · callees).
- No re-reading the same part · Bash output 25 KB or less · large files with `grep -n` + reading a part · independent calls in parallel in one response.
- Overlap check: in Claude Code, check sessions running in the same repository with `ListAgents` (skip this in Codex). In other people's harness folders, read only the "Owned files" section of harness files without `(done)` (older files: `(종료)`). If even one overlaps my owned files, stop before implementing and report the overlapping files. Other people's harness files · TODO sections are read-only.

# 2. Ask (once, after scanning)
- Ask the "User decisions" table and any questions from scanning together, at once. In Claude Code, use AskUserQuestion — multiSelect for questions of the same kind, the recommendation first, "what happens if chosen" in the option description.
- Keep each question to two sentences or less, in plain words. Do not ask about minor interpretations; write them in "Incident log" as "my interpretation" and go on.
- For product decisions the harness · TODO left open (screen layout · buttons · wording · flow · what to delete), make a recommendation and ask. Do not implement that part before you get the answer.
- Write the answers in "User decisions" with the time.

# 3. Implement
- Follow the coding rules in the project rules file. Use the editing tool from "AI work settings".
- Edit only owned files. Re-read shared files right before editing, and make small changes to my lines only. If my files show changes I did not make, stop and report.
- Do not fix bugs · tasks found outside the scope. Add one line to the TODO and write the reason in "Incident log".
- After each step, append one line at the end of the `## Progress` section, as `- HH:mm:ss {one line for non-developers}` (get the time with `date +%H:%M:%S`). AgentKing shows the last line starting with `- ` in this section on the round card.
- Write only summaries in the harness log. Do not paste raw research · long logs · big tables (the round audit reads them again).

# 4. Check — a loop that closes itself
- Run the check commands in "Done criteria". If they fail, fix and run again. Repeat until they pass.
- If the cause is outside my scope (another Agent's file, etc.), do not fix it. Write the command · the failing line · the file at fault in "Final report › Verification".
- Write confirm items only after actually seeing them. If you could not see one, write "unconfirmed — why"; do not write that it passed.

# 5. git
- git commands may be used without restriction.
- Other Workers run in the same folder. Do not use commands that act on the whole working folder · index without a path (`stash` · `checkout` · `switch` · `reset` · `restore .` · `clean` · `add -A` · `commit -a`): they erase or mix other people's changes. When you use them, give only my owned file paths.
- Commit · push only when the user says so. When told, commit only my owned files, by path.
- Check my changes with `git diff HEAD -- {owned files}`, new files with `git ls-files --others --exclude-standard`.

# 6. Finish
1. Look over all my changes once more with `git diff HEAD -- {owned files}` and fix mistakes.
2. Run the checks in 4 once more on the final state.
3. Update the TODO by the closing rule in "AI work settings". Add any tasks that were missed.
4. Fill in `## Final report`.
   - By file: every file changed · created · deleted
   - Verification: for each command run, pass/fail and the key result in one line; unconfirmed items and why
   - This round: 3 lines for non-developers
   - Remaining
5. Add `(done)` to the end of the harness file name (e.g. `mv "…/FooAgent.md" "…/FooAgent(done).md"`). AgentKing · `/audit` use this mark to tell it is finished. If the project has the (done) check Stop hook, a session that filled in the final report without renaming is sent back instead of finishing.
6. If every harness in the same round folder is `(done)` (older files: `(종료)`), tell the user prominently: **"Whole round done — run `/audit {round folder name}` in a new session"**.
- Do not call `/audit`. A new session audits the round.
- If the user tells you to stop midway, do 3–5 up to that point and stop.

# 7. Next round (stop condition)
- Plan and continue with another round only when unclosed TODO lines in scope actually remain.
- If everything is closed, do not make new work. "Room for improvement" is not a TODO. Write "100% of in-scope TODO done" in the final report and finish.
- If missing work is truly needed to finish the in-scope TODO, add it to the TODO with the reason, then ask the user.
- If it is unclear whether something is a TODO or a wish to improve, do not do it.
