<div align="center">

<img src="build/icon.png" width="120" alt="AgentKing icon">

# AgentKing

**Write a TODO, and a team of Claude Code · Codex Workers splits the work,<br>checks itself, and audits the whole round.**

[![Download — macOS DMG (Apple Silicon)](https://img.shields.io/badge/Download-macOS%20DMG%20(Apple%20Silicon)-2ea44f?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.11/AgentKing-1.6.11-arm64.dmg)
[![Download — Windows x64](https://img.shields.io/badge/Download-Windows%20x64-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.11/AgentKing-1.6.11-win-x64.exe)
[![Download — Ubuntu Desktop amd64](https://img.shields.io/badge/Download-Ubuntu%20Desktop%20amd64-E95420?style=for-the-badge&logo=ubuntu&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.11/AgentKing-1.6.11-linux-amd64.deb)

[![Latest version](https://img.shields.io/github/v/release/withoutthem/agent_king?label=version&color=2f81f7)](https://github.com/withoutthem/agent_king/releases)
[![macOS Apple Silicon · Ubuntu Desktop amd64 · Windows x64](https://img.shields.io/badge/platform-macOS%20Apple%20Silicon%20%C2%B7%20Ubuntu%20Desktop%20amd64%20%C2%B7%20Windows%20x64-555)](#install)
[![License — free for personal use](https://img.shields.io/badge/license-free%20for%20personal%20use-8957e5)](#license)

**English** · [한국어](README-ko.md)

</div>

## Give this document to Claude Code and ask it to install.

Start Claude Code in your project folder (`claude`) and send the sentence below as is. It installs the 4 skills and prepares the project (TODO.md · harness folder).

```text
Clone https://github.com/withoutthem/agent_king into ~/agent_king, then install the skills and prepare this project by following docs/install.md inside it
```

Get the app with the **Download** button above. If a warning appears the first time you open it, see [Install the app](#1-install-the-app--dmg). The full steps are in [Install](#install), and other versions are in [Releases](https://github.com/withoutthem/agent_king/releases).

## Demo

<div align="center">

<img src="docs/images/demo.gif" width="900" alt="AgentKing demo — install · write TODO · distribute · Workers implementing in parallel · /check · /audit report">

<sub>77 seconds · recorded on a sample project · <a href="docs/images/demo.mp4">high-quality MP4</a></sub>

</div>

A development flow where you only write a TODO: several Claude Code · Codex Workers split the work, check their own results, and at the end the whole round is audited.
This repository contains the **4 skills** that make up the flow, and **AgentKing**, a desktop app that launches and monitors the whole flow from one screen.

> [!NOTE]
> **macOS (Apple Silicon) is the main platform.** On macOS the app launches and monitors sessions with Ghostty · zellij · macOS automation.

> **Windows 10/11 x64 is supported.** Worker sessions open in Windows Terminal with zellij 0.44.0 or later. [Windows installation](#1-w-install-the-app--windows)

> **Ubuntu Desktop amd64** supports the default GNOME desktop on 24.04 and 26.04 LTS. [Ubuntu installation](#1-u-install-on-ubuntu-desktop)

If AgentKing saves you time, a ⭐ **Star** at the top right of this page helps other developers find it. Thank you!

## Flow at a glance

```mermaid
flowchart LR
  A["① Create folders<br/>once"] --> B["② Write TODO<br/>what you want done"]
  B --> C["③ /distribute<br/>split the work"]
  C --> D["④ /start<br/>Workers implement in parallel"]
  D --> E["⑤ /check<br/>per-session review"]
  E --> F["⑥ /audit<br/>round audit"]
  F --> G["Commit<br/>human review"]
```

| Step | What happens | Who |
|---|---|---|
| ① Create folders | Creates `docs/TODO.md` and `docs/harness/` in the project. Claude Code does this during install | Once |
| ② Write TODO | Write what you want done in `docs/TODO.md`, one `- [ ]` line each | Human |
| ③ `/distribute` | Splits the tasks into N groups whose files do not overlap, and writes a work order (harness) for each group | 1 distribute session |
| ④ `/start` | N Workers implement their own harness in parallel, fixing until the checks pass | N Worker sessions |
| ⑤ `/check` | In a finished Worker session, quickly reviews and fixes only what that session changed (optional) | That Worker session |
| ⑥ `/audit` | When all Workers are done, a new session audits the whole round in depth and writes a report | 1 audit session |
| Commit | A human reads the report and diff, then commits | Human |

- Each step is a separate Claude Code (or Codex) session. Sessions do not talk to each other; they pick up the work only by reading the **harness file** (work order and log in one).
- The human does three things: write the TODO · answer what Workers ask when they start · review and commit at the end.
- With the AgentKing app, ③ · ④ · ⑥ each start with one button, and you watch every session on one screen. Each step is explained in [Usage](#usage).

## Real screens

![AgentKing in use (project names · paths · conversation text hidden) — 5 Workers implementing one round in parallel alongside other sessions. Left: running sessions, right: harness flow](docs/images/app-live.png)

Press **Run Workers** once in the app and it launches all Workers at once in zellij panes inside a terminal window. Each pane runs one Claude Code Worker that implements and checks its own harness. One window holds up to 10 panes; beyond that a new window opens.

![Worker windows launched by the app (code blurred) — 8 panes in the left window, the 9th Worker in the right window](docs/images/workers-live.png)

**Contents**

- [Demo](#demo)
- [Flow at a glance](#flow-at-a-glance)
- [Real screens](#real-screens)
- [Install](#install)
- [Usage](#usage)
  1. [Folder structure](#1-folder-structure)
  2. [Writing the TODO](#2-writing-the-todo)
  3. [Distribute — /distribute](#3-distribute--distribute-n-intent)
  4. [Run Workers — /start](#4-run-workers--start-agentname-round-folder)
  5. [Session review — /check](#5-session-review--check-focus-optional)
  6. [Round audit — /audit](#6-round-audit--audit-round)
  7. [Review · commit](#7-review--commit)
- [Screen guide](#screen-guide)
- [Config file](#config-file)
- [FAQ](#faq)
- [Update · uninstall](#update--uninstall)
- [Build from source](#build-from-source)

---

## Install

### Requirements

| Name | Why | Install |
|---|---|---|
| Desktop OS | macOS (Apple Silicon), Ubuntu Desktop 24.04 or 26.04 LTS (GNOME, amd64), or Windows 10/11 x64 | — |
| [Claude Code](https://claude.com/claude-code) | Runs the skills (required) | Official guide |
| [Codex CLI](https://github.com/openai/codex) | To run Workers with Codex too (optional) | Official guide |
| [Ghostty](https://ghostty.org) | macOS — the app opens sessions in new Ghostty windows | `brew install --cask ghostty` |
| [Windows Terminal](https://aka.ms/terminal) | Windows — takes Ghostty's place | Built into Windows 11 · Microsoft Store on Windows 10 |
| GNOME Terminal or Ptyxis | Ubuntu — opens graphical Worker windows | Included with the default Ubuntu Desktop installation |
| [zellij](https://zellij.dev) | Splits one window into several panes to run Workers | macOS `brew install zellij` · Windows 0.44.0 or later from [zellij releases](https://github.com/zellij-org/zellij/releases) |

The flow works with the skills alone, without the app. In that case, open terminals yourself and type `/distribute` · `/start` · `/check` · `/audit`.

### 1. Install the app — DMG

1. Download `AgentKing-{version}-arm64.dmg` from [Releases](https://github.com/withoutthem/agent_king/releases/latest).
2. Open the DMG and drag **AgentKing** into the **Applications** folder.
3. The first time you open it, macOS shows a "cannot be opened" warning. This is because the app is signed for free, without a paid Apple Developer certificate.
   1. Close the warning (**Done** or **OK**).
   2. Press **Open Anyway** at the bottom of **System Settings › Privacy & Security**.
   3. Press **Open** in the dialog that follows. You only need to do this once.
4. If it still does not open, run this line in a terminal and open it again.
   ```zsh
   xattr -dr com.apple.quarantine /Applications/AgentKing.app
   ```
5. Allow the permissions macOS asks for on first use.
   - **Folder access** (Documents · Desktop, etc.): to read the repository's harness files.
   - **Control other apps**: clicking the card of a session running in a zellij pane (a session the app launched) brings that terminal window to the front.

### 1-W. Install the app — Windows

1. Download `AgentKing-{version}-win-x64.exe` from [Releases](https://github.com/withoutthem/agent_king/releases/latest) and run it.
2. The installer is not code-signed, so SmartScreen shows "Windows protected your PC". Press **More info › Run anyway**. You only need to do this once.
3. Install [Windows Terminal](https://aka.ms/terminal) (built into Windows 11) and [zellij](https://github.com/zellij-org/zellij/releases) **0.44.0 or later**, and make sure `wt.exe` · `zellij` run from PowerShell.
4. Sessions open in Windows Terminal, and zellij panes run PowerShell.
5. The config file is `%APPDATA%\AgentKing\config.json`. If claude · codex · zellij are installed somewhere other than the defaults, fix `programs` there.

### 1-U. Install on Ubuntu Desktop

Use a **GNOME desktop session** on Ubuntu Desktop 24.04 or 26.04 LTS (amd64).

1. Download the package with the **Ubuntu Desktop amd64** button above and open a terminal in the download folder.
2. Run `sudo apt install ./AgentKing-1.6.11-linux-amd64.deb`.
3. Open **AgentKing** from the applications menu. For Distribute, Run Workers and Audit, install zellij for Linux x86_64 and check `zellij --version`. We tested with 0.46.1. [zellij releases](https://github.com/zellij-org/zellij/releases)

Workers open in GNOME Terminal on 24.04 and Ptyxis on 26.04. Clicking a Worker card selects its zellij pane. Use **Alt+Tab** to switch to the terminal window.

### 2. Install skills · prepare the project — let the AI do it

Start Claude Code **in the project folder** where you will use the flow (`claude`) and say:

> Clone https://github.com/withoutthem/agent_king into ~/agent_king, then install the skills and prepare this project by following docs/install.md inside it

Claude Code reads [docs/install.md](docs/install.md) and does the following. It asks before overwriting any file.

- Installs the 4 skills (`distribute` · `start` · `check` · `audit`) and the reviewer agent into `~/.claude/`. If Codex is present, it links them to Codex as well.
- Creates `docs/TODO.md`, `docs/harness/`, and the "AI work settings" section of the rules file (CLAUDE.md) in the project.
- Registers this project in the AgentKing config file.
- (After asking) Adds a Stop hook that sends a Worker back once if it forgets to mark itself `(done)`.

To add another project, say this in that project's folder:

> Prepare this project by following "4. Project setup" in ~/agent_king/docs/install.md

> **You need at least one commit.** Workers and `/audit` look at changes with `git diff HEAD`. If the repository has no commits yet, commit first.

---

## Usage

### 1. Folder structure

Claude Code creates this during install.

```
MyApp/
├── CLAUDE.md                        "AI work settings" — project values the skills read
└── docs/
    ├── TODO.md                      task list
    └── harness/
        ├── 261208-r1(done)/         round that has been audited
        │   ├── LoginAgent(done).md
        │   ├── OrderAgent(done).md
        │   └── audit-report.html
        └── 261209-r1/               round in progress
            ├── PreviewAgent(done).md  finished Worker
            └── SearchAgent.md         working Worker
```

| Name | Rule |
|---|---|
| Round folder | `{YYMMDD}-r{N}` — created by `/distribute`. Distributing again on the same day makes round 2, 3, … |
| harness | `{PascalCase}Agent.md` — one file per Worker |
| `(done)` | The "done" tag. Added to the harness name when a Worker finishes, and to the round folder name when `/audit` finishes. The app and skills use this tag to tell what is finished |

"AI work settings" holds the user name · TODO location · how to close a line · editing tool · shared files · check commands · harness location. The skills follow these values, so change per-project differences here.

### 2. Writing the TODO

```markdown
## alex

- [ ] Add a "Forgot password" link to the login screen — `src/pages/Login.tsx`
- [ ] Paginate the order list API, 20 per page
  - Update the caller `src/api/orders.ts` as well
- [ ] Show the 5 most recent searches under the search box — where to store them is not decided yet
- [x] Finished lines are closed like this (not distributed)

### Common done criteria
- `npm run typecheck` · `npm test` pass
```

- Each line starting with `- [ ]` is one task. Indented lines belong to the line above.
- Write the **files · screens to change** as far as you know them. Distribution uses this to group lines that touch the same file into one Worker.
- You can say that something is not decided (wording · screen layout · what to delete). Distribution lists it in the "User decisions" table, and the Worker asks when it starts.
- `### Common done criteria` is optional. If present, it is added to every Worker's done criteria.
- Lines outside your own section (`## {user}`) are not distributed.

### 3. Distribute — `/distribute N [intent]`

| AgentKing | Without the app |
|---|---|
| In the harness flow on the right, press **Distribute** on the project row → number of Workers · intent (optional) · model → **Launch**. The distribute session runs in a new terminal window | In the repository folder, `claude` → `/distribute 3 focus on frontend` |

<img src="docs/images/distribute.png" alt="Distribute dialog — number of Workers, intent, model" width="480">

What the distribute session does:

1. Numbers the open lines (`- [ ]`) in your section T1, T2, ….
2. Splits them into **exactly N groups** whose files do not overlap. It also avoids overlap with other harnesses that are not finished yet.
3. Writes a harness for each group — `docs/harness/{today}-r{round}/{Name}Agent.md`.
4. Reports the assignment table (0 missing · 0 duplicated) and how many questions Workers will ask.

- It does not change code or the TODO.
- If you write something like `recommended number of Agents` instead of a number, the distribute session decides the count and reports the number and why.
- If there are fewer lines than N, it asks whether to split lines or reduce the Worker count.
- There is no limit on the number of Workers. Usage grows with the number of sessions running at once.

What one harness contains:

| Section | Contents |
|---|---|
| Scope | The original TODO lines assigned · what not to do |
| Owned files | Files only this Worker changes |
| Agents running alongside | Other Workers' scope · places that may overlap |
| Current state | Code facts checked at distribution time (`file:line — fact`) |
| Implementation guide | Default order of work |
| User decisions | What to ask at the start, with recommendations |
| Done criteria | Check commands that must pass · items to verify by hand |
| Reading order | File sections to read first |
| Work summary · incident log · final report | Log sections the Worker fills in |

### 4. Run Workers — `/start {AgentName} {round folder}`

| AgentKing | Without the app |
|---|---|
| **Run Workers N** on the round card — launches every Worker that is not finished and not running. ▶ on a **Not started** Worker row launches only that Worker | For each Worker, in the repository folder, `claude` → `/start SearchAgent docs/harness/261209-r1` |

- The app opens up to 10 zellij panes in one new terminal window, starting one every 3 seconds.
- If you choose Codex as the model, it launches with `$start`.

What a Worker does:

1. Reads only its own harness · "AI work settings" · the reading-order sections · its owned files.
2. Asks the "user decisions" and any questions that came up while reading, **all at once**. **A human answers** (the app shows it as "Needs you"). It does not build that part until it gets an answer.
3. Changes only its owned files. Bugs found outside its scope are not fixed; it adds one line to the TODO instead.
4. Fixes and reruns the done-criteria checks **until they pass**.
5. Closes its TODO lines with `- [x]`, writes the final report, and adds `(done)` to the harness name.
6. If all Workers in the round are done, it says "run `/audit {round}` in a new session".

The round card shows a progress bar (`1/5 done`), each Worker's status (Working · Idle · Needs you · Done · Not started), and the last line of its "work summary".

<img src="docs/images/harness.png" alt="Harness flow — a round in progress, a round ready for audit, an audited round" width="339">

### 5. Session review — `/check [focus]` (optional)

For important Workers, run `/check` **in that session** after it finishes.

| AgentKing | Without the app |
|---|---|
| The /check icon on a Worker session card or Worker row — types `/check` (`$check` for Codex) into that session's zellij pane (queued if it is working). Only Workers have the icon. For non-Worker sessions or sessions launched outside zellij, type it in that window yourself | In that session, `/check` or `/check focus on payment amount calculation` |

- It looks only at files this session changed. Confirmed defects are fixed right away and the checks are rerun.
- It reports in 10 lines or fewer and ends with a 🎉 line (no unresolved defects) or a 💀 line (unresolved defects). The /check field on the app card also shows `🎉 Pass` · `💀 Defects`.

### 6. Round audit — `/audit [round]`

When every Worker in the round is `(done)`, the **Audit** button on the round card is highlighted and the **Awaiting audit** count in the header goes up.

| AgentKing | Without the app |
|---|---|
| **Audit** on the round card → model → **Launch** (new session) | In the repository folder, a **new session** `claude` → `/audit 261209-r1` |

What the audit session does:

1. Reads each harness's scope · owned files · user decisions · final report and compares them with the actual `git diff`.
2. Launches a `harness-reviewer`, which knows nothing about how the code was written, for each group in parallel (for small changes it reviews directly).
3. Opens the code to confirm each finding is real. Reruns the checks on the whole round, and checks that the TODO was closed properly.
4. Fixes defects. If something needs a human decision, it writes `audit-report.html` (review) in the round folder and waits. Copy the answers you choose in the report and paste them into that session to continue.
5. When everything is done, it writes `audit-report.html` (final) and adds `(done)` to the round folder name.

Open `audit-report.html` (the audit report) with the report icon on the round card. Of audited rounds, only today's keep their card. A round distributed on an earlier day loses its card the moment its audit finishes, so open that report directly from the round folder (`… (done)/audit-report.html`).

### 7. Review · commit

A human reads the report and `git diff`, then commits. Workers and audit sessions do not commit · push unless told to.
Because several Workers change the same working folder at the same time, it is safest to review and commit everything together after the audit.
For more work, write new TODO lines and repeat from step 3.

---

## Screen guide

![AgentKing layout (sample data) — left: running sessions, right: harness flow](docs/images/overview.png)

| Area | What you see · what it does |
|---|---|
| Left — session cards | One character card per running Claude Code · Codex session, grouped by launch folder. The character bounces while working and dozes with closed eyes while idle |
| Card contents | Name · status · conversation title · folder · current activity (for how many seconds) · last command (how many minutes ago) · assigned work · /check result. For sessions running in a zellij pane, clicking the card selects the pane (on Ubuntu, switch windows with Alt+Tab) |
| Header | Filters for All · Working · Idle · Needs you, Awaiting audit, **Resume errored** (types "Please continue" into sessions stopped by network · server errors), **Quit all** · **Quit idle** (keeps Needs you · Stopped (error)), **Terminal** (a shell below the app), notifications, settings |
| Folder row | **Quit all in folder** · **Quit idle** for that folder (keeps Needs you · Stopped (error)) |
| Right — harness flow | Rounds from the last 3 days for each configured repository. Of audited rounds, only today's are shown. Collapse with `>` |
| Round card | **Run Workers** · **Audit**, progress bar, open round folder · open audit report, **Quit N running Workers** |
| Worker row | Click the name to open the harness file. Status · send /check · quit session · (if not started) ▶ run |

Each session card shows the model, reasoning effort, and context used (`ctx`). The **7-day allowance used** panel below the sessions shows one bar per provider. Each bar fills as you use your allowance, reaching 100% when you use it all. It turns amber at 50% and red at 80%. The panel also shows whether each CLI is installed and connected.

Claude's `ctx` defaults to the input token count of the latest request. To use the terminal's context percentage and live weekly limit, save the [Claude status line script](hooks/claude-status.mjs) and set Claude's `statusLine.command` to `node "absolute path to the script"` with `statusLine.type` set to `command`. If you already have a status line, prepend `node "absolute path to the script" --pipe | ` to its command. This works with Node.js on macOS, Ubuntu and Windows. Codex reads both values from the session log automatically.

While Claude processes the next request with the same model, the card keeps the previous context reading. Weekly limits use the most recent reading whose reset time has yet to pass.

Cards have four states.

| State | Meaning |
|---|---|
| Working | Generating a reply or running a tool. Also covers waiting for a background shell · subagent to finish |
| Idle | Waiting for input |
| Needs you | Asked a question, or a Worker that has not marked `(done)` yet is idle — a human should look |
| Stopped (error) | Stopped by a network · server error — continue with **Resume errored** in the header |

Codex sessions have no conversation title (named `codex-{pid}`), and "Stopped (error)" · waiting on background tasks are not detected for them, so they show as Idle.

When enabled, desktop notifications report Worker completion, requests for input, /check results and rounds ready for audit while the app window is open. On macOS, the Dock badge counts sessions needing input and rounds awaiting audit even after the window closes.

---

## Config file

Open settings with the gear at the top right. Changes take effect within two seconds. The example below uses Ubuntu paths.

- macOS · `~/Library/Application Support/AgentKing/config.json`
- Windows · `%APPDATA%\AgentKing\config.json`
- Ubuntu · `~/.config/AgentKing/config.json` (or `$XDG_CONFIG_HOME/AgentKing/config.json` when set)

```json
{
  "projects": [
    { "name": "MyApp", "dir": "/home/me/MyApp", "harness": "docs/harness" }
  ],
  "programs": {
    "claude": "claude",
    "codex": "codex",
    "zellij": "zellij"
  },
  "codexFlags": "-c model_reasoning_effort=high",
  "staggerSeconds": 3,
  "language": "auto"
}
```

| Field | Meaning |
|---|---|
| `projects` | Repositories to monitor — name · absolute path · harness folder relative to the repository |
| `models` | Optional. Models to choose from in the launch dialog. Leave it out to use the built-in list, which gains new models as you update the app. To use your own list instead, write entries like `[{ "cli": "claude", "id": "claude-opus-5-6", "label": "Claude · Opus 5.6" }]` — `cli` is `claude` or `codex`. App updates do not change your own list. |
| `programs` | Paths to the claude · codex · zellij executables |
| `codexFlags` | Arguments passed to codex |
| `staggerSeconds` | Delay between Worker launches (seconds) |
| `language` | `auto` follows the system language (Korean or English). Select `ko` or `en` to override it. |

Missing fields are filled with defaults. If the file is invalid, the app uses defaults and shows the reason at the top of the screen.

---

## FAQ

- **Does it work without the app?** Yes. The skills alone give the same flow. The app takes care of launching and monitoring.
- **A Worker asked a question and is waiting.** Find it with the **Needs you** filter in the header. For sessions the app launched (zellij panes), clicking the card selects the pane (Alt+Tab to its window on Ubuntu); for other sessions, go to the terminal you launched them from. Answer there.
- **I want to stop a Worker midway.** Tell that session to stop; it logs its progress up to that point and stops. Quitting a session from the app ends the process, so no final report is left.
- **Two Workers need to change the same file.** If distribution cannot avoid it, it writes the overlapping places and which side changes first in the "Agents running alongside" section of both harnesses.
- **Several people use one repository.** Give each person their own TODO section `## {name}` and harness folder `docs/harness/{name}/`. If you say "several people will use it" during install, Claude Code sets it up that way ([docs/install.md](docs/install.md) 4-5).
- **I want to adapt the skills to my way of working.** Change per-project values in "AI work settings". To change the flow itself, edit the SKILL.md files in `~/.claude/skills/`. When updating skills, any skill you changed is diffed and you are asked before it is overwritten.

---

## Update · uninstall

- **Update the app**: download the new DMG from [Releases](https://github.com/withoutthem/agent_king/releases/latest) and replace AgentKing in Applications. On Ubuntu, install the newer .deb with apt. On Windows, run the new installer over the old one. The config file stays as is.
- **Update the skills**: tell Claude Code "git pull ~/agent_king and follow 'Update' in docs/install.md".
- **Uninstall**: tell Claude Code "follow 'Uninstall' in ~/agent_king/docs/install.md". It asks whether to delete the project's TODO · harness records.

---

## Build from source

```zsh
npm install
npm run install:app   # build, then install to /Applications/AgentKing.app
npm run dmg           # distributable dist/AgentKing-{version}-arm64.dmg
npm run dist:win      # Windows installer dist/AgentKing-{version}-win-x64.exe (can be built on a Mac)
```

To build on Ubuntu amd64 with Node.js 24 and npm 11, run these commands.

```bash
sudo apt install build-essential python3
npm ci
npm run dist:linux    # dist/AgentKing-1.6.11-linux-amd64.deb
```

- With npm versions that block install scripts, the Electron binary is not downloaded. If `node_modules/electron/dist` is missing, run `node node_modules/electron/install.js`.
- `npm run dev` runs in development mode, `npm run typecheck` checks types.

## Good to know

- **The app monitors sessions by reading Claude Code · Codex local log files** (`~/.claude/sessions` · `~/.claude/projects` · `~/.codex/sessions`). These are not official APIs, so monitoring may break when the CLI version changes. Verified on Claude Code 2.1.339 · Codex CLI 0.174.
- The skills and docs are in English, with a Korean version ([README-ko](README-ko.md) · `skills-ko` · `agents-ko`). Round folders and tags made with the older Korean names (`261209-1차` · `(종료)` · `검수보고서.html`) are still read.

## License

- **Personal use — free**: Free when an individual chooses to use it on their own. Using it for work at your company is fine too.
- **Organizational adoption — permission required**: A company · organization making it an official tool, instructing employees to use it, or deploying it to many computers at once requires permission.
- **Commercial use — permission required**: Including it in or selling it as part of a paid service · product also requires permission.
- The test is **who decided to use it**. Several people at the same company each choosing it on their own is personal use. If you need permission, email withoutthem@naver.com.

The full text is in [LICENSE](LICENSE).
