# AgentKing install guide — skills · project setup

**English** · [한국어](install-ko.md)

> This document is **a set of instructions for Claude Code to read and follow as written**.
> A person only needs to start Claude Code in the project folder where they will use the flow and say:
> "Clone https://github.com/withoutthem/agent_king into ~/agent_king, then install the skills and prepare this project by following docs/install.md inside it"
>
> Install the desktop app separately using the instructions for your operating system in the README.

To the Claude Code doing the install:

- Follow the steps below in order. Report the result briefly after each step.
- Always ask before overwriting or deleting the user's files (a skill with the same name · existing CLAUDE.md · settings.json · TODO.md · config.json).
- If a program needs to be installed (brew, etc.), show the command and get permission first.
- Do not commit · push.
- `{repo}` = the AgentKing repository folder that contains this document (absolute path). Unless the user named another location, it is `~/agent_king`. If it does not exist yet, run `git clone https://github.com/withoutthem/agent_king.git {repo}`. If it already exists, bring it up to date with `git -C {repo} pull`.
- `{project}` = the project folder to prepare. It is the folder where the user started Claude Code, or the folder the user named. If unclear, ask.

## 1. Check requirements

Report what you found as a table.

| Name | Check | If missing |
|---|---|---|
| OS | Check `uname -s`. On Linux, check `/etc/os-release`, `uname -m`, `XDG_CURRENT_DESKTOP`, and `WAYLAND_DISPLAY` or `DISPLAY` | Continue on macOS, Windows 10/11 x64, or Ubuntu Desktop 24.04/26.04 LTS amd64 with a GNOME graphics session. For other Linux environments, explain the supported desktop setup. |
| claude | `command -v claude` | Required. Point to the Claude Code install guide and stop |
| AgentKing app | macOS: `/Applications/AgentKing.app` · Windows: `$LOCALAPPDATA/Programs/AgentKing/AgentKing.exe` · Ubuntu: `dpkg-query -W agentking` | If missing, point to the README installation section for the user’s OS. The skills also run independently. |
| zellij | `zellij --version` | macOS: `brew install zellij`. For Ubuntu, use the Linux x86_64 build (tested with 0.46.1). Windows requires 0.44.0 or later. [zellij releases](https://github.com/zellij-org/zellij/releases) |
| Terminal (Ubuntu) | `command -v gnome-terminal` (24.04) or `command -v ptyxis` (26.04) | If missing, offer to install the terminal for the user’s Ubuntu release with apt. |
| Ghostty (macOS) | `/Applications/Ghostty.app` exists | Suggest `brew install --cask ghostty` (needed for the app's launch buttons) |
| Windows Terminal (Windows) | `command -v wt.exe` | Built into Windows 11. On Windows 10, install it from the Microsoft Store (needed for the app's launch buttons) |
| codex | `command -v codex` | Optional. If missing, skip the Codex steps |

If zellij or the desktop terminal is missing, session monitoring and skills still work. The app’s launch buttons need both.

## 2. Install skills · agent (global, once)

Copy them into the user folder so every project can use them.

| Source | Install location |
|---|---|
| `{repo}/skills/distribute` · `start` · `check` · `audit` (whole folders) | Same names under `~/.claude/skills/` |
| `{repo}/agents/harness-reviewer.md` | `~/.claude/agents/harness-reviewer.md` |

- If the same name already exists, ask before overwriting. If it is a skill for another purpose, tell the user the names clash and the two cannot be used together.
- `audit` needs its `scripts/` · `assets/` to build the report. Copy the whole folder.
- After copying, check with `ls -R` that every file is there.
- Tell the user new skills may only show up after restarting Claude Code.

If Codex is present, link the same skills so Codex sees them too. Leave names that already exist alone and report them (running `ln -s` again on an existing link creates another link **inside** the skill folder).

```zsh
mkdir -p ~/.agents/skills
for s in distribute start check audit; do
  if [ -e ~/.agents/skills/$s ] || [ -L ~/.agents/skills/$s ]; then echo "already exists: ~/.agents/skills/$s"
  else ln -s ~/.claude/skills/$s ~/.agents/skills/$s; fi
done
```

On Windows, `ln -s` may copy instead of linking. Copy the 4 folders into `~/.agents/skills/` instead, and tell the user to copy them again after each update.

## 3. AgentKing config file (once)

The app creates `AgentKing/config.json` under `~/Library/Application Support` on macOS, `%APPDATA%` on Windows, and `$XDG_CONFIG_HOME` (default `~/.config`) on Ubuntu. When preparing a project, set the executable paths for this computer.

```json
{
  "projects": [],
  "programs": {
    "claude": "{absolute path to the claude executable}",
    "codex": "{absolute path to the codex executable if installed}",
    "zellij": "{absolute path to the zellij executable if installed}"
  }
}
```

- Find paths with `command -v`. If it returns an alias or a function, find the real executable path. Omit missing programs so the app uses its platform defaults.
- On Windows, write Windows paths with escaped backslashes (e.g. `"C:\\Users\\me\\.local\\bin\\claude.exe"`). Without a value the app uses `%USERPROFILE%\.local\bin\claude.exe` · `%APPDATA%\npm\codex.cmd` · `%LOCALAPPDATA%\Zellij\zellij.exe`.
- The app fills missing fields (models · codexFlags · staggerSeconds · language) with defaults.
- If the file already exists, only update `programs` and leave the rest as is.

Leave `models` out unless the user wants their own list. Without it the app uses its built-in list, which gains new models with app updates. A `models` list the user wrote is kept as is, so new models must be added to it by hand (see [Config file](../README.md#config-file)).

AgentKing detects Claude Code and Codex independently. Each session card shows its model, effort and context usage. Codex reports its context percentage automatically. For the same percentage as the Claude terminal, use the optional [status line script](../hooks/claude-status.mjs) with Node.js on macOS, Ubuntu or Windows. Set Claude's `statusLine.command` to `node "absolute path to claude-status.mjs"` and its `type` to `command`. To keep an existing status line, prefix its command with `node "absolute path to claude-status.mjs" --pipe | `.

The **7-day allowance used** bars for Claude and Codex fill as usage increases. A full bar means the entire allowance has been used.

## 4. Project setup (per project)

Do the following for each `{project}`.

### 4-1. Check and ask

- Check that it is a git repository (`git -C {project} rev-parse --git-dir`). If not, ask whether to run `git init`.
- Check that it has a commit (`git -C {project} rev-parse HEAD`). If not, tell the user "a first commit is needed because Workers and /audit use `git diff HEAD`". The user makes the commit.
- Ask for the user name. It is used as the TODO section name (e.g. `alex`).
- Ask whether they use it alone or with others. If with others, read 4-5 before doing 4-2 and follow both.
- Find the check commands: `package.json` scripts (typecheck · lint · test · build), `gradlew`, `Makefile`, `pyproject.toml`, etc. Show what you found and get confirmation. They must be commands that give pass/fail.

### 4-2. Create folders · files

Do not overwrite existing files. When appending, show what you are appending first.

```
{project}/
├── CLAUDE.md        append the "AI work settings" section (create the file if missing)
└── docs/
    ├── TODO.md      template below
    └── harness/     empty folder — put a .gitkeep in it so git keeps it
```

`docs/TODO.md` template:

```markdown
# TODO

One line is one task. Write it as `- [ ]`; a Worker changes finished lines to `- [x]`.

## {user}

```

If `docs/TODO.md` already exists, do not overwrite it. Check for your section with `grep -n '^## {user}$' docs/TODO.md`, and if it is missing, append a `## {user}` line at the end of the file (show it first). The skills only handle lines in your own section, so without the section distribution stops with "no lines to distribute".

The "AI work settings" section — append it to the end of `CLAUDE.md`. If Codex is used too, put this section in `AGENTS.md` and put a single `@AGENTS.md` line in `CLAUDE.md` (Codex reads `AGENTS.md`).

```markdown
## AI work settings (read by the distribute · start · check · audit skills)
- Flow: write TODO → `/distribute N` → AgentKing "Run Workers" (or `/start {AgentName} {round folder}` per Worker) → for important Workers, `/check` in that session → when every Worker in the round is `(done)`, `/audit {round}` in a new session → a human reviews · commits.
- User: {user}
- TODO: `docs/TODO.md` — my section is `## {user}`. Do not read the whole file (find sections with `grep -n '^## '` and read only mine). Distribute · implement · close · add only lines in my section.
- How to close a TODO: change the leading `- [ ]` of a finished line to `- [x]`.
- Bug document: none. Bugs are handled as TODO lines too.
- Editing tool: Edit · Write tools (apply_patch for Codex).
- Shared files: `docs/TODO.md` — several Workers edit it (re-read right before editing, and touch only my lines).
- Check commands: {commands confirmed in 4-1 — one line per module}. `/distribute` picks the ones for each group and writes them into the harness "done criteria".
- harness: `docs/harness/{YYMMDD}-r{N}/{AgentName}.md`
- `(done)` tag: a Worker adds `(done)` to its own harness name when it finishes, and `/audit` adds it to the round folder it has audited.
- Round audit reviewer: the `harness-reviewer` agent (read-only tools only).
- git: commit · push only when the user says so. Several sessions run in the same folder, so do not use commands that act on the whole working folder without a path (`stash` · `checkout` · `reset` · `clean`, etc.).
- Reading this in Codex: `/name` = `$name`, Edit · Write = apply_patch, AskUserQuestion = ask the user directly and stop, subagent = spawn_agent, ListAgents does not exist so skip it.
```

### 4-3. Register with AgentKing

Add it to `projects` in `config.json`. If the app is running, it rereads the file within 2 seconds.

```json
{ "name": "{project folder name}", "dir": "{absolute project path}", "harness": "docs/harness" }
```

### 4-4. (Optional) `(done)` check Stop hook

If a Worker fills in its final report but does not add `(done)` to its harness name, this sends the session back once. Ask whether to add it.

- Copy `{repo}/hooks/check-harness-closed.mjs` to `{project}/.claude/hooks/`.
- Add a Stop hook to `{project}/.claude/settings.json`. If the file exists, merge with the existing content.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/check-harness-closed.mjs\"",
            "statusMessage": "checking harness (done)"
          }
        ]
      }
    ]
  }
}
```

- If Codex is used too, add the same hook to `hooks.Stop` in `{project}/.codex/hooks.json`. The command is `node "$(git rev-parse --show-toplevel)/.claude/hooks/check-harness-closed.mjs"`. Codex reads hooks only after the folder is trusted (trust prompt the first time codex starts; trust hooks in `/hooks`).
- The hook assumes harness files are under `docs/harness/`. If you moved them, also change `HARNESS_FILE` in the hook file.

### 4-5. When several people use one repository

Give each person their own TODO section `## {name}` and harness folder `docs/harness/{name}/`. "AI work settings" is shared by everyone through git, so do not put the installer's name in it. The name goes in `CLAUDE.local.md` on each PC.

1. When appending "AI work settings" (4-2), leave `{user}` as literal text instead of filling in the name (also the `## {user}` in the TODO line). Then replace these two lines as below. If someone has already prepared the repository this way, skip this step.
   - User line: `- User: this PC's user name is in the root CLAUDE.local.md (excluded from git). {user} is that name. If it is missing, ask and stop.`
   - harness line: `- harness: docs/harness/{user}/{YYMMDD}-r{N}/{AgentName}.md`
2. Write `User: {name}` in the root `CLAUDE.local.md` on this PC. If `.gitignore` does not have `CLAUDE.local.md`, add it.
3. Create the `docs/harness/{name}/` folder and put a `.gitkeep` in it. Without this folder, AgentKing shows "harness folder not found" and the Distribute button is disabled.
4. If `docs/TODO.md` has no `## {name}` section, append it (4-2).
5. When registering in AgentKing `config.json` (4-3), set `harness` to `docs/harness/{name}`.

- `/distribute` · `/start` make sure the files to change do not overlap with other people's unfinished harnesses. Another person's harness becomes visible after they push and you pull.

## 5. Final report

- The requirements table, what was installed, which projects were prepared, what was skipped and why.
- Next steps:
  1. If the app is missing, point to the README installation instructions for macOS (1), Windows (1-W) or Ubuntu Desktop (1-U).
  2. Commit any project that has no first commit.
  3. Open the app, write tasks in `docs/TODO.md`, and press **Distribute** in the app. The full flow is in README "Usage".

## Update

1. `git -C {repo} pull`
2. Compare the skills · agent from step 2 with the installed ones (`diff -r {repo}/skills/{name} ~/.claude/skills/{name}`, `diff` for the agent).
   - If identical, skip.
   - If different, show the changed files and contents and ask whether to overwrite. The user may have modified the skills (README "FAQ") — also tell them overwriting will lose those changes.
   - The Codex links point to `~/.claude/skills`, so do not recreate them.
3. If the project's "AI work settings" (older title: "AI 작업 설정") · Stop hook differ from the repository's template, show the differences and ask whether to update them.
4. Tell the user the app is updated by downloading the new DMG from Releases and replacing it (Windows: run the new installer, Ubuntu: install the newer .deb with apt). On Windows, copy the updated skills into `~/.agents/skills/` again if they were copied instead of linked.

## Uninstall

- Skills: `~/.claude/skills/{distribute,start,check,audit}`, `~/.claude/agents/harness-reviewer.md`, (Codex) the links in `~/.agents/skills/`
- App: `/Applications/AgentKing.app`, `~/Library/Application Support/AgentKing/` (Windows: uninstall AgentKing in Settings › Apps, then `%APPDATA%\AgentKing\`)
- Ubuntu: `sudo apt remove agentking` removes the app. Ask separately before deleting the user’s `AgentKing` config directory.
- The project's `docs/TODO.md` · `docs/harness/` · "AI work settings" section · Stop hook are that project's records, so ask the user whether to delete them.
- Before deleting, show the list of what will be deleted and get confirmation.
