import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { shell } from 'electron';
import { t } from 'i18next';
import type { LaunchResult } from '../shared/types';
import type { Config } from './config';

/** root 안의 경로인가 — 한글 경로는 NFC · NFD 가 섞일 수 있어 맞춰 견준다 */
const isInside = (path: string, root: string): boolean => {
  const rel = relative(root.normalize('NFC'), path.normalize('NFC'));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

/** harness 파일 · 차수 폴더 · 검수보고서를 기본 앱으로 연다(md 는 편집기, 폴더는 Finder, html 은 브라우저). 설정한 harness 폴더 밖은 열지 않는다 */
export async function openInHarness(target: unknown, config: Config): Promise<LaunchResult> {
  if (typeof target !== 'string' || !isAbsolute(target)) return { ok: false, message: t('main.openInvalid') };
  const path = resolve(target);
  const allowed = config.projects.some((project) => isInside(path, join(project.dir, project.harness)));
  if (!allowed || !existsSync(path)) return { ok: false, message: t('main.openInvalidPath', { path }) };
  const error = await shell.openPath(path);
  return error ? { ok: false, message: t('main.openFailed', { reason: error }) } : { ok: true, message: '' };
}
