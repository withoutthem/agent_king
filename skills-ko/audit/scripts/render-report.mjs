import { readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const [folder, input, stage] = process.argv.slice(2);
if (!folder || !input || !['review', 'final'].includes(stage)) {
  throw new Error('차수 폴더, JSON 파일, 단계(review 또는 final)를 지정해 주세요.');
}

const report = JSON.parse(await readFile(input, 'utf8'));
function requireText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(field + '에 내용을 입력해 주세요.');
}
function list(value, field) {
  if (!Array.isArray(value)) throw new Error(field + '에 배열을 입력해 주세요.');
  return value;
}
requireText(report.summary, 'summary');
for (const [field, statuses] of [
  ['harnesses', ['일치', '불일치', '미확인']],
  ['checks', ['통과', '실패', '미실행']],
]) {
  for (const row of list(report[field], field)) {
    requireText(row.name, field + '.name');
    requireText(row.detail, field + '.detail');
    if (!statuses.includes(row.status)) throw new Error(field + ' 판정을 확인해 주세요.');
  }
}
for (const field of ['fixes', 'risks']) {
  for (const item of list(report[field], field)) requireText(item, field);
}
for (const decision of list(report.decisions, 'decisions')) {
  requireText(decision.question, 'question');
  requireText(decision.context, 'context');
  for (const option of list(decision.options, 'options')) requireText(option, 'options');
}

const round = path.basename(path.resolve(folder)).replace(/\((?:done|종료)\)$/, '');
const template = await readFile(new URL('../assets/report.html', import.meta.url), 'utf8');
const marker = '<!--AUDIT_DATA-->';
if (!template.includes(marker)) throw new Error('보고서 양식에 데이터 위치가 없습니다.');
const data = JSON.stringify({ ...report, round, stage }).replaceAll('<', '\\u003c');
const output = path.join(folder, 'audit-report.html');
const temp = output + '.' + randomUUID() + '.tmp';
await writeFile(temp, template.replace(marker, () => data), 'utf8');
await rename(temp, output);
console.log(output);
