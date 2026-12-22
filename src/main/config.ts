import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, win32 } from 'node:path';
import { app } from 'electron';
import { t } from 'i18next';
import { LANGUAGE_SETTINGS, type LanguageSetting } from '../shared/i18n';
import type { ModelChoice } from '../shared/types';
import { executablePath } from './cliInstalled';
import { arr, num, obj, str, type Json } from './json';

/*
 * 설정 파일 — ~/Library/Application Support/AgentKing/config.json.
 * Windows 는 %APPDATA%\AgentKing\config.json.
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
  /** 화면 언어 — auto 는 macOS 언어를 따른다(한국어가 아니면 영어) */
  language: LanguageSetting;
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

/**
 * Windows 기본 실행 파일 위치 — 확인 필요 W8.
 * claude: 네이티브 설치기 · codex: npm 전역 설치(칸 안 PowerShell 이 부르므로 .cmd 여도 된다) · zellij: zellij 문서의 설치 위치.
 * APPDATA · LOCALAPPDATA 가 비어 있으면 홈 폴더 아래 기본 위치로 만든다.
 */
const windowsPrograms = (): Config['programs'] => {
  const appData = process.env.APPDATA || win32.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || win32.join(home, 'AppData', 'Local');
  return {
    claude: win32.join(home, '.local', 'bin', 'claude.exe'),
    codex: win32.join(appData, 'npm', 'codex.cmd'),
    zellij: win32.join(localAppData, 'Zellij', 'zellij.exe'),
  };
};

function defaultPrograms(): Config['programs'] {
  if (process.platform === 'win32') return windowsPrograms();
  if (process.platform === 'linux') return { claude: 'claude', codex: 'codex', zellij: 'zellij' };
  return { claude: `${home}/.local/bin/claude`, codex: '/opt/homebrew/bin/codex', zellij: '/opt/homebrew/bin/zellij' };
}

export const DEFAULT_CONFIG: Config = {
  language: 'auto',
  projects: [],
  models: [
    { cli: 'claude', id: 'claude-opus-5-6', label: 'Claude · Opus 5.6' },
    { cli: 'claude', id: 'claude-fable-5-2', label: 'Claude · Fable 5.2' },
    { cli: 'codex', id: 'gpt-6.3-astra', label: 'Codex · GPT-6.3 Astra' },
    { cli: 'codex', id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
    { cli: 'codex', id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  ],
  programs: defaultPrograms(),
  codexFlags: '-c model_reasoning_effort=high',
  staggerSeconds: 3,
};

/**
 * 1.6.7 까지 설정 파일에 적어 두던 기본 모델 목록들. 이제는 적지 않으므로 더 늘어나지 않는다.
 * 적힌 글자와 그대로 비교하므로 칸 순서(cli · id · label)를 바꾸지 않는다.
 */
const SAVED_DEFAULT_MODELS: ModelChoice[][] = [
  // 1.0.0 ~ 1.6.0
  [
    { cli: 'claude', id: 'claude-opus-5-5', label: 'Claude · Opus 5.5' },
    { cli: 'claude', id: 'claude-fable-5-2', label: 'Claude · Fable 5.2' },
    { cli: 'codex', id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
    { cli: 'codex', id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  ],
  // 1.6.1 ~ 1.6.6
  [
    { cli: 'claude', id: 'claude-opus-5-5', label: 'Claude · Opus 5.5' },
    { cli: 'claude', id: 'claude-fable-5-2', label: 'Claude · Fable 5.2' },
    { cli: 'codex', id: 'gpt-6.3-astra', label: 'Codex · GPT-6.3 Astra' },
    { cli: 'codex', id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
    { cli: 'codex', id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  ],
  // 1.6.7
  [
    { cli: 'claude', id: 'claude-opus-5-6', label: 'Claude · Opus 5.6' },
    { cli: 'claude', id: 'claude-fable-5-2', label: 'Claude · Fable 5.2' },
    { cli: 'codex', id: 'gpt-6.3-astra', label: 'Codex · GPT-6.3 Astra' },
    { cli: 'codex', id: 'gpt-6.2-sol', label: 'Codex · GPT-6.2 Sol' },
    { cli: 'codex', id: 'gpt-6.2-astra', label: 'Codex · GPT-6.2 Astra' },
  ],
];

export const configPath = (): string => join(app.getPath('userData'), 'config.json');

/** models 칸을 빼고 저장한다 — 칸이 없으면 앱의 기본 목록을 쓰므로, 앱을 업데이트하면 새 모델이 바로 보인다 */
const writeWithoutModels = (path: string, data: object): void =>
  writeFileSync(path, `${JSON.stringify({ ...data, models: undefined }, null, 2)}\n`);

const need = <T>(value: T | null, what: string): T => {
  if (value === null) throw new Error(t('main.configInvalid', { what }));
  return value;
};

/** 빠졌으면 기본값(auto), 틀린 값이면 오류 */
const parseLanguage = (value: unknown): LanguageSetting => {
  if (value === undefined) return DEFAULT_CONFIG.language;
  const found = LANGUAGE_SETTINGS.find((setting) => setting === value);
  if (!found) throw new Error(t('main.configLanguage'));
  return found;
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
  if (cli !== 'claude' && cli !== 'codex') throw new Error(t('main.configCli', { index }));
  return { cli, id: need(str(model.id), `models[${index}].id`), label: need(str(model.label), `models[${index}].label`) };
};

/** 빠진 칸은 기본값으로 채운다 */
const parseConfig = (data: Json): Config => {
  const programs = obj(data.programs) ?? {};
  const program = (key: keyof Config['programs']): string => {
    const name = str(programs[key]) ?? DEFAULT_CONFIG.programs[key];
    return process.platform === 'linux' ? executablePath(name) ?? name : name;
  };
  return {
    language: parseLanguage(data.language),
    projects: 'projects' in data ? arr(data.projects).map(parseProject) : DEFAULT_CONFIG.projects,
    models: 'models' in data ? arr(data.models).map(parseModel) : DEFAULT_CONFIG.models,
    programs: {
      claude: program('claude'),
      codex: program('codex'),
      zellij: program('zellij'),
    },
    codexFlags: str(data.codexFlags) ?? DEFAULT_CONFIG.codexFlags,
    staggerSeconds: num(data.staggerSeconds) ?? DEFAULT_CONFIG.staggerSeconds,
  };
};

/**
 * 언어 버튼 — 설정 파일의 language 칸만 바꿔 저장한다. 다른 칸은 읽은 그대로 둔다.
 * 파일이 틀려 못 읽으면 덮어쓰지 않고 그 까닭을 돌려준다(사용자가 고치던 내용을 지우지 않게). 저장했으면 null
 */
export function saveLanguage(setting: LanguageSetting): string | null {
  loadConfig(); // 없으면 기본값으로 만든다
  const path = configPath();
  try {
    const data = need(obj(JSON.parse(readFileSync(path, 'utf8'))), t('main.configFile'));
    writeFileSync(path, `${JSON.stringify({ ...data, language: setting }, null, 2)}\n`);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** 앱을 켤 때 한 번 — 예전 버전이 적어 둔 기본 모델 목록이 그대로면 그 칸만 지운다. 사용자가 고친 목록은 두고, 못 읽는 파일도 건드리지 않는다 */
export function dropSavedDefaultModels(): void {
  const path = configPath();
  if (!existsSync(path)) return;
  try {
    const data = obj(JSON.parse(readFileSync(path, 'utf8')));
    if (!data) return;
    const saved = JSON.stringify(data.models);
    if (SAVED_DEFAULT_MODELS.some((models) => JSON.stringify(models) === saved)) writeWithoutModels(path, data);
  } catch (error) {
    console.error('[config]', error);
  }
}

/** 설정을 읽는다. 파일이 없으면 기본값으로 만들고, 틀렸으면 기본값과 그 까닭을 돌려준다 */
export function loadConfig(): { config: Config; error: string | null } {
  const path = configPath();
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    writeWithoutModels(path, DEFAULT_CONFIG);
    return { config: DEFAULT_CONFIG, error: null };
  }
  try {
    const data = need(obj(JSON.parse(readFileSync(path, 'utf8'))), t('main.configFile'));
    return { config: parseConfig(data), error: null };
  } catch (error) {
    return { config: DEFAULT_CONFIG, error: t('main.configFallback', { reason: (error as Error).message }) };
  }
}
