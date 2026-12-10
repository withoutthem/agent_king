---
name: check
description: "Short, fast audit. /check [focus] ($check in Codex) — audits only the work done in this session, fixes the defects it confirms right away, reruns the related checks and reports. For an in-depth audit of a whole round, use /audit."
argument-hint: "[audit focus]"
disable-model-invocation: true
---

# Scope
- Look **only at files I changed in this session**. Do not look at other sessions' changes · earlier uncommitted changes.
- If nothing was changed in this session (e.g. right after /clear), say "Nothing was changed in this session" and stop. Do not fire emoji either.
- If an argument is given, use it as the audit focus.

# Fast
- Do not use subagents · workflows. Finish alone, in a few tool calls.
- Do not re-read what is already in context. Look once at `git diff HEAD -- {my files}` (new files: `git ls-files --others --exclude-standard`).

# What to look at
1. **diff**: behavior defects > security > consistency (contracts · types · names · docs vs code) > project coding rules.
   - Keep only findings you confirmed by opening the code. Intended choices (user decisions · incident log) are not findings.
   - Do not point out style · taste. Fixing findings unrelated to correctness only adds useless abstractions and code for cases that cannot happen.
2. **Missing**: requested work not done, TODO closing, and wrap-up the rules require, such as the done mark.
3. **Checks**: run the type check · lint · tests for the changed files once (the check commands in the "AI work settings" section of the project rules file, titled `AI work settings` or `AI 작업 설정`). Rerun long hands-on checks only if this session made a script for them.

# Fix
- Fix **every defect confirmed within this session's scope, without asking**. Keep other work's changes mixed into the same file.
- After fixing, rerun the related checks. If they confirm defects in the same scope, fix and check again.
- Report defects you could not fix because of permissions or scope, with the reason.
- Do not edit the TODO · harness. Do not rename folders · files either. Only report missing wrap-up.

# Report (10 lines or fewer, in the language the user writes in)
- First line = conclusion (no defects / N of N defects fixed, N unresolved).
- Checks run and their results. **Write failures · checks you could not run as they are.**
- If there are findings, one line each: number · file:line · when what goes wrong · the fix or why it is unresolved.

# At the very end — emoji
- After fixing and confirming check results, fire **two or more** lines made only of emoji at the **very end** of the report. Fill each line with 15 or more so it stands out on screen.
- Write nothing after the emoji. Do not fire them while a check is still running.
- If even one defect is unresolved, fill every emoji line with skull emoji (💀) only. If no defect is unresolved, use celebration emoji and always include 🎉.
- AgentKing reads a 💀 in the report as defects, and 🎉 without 💀 as a pass. So a passing report has no 💀 anywhere (not even text like "no 💀").

When no defect is unresolved

🎉🎊✨🚀🔥💯🏆🥳🎆🎇🌟⭐💥🙌👏🎉🎊✨🚀🔥
✅💚🟢🎯💎👑🦄🌈🍾🥂🎈🎁🏅🥇⚡✅💚🟢🎯💎
🚀🔥💯🏆🥳🎆🎇🌟⭐💥🙌👏🎉🎊✨🚀🔥💯🏆🥳

When a defect is unresolved

💀💀💀💀💀💀💀💀💀💀💀💀💀💀💀
💀💀💀💀💀💀💀💀💀💀💀💀💀💀💀
