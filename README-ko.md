<div align="center">

<img src="build/icon.png" width="120" alt="AgentKing 아이콘">

# AgentKing

**TODO 만 적으면 Claude Code · Codex Worker 여럿이 나눠 개발하고,<br>스스로 검사하고, 차수 전체를 검수합니다.**

[![다운로드하기 — macOS DMG (Apple Silicon)](https://img.shields.io/badge/%EB%8B%A4%EC%9A%B4%EB%A1%9C%EB%93%9C%ED%95%98%EA%B8%B0-macOS%20DMG%20(Apple%20Silicon)-2ea44f?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.4/AgentKing-1.6.4-arm64.dmg)
[![다운로드하기 — Windows x64](https://img.shields.io/badge/%EB%8B%A4%EC%9A%B4%EB%A1%9C%EB%93%9C%ED%95%98%EA%B8%B0-Windows%20x64-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.4/AgentKing-1.6.4-win-x64.exe)
[![다운로드하기 — Ubuntu Desktop amd64](https://img.shields.io/badge/%EB%8B%A4%EC%9A%B4%EB%A1%9C%EB%93%9C%ED%95%98%EA%B8%B0-Ubuntu%20Desktop%20amd64-E95420?style=for-the-badge&logo=ubuntu&logoColor=white)](https://github.com/withoutthem/agent_king/releases/download/v1.6.4/AgentKing-1.6.4-linux-amd64.deb)

[![최신 버전](https://img.shields.io/github/v/release/withoutthem/agent_king?label=%EB%B2%84%EC%A0%84&color=2f81f7)](https://github.com/withoutthem/agent_king/releases)
[![macOS Apple Silicon · Ubuntu Desktop amd64 · Windows x64](https://img.shields.io/badge/%ED%94%8C%EB%9E%AB%ED%8F%BC-macOS%20Apple%20Silicon%20%C2%B7%20Ubuntu%20Desktop%20amd64%20%C2%B7%20Windows%20x64-555)](#설치)
[![라이선스 — 개인 사용 무료](https://img.shields.io/badge/%EB%9D%BC%EC%9D%B4%EC%84%A0%EC%8A%A4-%EA%B0%9C%EC%9D%B8%20%EC%82%AC%EC%9A%A9%20%EB%AC%B4%EB%A3%8C-8957e5)](#라이선스)

[English](README.md) · **한국어**

</div>

## 이 문서를 Claude Code 에게 주고 설치를 요청하세요.

프로젝트 폴더에서 Claude Code 를 켜고(`claude`) 아래 문장을 그대로 보내면 됩니다. 스킬 4개 설치와 프로젝트 준비(TODO.md · harness 폴더)까지 해 줍니다.

```text
https://github.com/withoutthem/agent_king 을 ~/agent_king 에 clone 하고, 그 안의 docs/install-ko.md 대로 스킬을 설치하고 이 프로젝트를 준비해줘
```

앱은 위 **다운로드하기** 버튼으로 받습니다. 처음 열 때 경고가 뜨면 [앱 설치](#1-앱-설치--dmg) 를 보세요. 자세한 과정은 [설치](#설치) 절에 있고, 다른 버전은 [Releases](https://github.com/withoutthem/agent_king/releases) 에 있습니다.

## 데모

<div align="center">

<img src="docs/images/demo-ko.gif" width="900" alt="AgentKing 데모 — 설치 · TODO 적기 · 분배 · Worker 동시 구현 · /check · /audit 검수보고서까지">

<sub>75초 · 예시 프로젝트로 찍은 화면입니다 · <a href="docs/images/demo-ko.mp4">고화질 MP4</a></sub>

</div>

TODO 만 적으면 Claude Code · Codex Worker 여럿이 일을 나눠 개발하고, 스스로 검사하고, 마지막에 차수 전체를 검수하는 개발 흐름입니다.
이 저장소에는 그 흐름을 이루는 **스킬 4개**와, 흐름 전체를 한 화면에서 띄우고 감시하는 **데스크톱 앱 AgentKing** 이 들어 있습니다.

> [!NOTE]
> **macOS(Apple Silicon) 가 주 플랫폼입니다.** macOS 에서는 Ghostty · zellij · macOS 자동화로 세션을 띄우고 감시합니다.

> **Windows 10/11 x64를 정식 지원합니다.** Worker는 Windows Terminal과 zellij 0.44.0 이상에서 실행됩니다. [Windows 설치 안내](#1-w-앱-설치--windows)

> **Ubuntu Desktop amd64**는 24.04·26.04 LTS의 기본 GNOME 데스크톱을 지원합니다. [Ubuntu 설치 안내](#1-u-ubuntu-desktop에-설치하기)

AgentKing 이 도움이 되셨다면 이 페이지 오른쪽 위의 ⭐ **Star** 를 눌러 주세요. 다른 개발자가 이 저장소를 찾는 데 도움이 됩니다. 감사합니다!

## 흐름 한눈에

```mermaid
flowchart LR
  A["① 폴더 만들기<br/>처음 한 번"] --> B["② TODO 적기<br/>하고 싶은 일"]
  B --> C["③ /distribute<br/>일 나누기"]
  C --> D["④ /start<br/>Worker 들이 동시에 구현"]
  D --> E["⑤ /check<br/>개별 검수"]
  E --> F["⑥ /audit<br/>종합 검수"]
  F --> G["커밋<br/>사람이 검토"]
```

| 단계 | 하는 일 | 누가 |
|---|---|---|
| ① 폴더 만들기 | 프로젝트에 `docs/TODO.md` 와 `docs/harness/` 를 만든다. 설치 때 Claude Code 가 만들어 준다 | 처음 한 번 |
| ② TODO 적기 | 하고 싶은 일을 `docs/TODO.md` 에 `- [ ]` 로 한 줄씩 적는다 | 사람 |
| ③ `/distribute` | 할 일을 고칠 파일이 겹치지 않게 N 묶음으로 나누고, 묶음마다 작업 지시서(harness)를 쓴다 | 분배 세션 1개 |
| ④ `/start` | Worker N개가 동시에 자기 harness 대로 구현하고, 검사가 통과할 때까지 고친다 | Worker 세션 N개 |
| ⑤ `/check` | 끝난 Worker 세션에서 그 세션이 바꾼 것만 빠르게 검수하고 고친다(선택) | 그 Worker 세션 |
| ⑥ `/audit` | Worker 가 모두 끝나면 새 세션이 차수 전체를 정밀 검수하고 보고서를 만든다 | 검수 세션 1개 |
| 커밋 | 보고서와 diff 를 보고 사람이 커밋한다 | 사람 |

- 단계마다 서로 다른 Claude Code(또는 Codex) 세션입니다. 세션끼리는 대화하지 않고, **harness 파일**(작업 지시서이자 기록장)만 읽고 이어 갑니다.
- 사람이 하는 일은 셋입니다: TODO 를 쓴다 · Worker 가 시작할 때 묻는 것에 답한다 · 마지막에 검토하고 커밋한다.
- AgentKing 앱을 쓰면 ③ · ④ · ⑥ 은 버튼 하나로 띄우고, 모든 세션을 한 화면에서 지켜봅니다. 단계마다 자세한 설명은 [사용법](#사용법)에 있습니다.

## 실제 화면

![AgentKing 실제 화면(프로젝트 이름 · 경로는 가림) — Worker 9기가 한 차수를 동시에 구현하는 중. 왼쪽은 떠 있는 세션, 오른쪽은 harness 흐름](docs/images/app-live-ko.png)

앱에서 **Worker 실행** 을 한 번 누르면 터미널 창에 zellij 칸을 나눠 Worker 를 한꺼번에 띄웁니다. 칸마다 Claude Code Worker 하나가 자기 harness 대로 구현하고 검사합니다. 창 하나에 8칸까지 들어가고, 넘치면 새 창이 열립니다.

![앱이 띄운 Worker 창(코드는 모자이크) — 왼쪽 창에 8칸, 오른쪽 창에 9번째 Worker](docs/images/workers-live.png)

**목차**

- [데모](#데모)
- [흐름 한눈에](#흐름-한눈에)
- [실제 화면](#실제-화면)
- [설치](#설치)
- [사용법](#사용법)
  1. [폴더 구조](#1-폴더-구조)
  2. [TODO 쓰기](#2-todo-쓰기)
  3. [분배 — /distribute](#3-분배--distribute-n-의도)
  4. [Worker 실행 — /start](#4-worker-실행--start-agent이름-차수-폴더)
  5. [세션 검수 — /check](#5-세션-검수--check-초점-선택)
  6. [차수 검수 — /audit](#6-차수-검수--audit-차수)
  7. [검토 · 커밋](#7-검토--커밋)
- [화면 안내](#화면-안내)
- [설정 파일](#설정-파일)
- [자주 묻는 것](#자주-묻는-것)
- [업데이트 · 지우기](#업데이트--지우기)
- [소스에서 빌드](#소스에서-빌드)

---

## 설치

### 준비물

| 이름 | 필요한 까닭 | 설치 |
|---|---|---|
| 운영체제 | macOS(Apple Silicon), Ubuntu Desktop 24.04·26.04 LTS(GNOME, amd64), Windows 10/11 x64를 지원합니다. | — |
| [Claude Code](https://claude.com/claude-code) | 스킬을 돌린다(필수) | 공식 안내 |
| [Codex CLI](https://github.com/openai/codex) | Worker 를 Codex 로도 돌릴 때(선택) | 공식 안내 |
| [Ghostty](https://ghostty.org) | macOS — 앱이 세션을 Ghostty 새 창에 띄운다 | `brew install --cask ghostty` |
| [Windows Terminal](https://aka.ms/terminal) | Windows — Ghostty 자리를 맡는다 | Windows 11 기본 설치 · Windows 10 은 Microsoft Store |
| GNOME Terminal 또는 Ptyxis | Ubuntu에서 Worker 창을 엽니다. | Ubuntu Desktop 기본 설치에 포함됩니다. |
| [zellij](https://zellij.dev) | 창 하나를 칸 여러 개로 나눠 Worker 를 띄운다 | macOS `brew install zellij` · Windows 는 [zellij releases](https://github.com/zellij-org/zellij/releases) 에서 0.44.0 이상 |

앱 없이 스킬만 써도 흐름은 돕니다. 그때는 터미널을 직접 열어 `/distribute` · `/start` · `/check` · `/audit` 을 입력합니다.

### 1. 앱 설치 — DMG

1. [Releases](https://github.com/withoutthem/agent_king/releases/latest) 에서 `AgentKing-{버전}-arm64.dmg` 를 받습니다.
2. DMG 를 열고 **AgentKing** 을 **Applications** 폴더로 끌어 놓습니다.
3. 처음 열면 macOS 가 "열 수 없다" 는 경고를 띄웁니다. 유료 Apple 개발자 인증서 없이 무료로 서명한 앱이라서 그렇습니다.
   1. 경고 창을 닫습니다(**완료** 또는 **확인**).
   2. **시스템 설정 › 개인정보 보호 및 보안** 맨 아래의 **그래도 열기** 를 누릅니다.
   3. 다시 뜨는 창에서 **열기** 를 누릅니다. 한 번만 하면 됩니다.
4. 그래도 열리지 않으면 터미널에서 한 줄 돌린 뒤 다시 엽니다.
   ```zsh
   xattr -dr com.apple.quarantine /Applications/AgentKing.app
   ```
5. 처음 쓸 때 macOS 가 묻는 권한을 허용합니다.
   - **폴더 접근**(문서 · 데스크톱 등): 저장소의 harness 를 읽습니다.
   - **다른 앱 제어**: zellij 칸에서 도는 세션(앱이 띄운 세션)의 카드를 누르면 그 터미널 창을 앞으로 가져옵니다.

### 1-W. 앱 설치 — Windows

1. [Releases](https://github.com/withoutthem/agent_king/releases/latest) 에서 `AgentKing-{버전}-win-x64.exe` 를 받아 실행합니다.
2. 설치 파일에 서명이 없어 SmartScreen 이 「Windows의 PC 보호」를 띄웁니다. **추가 정보 › 실행** 을 누릅니다. 처음 한 번만 하면 됩니다.
3. [Windows Terminal](https://aka.ms/terminal)(Windows 11 기본 설치)과 [zellij](https://github.com/zellij-org/zellij/releases) **0.44.0 이상**을 설치하고, PowerShell 에서 `wt.exe` · `zellij` 가 실행되는지 확인합니다.
4. 세션은 Windows Terminal 에 뜨고, zellij 칸은 PowerShell 로 돕니다.
5. 설정 파일은 `%APPDATA%\AgentKing\config.json` 입니다. claude · codex · zellij 를 기본 위치가 아닌 곳에 설치했다면 거기서 `programs` 를 고칩니다.

### 1-U. Ubuntu Desktop에 설치하기

Ubuntu Desktop 24.04·26.04 LTS의 **GNOME 그래픽 세션(amd64)**에서 사용합니다.

1. 위의 **Ubuntu Desktop amd64** 버튼으로 설치 파일을 받고, 다운로드한 폴더에서 터미널을 여세요.
2. `sudo apt install ./AgentKing-1.6.4-linux-amd64.deb`를 실행하세요.
3. 앱 목록에서 **AgentKing**을 여세요. 분배·Worker 실행·검수 버튼을 사용하려면 Linux x86_64용 zellij를 설치하고 `zellij --version`으로 확인하세요. 검증에 사용한 버전은 0.46.1입니다. [zellij 릴리스](https://github.com/zellij-org/zellij/releases)

Worker 창은 24.04에서 GNOME Terminal, 26.04에서 Ptyxis로 열립니다. Worker 카드를 누르면 해당 zellij 칸이 선택됩니다. **Alt+Tab**으로 터미널 창으로 전환하세요.

### 2. 스킬 설치 · 프로젝트 준비 — AI 에게 맡긴다

흐름을 쓸 **프로젝트 폴더에서** Claude Code 를 켜고(`claude`) 이렇게 말합니다.

> https://github.com/withoutthem/agent_king 을 ~/agent_king 에 clone 하고, 그 안의 docs/install-ko.md 대로 스킬을 설치하고 이 프로젝트를 준비해줘

Claude Code 가 [docs/install-ko.md](docs/install-ko.md) 를 읽고 다음을 합니다. 파일을 덮어쓰기 전에는 묻습니다.

- 스킬 4개(`distribute` · `start` · `check` · `audit`)와 리뷰어 에이전트를 `~/.claude/` 에 설치합니다. Codex 가 있으면 Codex 에도 연결합니다.
- 프로젝트에 `docs/TODO.md`, `docs/harness/`, 규칙 파일(CLAUDE.md)의 「AI 작업 설정」 절을 만듭니다.
- AgentKing 설정 파일에 이 프로젝트를 등록합니다.
- (물어본 뒤) Worker 가 `(종료)` 를 빠뜨리면 세션을 한 번 돌려보내는 Stop 훅을 넣습니다.

다른 프로젝트를 더할 때는 그 프로젝트 폴더에서 이렇게 말합니다.

> ~/agent_king/docs/install-ko.md 의 「4. 프로젝트 준비」대로 이 프로젝트를 준비해줘

> **첫 커밋이 있어야 합니다.** Worker 와 `/audit` 은 `git diff HEAD` 로 변경을 봅니다. 커밋이 하나도 없는 저장소라면 먼저 커밋하세요.

---

## 사용법

### 1. 폴더 구조

설치 때 Claude Code 가 만듭니다.

```
MyApp/
├── CLAUDE.md                        「AI 작업 설정」 — 스킬이 읽는 프로젝트 값
└── docs/
    ├── TODO.md                      할 일 목록
    └── harness/
        ├── 261208-1차(종료)/         검수까지 끝난 차수
        │   ├── LoginAgent(종료).md
        │   ├── OrderAgent(종료).md
        │   └── 검수보고서.html
        └── 261209-1차/               진행 중인 차수
            ├── PreviewAgent(종료).md  끝난 Worker
            └── SearchAgent.md         일하는 Worker
```

| 이름 | 규칙 |
|---|---|
| 차수 폴더 | `{YYMMDD}-{N}차` — `/distribute` 가 만든다. 같은 날 다시 나누면 2차, 3차가 된다 |
| harness | `{영문 파스칼}Agent.md` — Worker 하나에 파일 하나 |
| `(종료)` | Worker 가 끝나면 harness 이름에, `/audit` 이 끝나면 차수 폴더 이름에 붙는다. 앱과 스킬은 이 딱지로 끝을 판단한다 |

「AI 작업 설정」에는 사용자 이름 · TODO 위치 · 닫는 법 · 편집 도구 · 공유 파일 · 검사 명령 · harness 위치가 들어 있습니다. 스킬은 이 값을 따르므로, 프로젝트마다 다른 것은 여기서 바꿉니다.

### 2. TODO 쓰기

```markdown
## alex

- [ ] 로그인 화면에 "비밀번호 찾기" 링크 추가 — `src/pages/Login.tsx`
- [ ] 주문 목록 API 를 20개씩 페이지로 나눈다
  - 호출하는 `src/api/orders.ts` 도 같이 바꾼다
- [ ] 검색창 아래에 최근 검색어 5개 보이기 — 어디에 저장할지는 아직 안 정함
- [x] 끝난 줄은 이렇게 닫힌다(분배하지 않는다)

### 공통 완료 기준
- `npm run typecheck` · `npm test` 통과
```

- `- [ ]` 로 시작하는 줄 하나가 할 일 하나입니다. 들여쓴 줄은 위 줄에 딸립니다.
- 아는 만큼 **고칠 파일 · 화면**을 적습니다. 분배가 이것을 보고 같은 파일을 고치는 줄을 한 Worker 에 묶습니다.
- 정하지 않은 것(문구 · 화면 구성 · 지울 범위)은 안 정했다고 적어도 됩니다. 분배가 「사용자 결정」 표로 올리고, Worker 가 시작할 때 묻습니다.
- `### 공통 완료 기준` 은 선택입니다. 있으면 모든 Worker 의 완료 기준에 들어갑니다.
- 내 구역(`## {사용자}`) 밖의 줄은 분배하지 않습니다.

### 3. 분배 — `/distribute N [의도]`

| AgentKing | 앱 없이 |
|---|---|
| 오른쪽 harness 흐름에서 프로젝트 줄의 **분배** → Worker 수 · 분배 의도(선택) · 모델 → **띄우기**. 새 터미널 창에서 분배 세션을 실행합니다. | 저장소 폴더에서 `claude` → `/distribute 3 frontend 위주` |

<img src="docs/images/distribute-ko.png" alt="분배 창 — Worker 수, 분배 의도, 모델" width="480">

분배 세션이 하는 일:

1. 내 구역의 열린 줄(`- [ ]`)에 T1, T2 … 번호를 붙입니다.
2. 고칠 파일이 서로 겹치지 않게 **정확히 N 갈래**로 나눕니다. 아직 안 끝난 다른 harness 와도 겹치지 않게 합니다.
3. 갈래마다 harness 를 씁니다 — `docs/harness/{오늘}-{차수}차/{이름}Agent.md`.
4. 배정표(누락 0 · 중복 0)와 Worker 가 물을 질문 수를 보고합니다.

- 코드와 TODO 는 고치지 않습니다.
- Worker 수 자리에 숫자 대신 `추천하는 Agent수` 처럼 적으면 분배 세션이 수를 정하고, 정한 수와 까닭을 보고합니다.
- 대상 줄이 N 보다 적으면 줄을 쪼갤지, Worker 수를 줄일지 묻습니다.
- Worker 수에 한도는 없습니다. 동시에 도는 세션 수만큼 사용량이 듭니다.

harness 한 장에 들어 있는 것:

| 절 | 내용 |
|---|---|
| 범위 | 맡은 TODO 줄 원문 · 하지 않는 것 |
| 소유 파일 | 이 Worker 만 고치는 파일 |
| 같이 도는 Agent | 다른 Worker 의 범위 · 겹칠 수 있는 곳 |
| 지금 상태 | 분배 때 확인한 코드 사실(`파일:줄 — 사실`) |
| 구현 지침 | 기본 진행 순서 |
| 사용자 결정 | 시작할 때 물을 것과 추천안 |
| 완료 기준 | 통과해야 할 검사 명령 · 직접 볼 확인 항목 |
| 필독 순서 | 먼저 읽을 파일 구간 |
| 작업 요약보고 · 사고처리 · 종료보고 | Worker 가 채우는 기록 칸 |

### 4. Worker 실행 — `/start {Agent이름} {차수 폴더}`

| AgentKing | 앱 없이 |
|---|---|
| 차수 카드의 **Worker 실행 N** — 아직 안 끝났고 떠 있지 않은 Worker 를 모두 띄운다. **미실행** Worker 줄의 ▶ 는 그 Worker 하나만 띄운다 | Worker 마다 저장소 폴더에서 `claude` → `/start SearchAgent docs/harness/261209-1차` |

- 앱은 새 터미널 창 하나에 zellij 칸을 8개까지 열고, 칸마다 3초 간격으로 띄웁니다.
- 모델에서 Codex 를 고르면 `$start` 로 띄웁니다.

Worker 가 하는 일:

1. 자기 harness · 「AI 작업 설정」 · 필독 구간 · 소유 파일만 읽습니다.
2. 「사용자 결정」과 읽다가 생긴 질문을 **한 번에** 묻습니다. **사람이 답합니다**(앱에서는 "확인 필요" 로 뜹니다). 답을 받기 전에는 그 부분을 만들지 않습니다.
3. 소유 파일만 고칩니다. 범위 밖에서 찾은 버그는 고치지 않고 TODO 에 한 줄 올립니다.
4. 완료 기준의 검사를 **통과할 때까지** 고치고 다시 돌립니다.
5. TODO 줄을 `- [x]` 로 닫고, 종료보고를 쓰고, harness 이름에 `(종료)` 를 붙입니다.
6. 차수의 Worker 가 모두 끝났으면 "새 세션에서 `/audit {차수}`" 라고 알립니다.

차수 카드에는 진행 막대(`1/5 종료`), Worker 마다 상태(일하는 중 · 쉬는 중 · 확인 필요 · 종료 · 미실행)와 「작업 요약보고」 마지막 줄이 보입니다.

<img src="docs/images/harness-ko.png" alt="harness 흐름 — 진행 중인 차수, 검수할 차례인 차수, 검수 끝난 차수" width="345">

### 5. 세션 검수 — `/check [초점]` (선택)

중요한 Worker 는 끝난 뒤 **그 세션에서** `/check` 를 합니다.

| AgentKing | 앱 없이 |
|---|---|
| Worker 세션 카드나 Worker 줄의 /check 아이콘 — 그 세션의 zellij 칸에 `/check`(Codex 는 `$check`)를 입력한다(일하는 중이면 줄 세워 뒀다가 처리). 아이콘은 Worker 에만 있다. Worker 가 아니거나 zellij 밖에서 띄운 세션은 그 창에서 직접 입력한다 | 그 세션에서 `/check` 또는 `/check 결제 금액 계산 위주` |

- 이 세션이 바꾼 파일만 봅니다. 확인된 결함은 바로 고치고 검사를 다시 돌립니다.
- 10줄 이내로 보고하고, 맨 끝에 🎉 줄(미해결 결함 없음) 또는 💀 줄(미해결 결함 있음)을 찍습니다. 앱 카드의 /check 칸에도 `🎉 통과` · `💀 결함` 으로 뜹니다.

### 6. 차수 검수 — `/audit [차수]`

차수의 Worker 가 모두 `(종료)` 면 차수 카드의 **검수** 버튼이 강조되고, 머리 줄 **검수 대기** 숫자가 오릅니다.

| AgentKing | 앱 없이 |
|---|---|
| 차수 카드의 **검수** → 모델 → **띄우기**(새 세션) | 저장소 폴더에서 **새 세션** `claude` → `/audit 261209-1차` |

검수 세션이 하는 일:

1. harness 마다 범위 · 소유 파일 · 사용자 결정 · 종료보고를 읽고 실제 `git diff` 와 대조합니다.
2. 작성 과정을 모르는 `harness-reviewer` 를 갈래마다 동시에 띄워 검토합니다(변경이 작으면 직접 봅니다).
3. 지적은 코드를 열어 사실인지 확인합니다. 차수 전체 상태에서 검사를 다시 돌리고, TODO 가 제대로 닫혔는지 봅니다.
4. 결함을 고칩니다. 사람이 정해야 할 것이 있으면 차수 폴더에 `검수보고서.html`(review)을 만들고 기다립니다. 보고서에서 고른 답을 복사해 그 세션에 붙여 넣으면 이어 갑니다.
5. 다 끝나면 `검수보고서.html`(final)을 만들고 차수 폴더 이름에 `(종료)` 를 붙입니다.

차수 카드의 보고서 아이콘으로 `검수보고서.html` 을 엽니다. 검수가 끝난 차수는 오늘 날짜 것만 카드가 남습니다. 지난 날짜에 나눈 차수는 검수가 끝나는 순간 카드가 사라지므로, 그 보고서는 차수 폴더(`… (종료)/검수보고서.html`)에서 직접 엽니다.

### 7. 검토 · 커밋

보고서와 `git diff` 를 보고 사람이 커밋합니다. Worker · 검수 세션은 시키지 않으면 커밋 · push 하지 않습니다.
여러 Worker 가 같은 작업 폴더를 동시에 고치므로, 검수가 끝난 뒤 한꺼번에 보고 커밋하는 것이 안전합니다.
다음 일은 TODO 에 다시 적고 3단계부터 되풀이합니다.

---

## 화면 안내

![AgentKing 화면 구성(예시 데이터) — 왼쪽은 떠 있는 세션, 오른쪽은 harness 흐름](docs/images/overview-ko.png)

| 곳 | 보이는 것 · 하는 일 |
|---|---|
| 왼쪽 — 세션 카드 | 떠 있는 Claude Code · Codex 세션마다 캐릭터 카드 한 장. 띄운 폴더별로 묶는다. 캐릭터는 일하는 중이면 통통 튀고, 쉬는 중이면 눈을 감고 존다 |
| 카드 내용 | 이름 · 상태 · 대화 제목 · 폴더 · 지금 하는 일(몇 초째) · 마지막 명령(몇 분 전) · 맡은 일 · /check 결과. zellij 칸에서 도는 세션은 카드를 누르면 해당 칸을 선택합니다. Ubuntu에서는 Alt+Tab으로 창을 전환하세요. |
| 머리 줄 | 전체 · 일하는 중 · 쉬는 중 · 확인 필요 필터, 검수 대기, **에러 재개**(네트워크 · 서버 오류로 멈춘 세션에 "계속 진행해" 를 입력), **모두 종료** · **쉬는 세션 종료**(확인 필요 · 에러로 멈춤은 남긴다), **터미널**(앱 아래 셸), 알림, 설정 |
| 폴더 줄 | 그 폴더의 **이 폴더 모두 종료** · **쉬는 세션 종료**(확인 필요 · 에러로 멈춤은 남긴다) |
| 오른쪽 — harness 흐름 | 설정한 저장소마다 최근 3일의 차수. 검수가 끝난 차수는 오늘 것만 보인다. `>` 로 접는다 |
| 차수 카드 | **Worker 실행** · **검수**, 진행 막대, 차수 폴더 열기 · 검수보고서 열기, **떠 있는 Worker N기 종료** |
| Worker 줄 | 이름을 누르면 harness 파일을 연다. 상태 · /check 보내기 · 세션 종료 · (미실행이면) ▶ 실행 |

세션 카드에는 모델, effort, 사용한 컨텍스트(`ctx`)가 표시됩니다. 세션 목록 아래의 **7일 한도 사용률**에는 Claude와 Codex의 사용률이 각각 표시됩니다. 한도를 쓸수록 막대가 차오르고, 모두 쓰면 100%가 됩니다. 사용률이 50%에 도달하면 주황색, 80%에 도달하면 빨간색으로 바뀝니다. 각 CLI의 설치 여부와 연결 상태도 이곳에서 확인할 수 있습니다.

Claude의 `ctx`는 기본적으로 최근 요청의 입력 토큰 수입니다. 터미널과 같은 백분율과 최신 주간 한도를 받으려면 [Claude 상태줄 스크립트](hooks/claude-status.mjs)를 저장하고 Claude 설정의 `statusLine.command`를 `node "스크립트의 절대 경로"`로 지정하세요(`statusLine.type`은 `command`입니다). 기존 상태줄을 사용하시면 기존 명령 앞에 `node "스크립트의 절대 경로" --pipe | `를 붙이세요. Ubuntu와 Windows에서도 Node.js와 스크립트 경로를 같은 방식으로 지정할 수 있습니다. Codex는 세션 기록에서 자동으로 읽습니다.

Claude가 같은 모델로 다음 요청을 처리하는 동안에는 직전 컨텍스트 측정값을 표시합니다. 주간 한도는 초기화 시각이 지나지 않은 기록 중 가장 최근 값을 사용합니다.

카드 상태는 네 가지입니다.

| 상태 | 뜻 |
|---|---|
| 일하는 중 | 답을 만들거나 도구를 돌리는 중. 백그라운드 셸 · 서브에이전트가 끝나기를 기다리는 중도 여기 든다 |
| 쉬는 중 | 입력을 기다린다 |
| 확인 필요 | 질문을 띄웠거나, 아직 `(종료)` 하지 않은 Worker 가 쉬고 있다 — 사람이 볼 차례 |
| 에러로 멈춤 | 네트워크 · 서버 오류로 멈췄다 — 머리 줄 **에러 재개** 로 이어 간다 |

Codex 세션은 대화 제목이 없고(이름은 `codex-{pid}`), 「에러로 멈춤」 · 백그라운드 작업 대기를 알아보지 못해 쉬는 중으로 보입니다.

알림을 켜면 앱 창이 열려 있는 동안 Worker 종료, 확인 요청, /check 결과, 검수 차례를 시스템 알림으로 받습니다. macOS에서는 창을 닫아도 Dock 아이콘에 확인이 필요한 세션과 검수할 차수의 합계가 표시됩니다.

---

## 설정 파일

오른쪽 위 톱니바퀴로 설정 파일을 열 수 있습니다. 변경 사항은 2초 안에 반영됩니다. 아래 예시는 Ubuntu 기준입니다.

- macOS · `~/Library/Application Support/AgentKing/config.json`
- Windows · `%APPDATA%\AgentKing\config.json`
- Ubuntu · `~/.config/AgentKing/config.json` (`XDG_CONFIG_HOME`을 설정했다면 그 아래의 `AgentKing/config.json`을 사용합니다.)

```json
{
  "projects": [
    { "name": "MyApp", "dir": "/home/me/MyApp", "harness": "docs/harness" }
  ],
  "models": [
    { "cli": "claude", "id": "claude-opus-5-5", "label": "Claude · Opus 5.5" },
    { "cli": "codex", "id": "gpt-6.3-astra", "label": "Codex · GPT-6.3 Astra" },
    { "cli": "codex", "id": "gpt-6.2-sol", "label": "Codex · GPT-6.2 Sol" }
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

| 칸 | 뜻 |
|---|---|
| `projects` | 감시할 저장소 — 이름 · 절대 경로 · 저장소 기준 harness 폴더 |
| `models` | 실행 창에서 고르는 모델 — `cli` 는 `claude` 또는 `codex` |
| `programs` | claude · codex · zellij 실행 파일 경로 |
| `codexFlags` | codex 에 붙이는 인자 |
| `staggerSeconds` | Worker 사이 기동 간격(초) |
| `language` | `auto`는 시스템 언어에 따라 한국어나 영어로 표시합니다. `ko` 또는 `en`으로 지정할 수도 있습니다. |

빠진 칸은 기본값으로 채웁니다. 파일이 틀리면 기본값을 쓰고 화면 위에 까닭을 띄웁니다.

---

## 자주 묻는 것

- **앱 없이도 되나요?** 됩니다. 스킬만으로 같은 흐름입니다. 앱은 띄우기와 감시를 대신합니다.
- **Worker 가 질문하고 멈춰 있어요.** 머리 줄 **확인 필요** 필터로 찾습니다. 앱이 띄운(zellij 칸) 세션은 카드를 눌러 칸을 선택하고(Ubuntu에서는 Alt+Tab으로 창을 전환하세요), 그 밖의 세션은 띄운 터미널로 직접 갑니다. 거기서 답합니다.
- **Worker 를 중간에 끝내고 싶어요.** 그 세션에 끝내라고 말하면 그 시점까지 기록하고 멈춥니다. 앱의 세션 종료는 프로세스를 끝내므로 종료보고가 남지 않습니다.
- **두 Worker 가 같은 파일을 고쳐야 해요.** 분배가 피하지 못하면 두 harness 의 「같이 도는 Agent」에 겹친 곳과 먼저 고칠 쪽을 적습니다.
- **여럿이 한 저장소를 써요.** 사람마다 TODO 구역 `## {이름}` 과 harness 폴더 `docs/harness/{이름}/` 를 나눕니다. 설치 때 "여럿이 쓴다" 고 말하면 Claude Code 가 그렇게 준비합니다([docs/install-ko.md](docs/install-ko.md) 4-5).
- **스킬을 내 방식에 맞추고 싶어요.** 프로젝트마다 다른 값은 「AI 작업 설정」에서 바꿉니다. 흐름 자체를 바꾸려면 `~/.claude/skills/` 의 SKILL.md 를 고칩니다. 스킬 업데이트 때 고친 스킬은 덮어쓰기 전에 달라진 곳을 보여 주고 묻습니다.

---

## 업데이트 · 지우기

- **앱 업데이트**: [Releases](https://github.com/withoutthem/agent_king/releases/latest) 에서 새 DMG 를 받아 Applications 의 AgentKing 을 바꿉니다. Ubuntu는 새 .deb를 apt로 설치하고, Windows는 새 설치 파일을 실행합니다. 설정 파일은 그대로 남습니다.
- **스킬 업데이트**: Claude Code 에 "~/agent_king 을 git pull 하고 docs/install-ko.md 「업데이트」대로 해줘".
- **지우기**: Claude Code 에 "~/agent_king/docs/install-ko.md 「지우기」대로 해줘". 프로젝트의 TODO · harness 기록은 지울지 묻습니다.

---

## 소스에서 빌드

```zsh
npm install
npm run install:app   # 빌드 후 /Applications/AgentKing.app 으로 설치
npm run dmg           # 배포용 dist/AgentKing-{버전}-arm64.dmg
npm run dist:win      # Windows 설치 파일 dist/AgentKing-{버전}-win-x64.exe (Mac 에서도 만들 수 있다)
```

Ubuntu amd64에서 Node.js 24와 npm 11로 빌드하려면 다음 명령을 실행하세요.

```bash
sudo apt install build-essential python3
npm ci
npm run dist:linux    # dist/AgentKing-1.6.4-linux-amd64.deb
```

- npm 이 설치 스크립트를 막는 버전이면 Electron 본체를 받지 못합니다. `node_modules/electron/dist` 가 없으면 `node node_modules/electron/install.js` 를 돌립니다.
- `npm run dev` 는 개발 실행, `npm run typecheck` 는 타입 검사입니다.

## 알아 둘 것

- **앱은 Claude Code · Codex 의 로컬 기록 파일을 읽어 세션을 감시합니다**(`~/.claude/sessions` · `~/.claude/projects` · `~/.codex/sessions`). 공식 API 가 아니라서 CLI 버전이 바뀌면 감시가 어긋날 수 있습니다. Claude Code 2.1.339 · Codex CLI 0.174 에서 확인했습니다.
- 스킬과 문서는 한국어입니다. 차수 폴더 이름(`261209-1차`)과 `(종료)` 딱지도 한국어 그대로 씁니다.

## 라이선스

- **개인 사용 — 무료**: 개인이 스스로 골라 쓰는 것은 무료입니다. 회사 업무에 쓰는 것도 괜찮습니다.
- **조직 도입 — 허락 필요**: 회사 · 단체가 공식 도구로 정하거나, 직원에게 쓰도록 지시하거나, 여러 컴퓨터에 일괄 배포하는 것은 허락이 필요합니다.
- **상업적 이용 — 허락 필요**: 돈을 받는 서비스 · 제품에 넣거나 파는 것도 허락이 필요합니다.
- 기준은 **누가 쓰기로 정했는가**입니다. 같은 회사의 여러 사람이 각자 골라 쓰는 것은 개인 사용입니다. 허락이 필요하면 withoutthem@naver.com 으로 메일을 보내 주세요.

전문은 [LICENSE](LICENSE) 에 있습니다.
