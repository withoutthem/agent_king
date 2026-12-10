#!/usr/bin/env node
// Stop 훅(Claude Code · Codex 공통) — 이 세션이 고친 harness 중 「## Final report」를 채웠는데
// 파일 이름에 (done)이 없는 것이 있으면 세션을 끝내지 못하게 돌려보내고 붙이라고 알린다.
// 예전 규약(「## 종료보고」 · (종료))으로 쓴 harness 도 같은 뜻으로 읽는다.
//
// 까닭: Worker 가 (done) 딱지를 자주 빠뜨렸다. AgentKing · /audit 이 이 딱지로 끝을 판단한다.
// harness 위치가 docs/harness 아래가 아니면 아래 HARNESS_FILE 을 그 위치에 맞게 고친다.
// 세션 구분: transcript 에서 이 세션이 편집한 파일만 본다.
//   Claude Code = tool_use 의 Edit · Write · MultiEdit 와 그 input.file_path
//   Codex       = apply_patch 본문의 "*** Add File: …" · "*** Update File: …" 머리줄
// 한 번 돌려보낸 뒤 다시 멈추면(stop_hook_active) 막지 않는다 — 끝없이 돌려보내지 않게.

import { existsSync, readFileSync } from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
const PATCH_HEADER = /^\*\*\* (?:Add|Update) File: (.+)$/gm;
const HARNESS_FILE = /[\\/]docs[\\/]harness[\\/].+\.md$/;
const CLOSED_MARK = '(done)';
/** 끝 딱지 — 예전 이름의 (종료)도 끝난 것으로 본다 */
const CLOSED_NAME = /\((?:done|종료)\)/;
/** 종료보고 절 제목 — 예전 제목 「종료보고」도 읽는다 */
const FINAL_REPORT_HEADING = /^##\s+(?:Final report|종료보고)/;
/** 아직 비어 있다는 자리표시 글 */
const PLACEHOLDER = /^-?\s*\((?:Worker fills this in|Worker 가 채운다)\)$/;

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const transcript = input.transcript_path;
if (input.stop_hook_active || !transcript || !existsSync(transcript)) process.exit(0);

const text = readFileSync(transcript, 'utf8');
if (!text.includes('harness')) process.exit(0);

const editedPaths = new Set();
for (const line of text.split('\n')) {
  if (!line.includes('harness')) continue;
  try {
    collectEditedPaths(JSON.parse(line));
  } catch {
    // 깨진 줄은 건너뛴다
  }
}

const baseDir = input.cwd || process.cwd();
const unclosed = [...editedPaths]
  .map((path) => (isAbsolute(path) ? path : resolve(baseDir, path)))
  .filter((path) => HARNESS_FILE.test(path) && !CLOSED_NAME.test(basename(path)))
  .filter((path) => existsSync(path) && hasFinalReport(readFileSync(path, 'utf8')));

if (unclosed.length > 0) {
  const list = unclosed.map((path) => `- ${path}`).join('\n');
  const reason = [
    `These harness files have a filled-in final report but no ${CLOSED_MARK} in the file name.`,
    list,
    `Add ${CLOSED_MARK} to the end of the file name, then finish. Example: mv "…/FooAgent.md" "…/FooAgent${CLOSED_MARK}.md"`,
    'If you wrote the final report early and are still working, tell the user so, then finish.',
  ].join('\n');
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
}

// 기록 한 줄을 끝까지 훑어 편집한 파일 경로를 모은다
function collectEditedPaths(value) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(PATCH_HEADER)) editedPaths.add(match[1].trim());
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (value.type === 'tool_use' && EDIT_TOOLS.has(value.name) && typeof value.input?.file_path === 'string') {
    editedPaths.add(value.input.file_path);
  }
  for (const child of Object.values(value)) collectEditedPaths(child);
}

// 「## Final report」 아래(다음 ## 제목 전까지)에 ### 제목 · 빈 줄이 아닌 글이 있으면 채운 것으로 본다
function hasFinalReport(harness) {
  const lines = harness.split(/\r?\n/);
  const start = lines.findIndex((line) => FINAL_REPORT_HEADING.test(line));
  if (start < 0) return false;
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const body = line.trim();
    if (body && !body.startsWith('#') && !PLACEHOLDER.test(body)) return true;
  }
  return false;
}
