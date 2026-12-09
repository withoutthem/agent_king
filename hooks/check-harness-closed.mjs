#!/usr/bin/env node
// Stop 훅(Claude Code · Codex 공통) — 이 세션이 고친 harness 중 「## 종료보고」를 채웠는데
// 파일 이름에 (종료)가 없는 것이 있으면 세션을 끝내지 못하게 돌려보내고 붙이라고 알린다.
//
// 까닭: Worker 가 (종료) 딱지를 자주 빠뜨렸다. AgentKing · /audit 이 이 딱지로 끝을 판단한다.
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
const CLOSED_MARK = '(종료)';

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
  .filter((path) => HARNESS_FILE.test(path) && !basename(path).includes(CLOSED_MARK))
  .filter((path) => existsSync(path) && hasFinalReport(readFileSync(path, 'utf8')));

if (unclosed.length > 0) {
  const list = unclosed.map((path) => `- ${path}`).join('\n');
  const reason = [
    `종료보고를 채운 harness 의 파일 이름에 ${CLOSED_MARK}가 없습니다.`,
    list,
    `파일 이름 끝에 ${CLOSED_MARK}를 붙인 뒤 끝내세요. 예: mv "…/FooAgent.md" "…/FooAgent${CLOSED_MARK}.md"`,
    '아직 작업 중이라 종료보고를 먼저 쓴 것이면 사용자에게 그렇게 알리고 끝내세요.',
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

// 「## 종료보고」 아래(다음 ## 제목 전까지)에 ### 제목 · 빈 줄이 아닌 글이 있으면 채운 것으로 본다
function hasFinalReport(harness) {
  const lines = harness.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+종료보고/.test(line));
  if (start < 0) return false;
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const body = line.trim();
    if (body && !body.startsWith('#') && !/^-?\s*\(Worker 가 채운다\)$/.test(body)) return true;
  }
  return false;
}
