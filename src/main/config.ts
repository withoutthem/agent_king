import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import type { ModelChoice } from '../shared/types';
import { arr, num, obj, str, type Json } from './json';

/*
 * 설정 파일 — ~/Library/Application Support/AgentKing/config.json.
 * 처음 켤 때 기본값으로 만든다(저장소 목록은 비어 있다 — 사용자가 채운다). 고치면 다음 주기(2초)부터 반영된다.
 */

export interface ProjectConfig {
  name: string;
  /** 저장소 폴더(절대 경로) */
  dir: string;
  /** 저장소 기준 harness 폴더 */
  harness: string;
}

export interface Config {
  projects: ProjectConfig[];
  models: ModelChoice[];
  /** 실행 파일 경로 */
  programs: { claude: string; codex: string; zellij: string };
  /** codex 실행에 붙이는 인자 */
  codexFlags: string;
  /** Worker 사이 기동 간격(초) — 한꺼번에 뜨면 IntelliJ MCP 가 안 붙던 문제 완화 */
  staggerSeconds: number;
}

const home = homedir();

export const DEFAULT_CONFIG: Config = {
  projects: [],
  models: [
    { cli: 'claude', id: 'claude-opus-5-5', label: 'Claude · Opus 5.5' },
    { cli: 'claude', id: 'claude-fable-5-2', label: 'Claude · Fable 5.2' },
    { cli: 'codex', id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
    { cli: 'codex', id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  ],
  programs: { claude: `${home}/.local/bin/claude`, codex: '/opt/homebrew/bin/codex', zellij: '/opt/homebrew/bin/zellij' },
  codexFlags: '-c model_reasoning_effort=high',
  staggerSeconds: 3,
};

export const configPath = (): string => join(app.getPath('userData'), 'config.json');

const need = <T>(value: T | null, what: string): T => {
  if (value === null) throw new Error(`${what} 값이 없거나 모양이 틀립니다`);
  return value;
};

const parseProject = (value: unknown, index: number): ProjectConfig => {
  const project = need(obj(value), `projects[${index}]`);
  return {
    name: need(str(project.name), `projects[${index}].name`),
    dir: need(str(project.dir), `projects[${index}].dir`),
    harness: need(str(project.harness), `projects[${index}].harness`),
  };
};

const parseModel = (value: unknown, index: number): ModelChoice => {
  const model = need(obj(value), `models[${index}]`);
  const cli = str(model.cli);
  if (cli !== 'claude' && cli !== 'codex') throw new Error(`models[${index}].cli 는 claude 나 codex 여야 합니다`);
  return { cli, id: need(str(model.id), `models[${index}].id`), label: need(str(model.label), `models[${index}].label`) };
};

/** 빠진 칸은 기본값으로 채운다 */
const parseConfig = (data: Json): Config => {
  const programs = obj(data.programs) ?? {};
  return {
    projects: 'projects' in data ? arr(data.projects).map(parseProject) : DEFAULT_CONFIG.projects,
    models: 'models' in data ? arr(data.models).map(parseModel) : DEFAULT_CONFIG.models,
    programs: {
      claude: str(programs.claude) ?? DEFAULT_CONFIG.programs.claude,
      codex: str(programs.codex) ?? DEFAULT_CONFIG.programs.codex,
      zellij: str(programs.zellij) ?? DEFAULT_CONFIG.programs.zellij,
    },
    codexFlags: str(data.codexFlags) ?? DEFAULT_CONFIG.codexFlags,
    staggerSeconds: num(data.staggerSeconds) ?? DEFAULT_CONFIG.staggerSeconds,
  };
};

/** 설정을 읽는다. 파일이 없으면 기본값으로 만들고, 틀렸으면 기본값과 그 까닭을 돌려준다 */
export function loadConfig(): { config: Config; error: string | null } {
  const path = configPath();
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`);
    return { config: DEFAULT_CONFIG, error: null };
  }
  try {
    const data = need(obj(JSON.parse(readFileSync(path, 'utf8'))), '설정 파일');
    return { config: parseConfig(data), error: null };
  } catch (error) {
    return { config: DEFAULT_CONFIG, error: `설정 파일을 못 읽어 기본값을 씁니다 — ${(error as Error).message}` };
  }
}
