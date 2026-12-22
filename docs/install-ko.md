# AgentKing 설치 지시서 — 스킬 · 프로젝트 준비

[English](install.md) · **한국어**

> 이 문서는 **Claude Code 가 읽고 그대로 따라 하는 지시서**입니다.
> 사람은 흐름을 쓸 프로젝트 폴더에서 Claude Code 를 켜고 이렇게 말하면 됩니다.
> "https://github.com/withoutthem/agent_king 을 ~/agent_king 에 clone 하고, 그 안의 docs/install-ko.md 대로 스킬을 설치하고 이 프로젝트를 준비해줘"
>
> 데스크톱 앱은 README-ko.md의 운영체제별 설치 안내에 따라 별도로 설치합니다.

설치하는 Claude Code 에게:

- 아래 순서대로 한다. 단계가 끝날 때마다 결과를 짧게 알린다.
- 사용자 파일을 덮어쓰거나 지우기 전에는 반드시 묻는다(같은 이름 스킬 · 기존 CLAUDE.md · settings.json · TODO.md · config.json).
- 프로그램을 새로 깔아야 하면(brew 등) 명령을 보여 주고 허락을 받은 뒤 한다.
- 커밋 · push 는 하지 않는다.
- `{저장소}` = 이 문서가 든 AgentKing 저장소 폴더(절대 경로). 사용자가 다른 위치를 말하지 않았으면 `~/agent_king` 이다. 아직 없으면 `git clone https://github.com/withoutthem/agent_king.git {저장소}` 한다. 이미 있으면 `git -C {저장소} pull` 로 최신으로 맞춘다.
- `{프로젝트}` = 준비할 프로젝트 폴더. 사용자가 Claude Code 를 켠 폴더이거나 사용자가 말한 폴더다. 분명하지 않으면 묻는다.

## 1. 준비물 확인

확인한 결과를 표로 알린다.

| 이름 | 확인 | 없을 때 |
|---|---|---|
| OS | `uname -s`를 확인합니다. Linux에서는 `/etc/os-release`, `uname -m`, `XDG_CURRENT_DESKTOP`, `WAYLAND_DISPLAY` 또는 `DISPLAY`도 확인합니다. | macOS, Windows 10/11 x64, Ubuntu Desktop 24.04·26.04 LTS amd64의 GNOME 그래픽 세션에서 진행합니다. 그 밖의 Linux 환경에서는 지원하는 데스크톱 구성을 안내합니다. |
| claude | `command -v claude` | 필수. Claude Code 설치를 안내하고 멈춘다 |
| AgentKing 앱 | macOS는 `/Applications/AgentKing.app`, Windows는 `$LOCALAPPDATA/Programs/AgentKing/AgentKing.exe`, Ubuntu는 `dpkg-query -W agentking`으로 확인합니다. | 앱이 없으면 README-ko.md의 해당 운영체제 설치 절을 안내합니다. 스킬은 독립적으로 실행할 수 있습니다. |
| zellij | `zellij --version` | macOS에서는 `brew install zellij`를 제안합니다. Ubuntu는 Linux x86_64용(검사 버전 0.46.1), Windows는 0.44.0 이상을 설치합니다. [zellij 릴리스](https://github.com/zellij-org/zellij/releases) |
| 터미널(Ubuntu) | 24.04는 `command -v gnome-terminal`, 26.04는 `command -v ptyxis`로 확인합니다. | 없으면 해당 버전의 터미널을 apt로 설치하도록 안내합니다. |
| Ghostty (macOS) | `/Applications/Ghostty.app` 이 있는지 | `brew install --cask ghostty` 를 제안한다(앱의 띄우기 버튼에 필요) |
| Windows Terminal (Windows) | `command -v wt.exe` | Windows 11 은 기본 설치. Windows 10 은 Microsoft Store 에서 설치한다(앱의 띄우기 버튼에 필요) |
| codex | `command -v codex` | 선택. 없으면 Codex 관련 단계를 건너뛴다 |

zellij와 데스크톱 터미널은 앱의 실행 버튼에 필요합니다. 설치를 건너뛰어도 세션 감시와 스킬은 사용할 수 있습니다.

## 2. 스킬 · 에이전트 설치 (전역, 한 번)

모든 프로젝트에서 쓰도록 사용자 폴더에 복사한다.

| 원본 | 설치 위치 |
|---|---|
| `{저장소}/skills-ko/distribute` · `start` · `check` · `audit` (폴더째) | `~/.claude/skills/` 아래 같은 이름 |
| `{저장소}/agents-ko/harness-reviewer.md` | `~/.claude/agents/harness-reviewer.md` |

- 한국어판은 `skills-ko/` · `agents-ko/` 에 있다. `skills/` · `agents/` 는 영어판이다.

- 같은 이름이 이미 있으면 덮어쓰기 전에 묻는다. 다른 용도의 스킬이면 이름이 겹쳐 함께 쓸 수 없다고 알린다.
- `audit` 은 `scripts/` · `assets/` 까지 있어야 보고서를 만든다. 폴더째 복사한다.
- 복사한 뒤 `ls -R` 로 파일이 모두 있는지 확인한다.
- 새 스킬은 Claude Code 를 다시 켜야 보일 수 있다고 알린다.

Codex 가 있으면 같은 스킬을 Codex 에도 보이게 링크한다. 이미 있는 이름은 건드리지 않고 알린다(이미 있는 링크에 `ln -s` 를 다시 하면 스킬 폴더 **안에** 링크가 하나 더 생긴다).

```zsh
mkdir -p ~/.agents/skills
for s in distribute start check audit; do
  if [ -e ~/.agents/skills/$s ] || [ -L ~/.agents/skills/$s ]; then echo "이미 있음: ~/.agents/skills/$s"
  else ln -s ~/.claude/skills/$s ~/.agents/skills/$s; fi
done
```

Windows 에서는 `ln -s` 가 링크 대신 복사를 할 수 있다. 그때는 폴더 4개를 `~/.agents/skills/` 에 복사하고, 업데이트할 때마다 다시 복사해야 한다고 사용자에게 알린다.

## 3. AgentKing 설정 파일 (한 번)

앱은 macOS의 `~/Library/Application Support`, Windows의 `%APPDATA%`, Ubuntu의 `$XDG_CONFIG_HOME`(기본값 `~/.config`) 아래에 `AgentKing/config.json`을 만듭니다. 프로젝트를 준비할 때 이 컴퓨터의 실행 파일 경로를 지정합니다.

```json
{
  "projects": [],
  "programs": {
    "claude": "{claude 실행 파일 절대 경로}",
    "codex": "{codex 실행 파일 절대 경로(설치한 경우)}",
    "zellij": "{zellij 실행 파일 절대 경로(설치한 경우)}"
  }
}
```

- 경로는 `command -v` 로 찾는다. 별칭(alias)이나 함수로 나오면 실제 실행 파일 경로를 찾아 쓴다. 설치하지 않은 프로그램은 항목을 생략하면 앱이 운영체제 기본값을 사용합니다.
- Windows 에서는 역슬래시를 두 번 쓴 Windows 경로로 적는다(예: `"C:\\Users\\me\\.local\\bin\\claude.exe"`). 값이 없으면 앱은 `%USERPROFILE%\.local\bin\claude.exe` · `%APPDATA%\npm\codex.cmd` · `%LOCALAPPDATA%\Zellij\zellij.exe` 를 쓴다.
- 빠진 칸(models · codexFlags · staggerSeconds · language)은 앱이 기본값으로 채운다.
- 파일이 이미 있으면 `programs` 만 맞추고 나머지는 그대로 둔다.

사용자가 모델 목록을 직접 정하려는 경우가 아니면 `models` 는 적지 않습니다. 없으면 앱의 기본 목록을 쓰고, 앱을 업데이트하면 새 모델이 바로 보입니다. 사용자가 직접 적은 `models` 목록은 업데이트해도 그대로 유지되므로 새 모델도 직접 추가해야 합니다([설정 파일](../README-ko.md#설정-파일) 참고).

AgentKing은 Claude Code와 Codex의 설치 여부를 각각 확인합니다. 세션 카드에는 모델, effort, 컨텍스트 사용량이 표시됩니다. Codex의 컨텍스트 백분율은 자동으로 표시됩니다. Claude 터미널과 같은 백분율을 보려면 macOS, Ubuntu, Windows에서 Node.js로 [상태줄 스크립트](../hooks/claude-status.mjs)를 연결할 수 있습니다. Claude 설정의 `statusLine.type`을 `command`로, `statusLine.command`를 `node "claude-status.mjs의 절대 경로"`로 지정하세요. 기존 상태줄을 사용하시면 기존 명령 앞에 `node "claude-status.mjs의 절대 경로" --pipe | `를 붙이세요.

Claude와 Codex의 **7일 한도 사용률** 막대는 한도를 쓸수록 차오릅니다. 100%는 한도를 모두 썼다는 뜻입니다.

## 4. 프로젝트 준비 (프로젝트마다)

`{프로젝트}` 마다 아래를 한다.

### 4-1. 확인하고 묻기

- git 저장소인지 본다(`git -C {프로젝트} rev-parse --git-dir`). 아니면 `git init` 을 할지 묻는다.
- 커밋이 있는지 본다(`git -C {프로젝트} rev-parse HEAD`). 없으면 "Worker 와 /audit 이 `git diff HEAD` 를 쓰므로 첫 커밋이 필요하다" 고 알린다. 커밋은 사용자가 한다.
- 사용자 이름을 묻는다. TODO 구역 이름으로 쓴다(예: `alex`).
- 혼자 쓰는지, 여럿이 쓰는지 묻는다. 여럿이면 4-2 를 하기 전에 4-5 를 먼저 읽고 함께 따른다.
- 검사 명령을 찾는다: `package.json` scripts(typecheck · lint · test · build), `gradlew`, `Makefile`, `pyproject.toml` 등. 찾은 것을 보여 주고 확인받는다. 통과/실패가 나오는 명령이어야 한다.

### 4-2. 폴더 · 파일 만들기

이미 있는 파일은 덮어쓰지 않는다. 덧붙일 때는 무엇을 덧붙이는지 보여 주고 한다.

```
{프로젝트}/
├── CLAUDE.md        「AI 작업 설정」 절을 덧붙인다(파일이 없으면 만든다)
└── docs/
    ├── TODO.md      아래 양식
    └── harness/     빈 폴더 — git 에 남게 .gitkeep 을 둔다
```

`docs/TODO.md` 양식:

```markdown
# TODO

한 줄이 할 일 하나다. `- [ ]` 로 적고, 끝난 줄은 Worker 가 `- [x]` 로 바꾼다.

## {사용자}

```

`docs/TODO.md` 가 이미 있으면 덮어쓰지 않는다. `grep -n '^## {사용자}$' docs/TODO.md` 로 내 구역이 있는지 보고, 없으면 파일 끝에 `## {사용자}` 줄을 덧붙인다(보여 주고 한다). 스킬은 내 구역의 줄만 다루므로, 구역이 없으면 분배가 "분배할 줄이 없습니다" 로 멈춘다.

「AI 작업 설정」 절 — `CLAUDE.md` 끝에 덧붙인다. Codex 도 쓰면 이 절을 `AGENTS.md` 에 두고 `CLAUDE.md` 에는 `@AGENTS.md` 한 줄을 둔다(Codex 는 `AGENTS.md` 를 읽는다).

```markdown
## AI 작업 설정 (distribute · start · check · audit 스킬이 읽는다)
- 흐름: TODO 작성 → `/distribute N` → AgentKing 「Worker 실행」(또는 Worker 마다 `/start {Agent이름} {차수 폴더}`) → 중요한 Worker 는 그 세션에서 `/check` → 차수가 모두 `(종료)` 면 새 세션에서 `/audit {차수}` → 사람이 검토 · 커밋.
- 사용자: {사용자}
- TODO: `docs/TODO.md` — 내 구역은 `## {사용자}`. 통째로 읽지 않는다(`grep -n '^## '` 로 구역을 찾아 내 구역만 읽는다). 내 구역의 줄만 분배 · 구현 · 닫기 · 추가한다.
- TODO 닫는 법: 끝난 줄은 맨 앞 `- [ ]` 를 `- [x]` 로 바꾼다.
- 버그 문서: 따로 만들지 않는다. 버그도 TODO 줄로 다룬다.
- 편집 도구: Edit · Write 툴(Codex 는 apply_patch).
- 공유 파일: `docs/TODO.md` — 여러 Worker 가 같이 고친다(고치기 직전에 다시 읽고 내 줄만).
- 검사 명령: {4-1 에서 확인한 명령 — 모듈마다 한 줄}. `/distribute` 가 갈래마다 골라 harness 「완료 기준」에 적는다.
- harness: `docs/harness/{YYMMDD}-{N}차/{Agent이름}.md`
- `(종료)` 딱지: Worker 는 끝나면 자기 harness 이름에 `(종료)` 를 붙이고, `/audit` 은 검수를 마친 차수 폴더에 붙인다.
- 차수 검수 리뷰어: `harness-reviewer` 에이전트(읽기 전용 도구만).
- git: 커밋 · push 는 사용자가 시킬 때만 한다. 여러 세션이 같은 폴더에서 돌므로 경로 없이 작업 폴더 전체에 작용하는 명령(`stash` · `checkout` · `reset` · `clean` 등)을 쓰지 않는다.
- Codex 에서 읽는 법: `/이름` = `$이름`, Edit · Write = apply_patch, AskUserQuestion = 사용자에게 직접 묻고 멈춘다, 서브에이전트 = spawn_agent, ListAgents 는 없으니 건너뛴다.
```

### 4-3. AgentKing 에 등록

`config.json` 의 `projects` 에 더한다. 앱이 떠 있으면 2초 안에 다시 읽는다.

```json
{ "name": "{프로젝트 폴더 이름}", "dir": "{프로젝트 절대 경로}", "harness": "docs/harness" }
```

### 4-4. (선택) `(종료)` 확인 Stop 훅

Worker 가 종료보고를 채우고도 harness 이름에 `(종료)` 를 안 붙이면 세션을 한 번 돌려보낸다. 넣을지 묻는다.

- `{저장소}/hooks/check-harness-closed.mjs` 를 `{프로젝트}/.claude/hooks/` 에 복사한다.
- `{프로젝트}/.claude/settings.json` 에 Stop 훅을 더한다. 파일이 있으면 기존 내용과 합친다.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/check-harness-closed.mjs\"",
            "statusMessage": "harness (종료) 확인 중"
          }
        ]
      }
    ]
  }
}
```

- Codex 도 쓰면 `{프로젝트}/.codex/hooks.json` 의 `hooks.Stop` 에 같은 훅을 넣는다. command 는 `node "$(git rev-parse --show-toplevel)/.claude/hooks/check-harness-closed.mjs"` 다. Codex 는 그 폴더를 신뢰한 뒤에만 훅을 읽는다(처음 codex 를 켤 때 신뢰 확인, 훅은 `/hooks` 에서 신뢰).
- 훅은 harness 가 `docs/harness/` 아래에 있다고 본다. 위치를 바꿨으면 훅 파일의 `HARNESS_FILE` 도 고친다.

### 4-5. 여럿이 한 저장소를 쓸 때

사람마다 TODO 구역 `## {이름}` 과 harness 폴더 `docs/harness/{이름}/` 를 나눈다. 「AI 작업 설정」은 git 으로 모두가 같이 쓰므로 설치하는 사람의 이름을 넣지 않는다. 이름은 PC 마다 `CLAUDE.local.md` 에 둔다.

1. 「AI 작업 설정」(4-2)을 덧붙일 때 `{사용자}` 를 이름으로 채우지 않고 글자 그대로 둔다(TODO 줄의 `## {사용자}` 도). 그리고 두 줄을 아래로 바꾼다. 다른 사람이 이미 이렇게 준비한 저장소면 이 단계는 건너뛴다.
   - 사용자 줄: `- 사용자: 이 PC 의 사용자 이름은 루트 CLAUDE.local.md(git 제외)에 있다. {사용자} 는 그 이름이다. 없으면 묻고 멈춘다.`
   - harness 줄: `- harness: docs/harness/{사용자}/{YYMMDD}-{N}차/{Agent이름}.md`
2. 이 PC 의 루트 `CLAUDE.local.md` 에 `사용자: {이름}` 을 쓴다. `.gitignore` 에 `CLAUDE.local.md` 가 없으면 넣는다.
3. `docs/harness/{이름}/` 폴더를 만들고 `.gitkeep` 을 둔다. 이 폴더가 없으면 AgentKing 이 "harness 폴더가 없습니다" 를 띄우고 분배 버튼이 꺼진다.
4. `docs/TODO.md` 에 `## {이름}` 구역이 없으면 덧붙인다(4-2).
5. AgentKing `config.json` 에 등록할 때(4-3) `harness` 를 `docs/harness/{이름}` 으로 한다.

- `/distribute` · `/start` 는 다른 사람의 아직 안 끝난 harness 와 고칠 파일이 겹치지 않게 한다. 상대 harness 는 그 사람이 push 하고 내가 pull 한 뒤에 보인다.

## 5. 마무리 보고

- 준비물 표, 설치한 것, 준비한 프로젝트, 건너뛴 것과 까닭.
- 다음 할 일:
  1. 앱이 없으면 README-ko.md의 macOS(1), Windows(1-W), Ubuntu Desktop(1-U) 중 해당 설치 절을 안내합니다.
  2. 첫 커밋이 없는 프로젝트는 커밋한다.
  3. 앱을 켜고, `docs/TODO.md` 에 할 일을 적고, 앱에서 **분배** 를 누른다. 자세한 흐름은 README-ko.md 「사용법」.

## 업데이트

1. `git -C {저장소} pull`
2. 2단계의 스킬 · 에이전트를 설치된 것과 견준다(`diff -r {저장소}/skills-ko/{이름} ~/.claude/skills/{이름}`, 에이전트는 `diff {저장소}/agents-ko/harness-reviewer.md ~/.claude/agents/harness-reviewer.md`).
   - 같으면 건너뛴다.
   - 다르면 달라진 파일과 내용을 보여 주고 덮어쓸지 묻는다. 사용자가 스킬을 고쳐 썼을 수 있다(README-ko.md 「자주 묻는 것」) — 덮어쓰면 고친 것이 사라진다고 함께 알린다.
   - Codex 링크는 `~/.claude/skills` 를 가리키므로 다시 만들지 않는다.
3. 프로젝트의 「AI 작업 설정」 · Stop 훅이 저장소 쪽 양식과 달라졌으면 달라진 곳을 보여 주고 맞출지 묻는다.
4. 앱은 사람이 Releases 에서 새 DMG 를 받아 바꾼다고 알린다(Windows는 새 설치 파일을 실행하고 Ubuntu는 새 .deb를 apt로 설치합니다). Windows 에서 스킬을 링크 대신 복사했다면 바뀐 스킬을 `~/.agents/skills/` 에 다시 복사한다.

## 지우기

- 스킬: `~/.claude/skills/{distribute,start,check,audit}`, `~/.claude/agents/harness-reviewer.md`, (Codex) `~/.agents/skills/` 의 링크
- 앱: `/Applications/AgentKing.app`, `~/Library/Application Support/AgentKing/`(Windows: 설정 › 앱에서 AgentKing 제거, 그다음 `%APPDATA%\AgentKing\`)
- Ubuntu에서는 `sudo apt remove agentking`으로 앱을 제거합니다. 사용자의 `AgentKing` 설정 폴더를 지울지는 따로 확인합니다.
- 프로젝트의 `docs/TODO.md` · `docs/harness/` · 「AI 작업 설정」 절 · Stop 훅은 그 프로젝트의 기록이라 지울지 사용자에게 묻는다.
- 지우기 전에 지울 목록을 보여 주고 확인받는다.
