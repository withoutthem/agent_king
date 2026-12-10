import { readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const [folder, input, stage] = process.argv.slice(2);
if (!folder || !input || !['review', 'final'].includes(stage)) {
  throw new Error('Give the round folder, the JSON file and the stage (review or final).');
}

const report = JSON.parse(await readFile(input, 'utf8'));
function requireText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(field + ' must have text.');
}
function list(value, field) {
  if (!Array.isArray(value)) throw new Error(field + ' must be an array.');
  return value;
}
requireText(report.summary, 'summary');
for (const [field, statuses] of [
  ['harnesses', ['match', 'mismatch', 'unconfirmed']],
  ['checks', ['pass', 'fail', 'not run']],
]) {
  for (const row of list(report[field], field)) {
    requireText(row.name, field + '.name');
    requireText(row.detail, field + '.detail');
    if (!statuses.includes(row.status)) throw new Error(field + '.status must be one of: ' + statuses.join(', '));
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
if (!template.includes(marker)) throw new Error('The report template has no data marker.');
const data = JSON.stringify({ ...report, round, stage }).replaceAll('<', '\\u003c');
const output = path.join(folder, 'audit-report.html');
const temp = output + '.' + randomUUID() + '.tmp';
await writeFile(temp, template.replace(marker, () => data), 'utf8');
await rename(temp, output);
console.log(output);
