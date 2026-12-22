// 언어를 가장 먼저 초기화한다 — 다른 모듈이 글을 만들기 전에
import './i18n';
import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, shell, type MenuItemConstructorOptions } from 'electron';
import { t } from 'i18next';
import { isResting } from '../shared/session';
import type { LaunchRequest, Snapshot } from '../shared/types';
import { LANGUAGE_SETTINGS } from '../shared/i18n';
import { configPath, dropSavedDefaultModels, loadConfig, saveLanguage } from './config';
import { killSessions } from './killer';
import { launch } from './launcher';
import { Monitor } from './monitor';
import { openInHarness } from './opener';
import { closeTerminal, openTerminal, resizeTerminal, writeTerminal } from './terminal';
import { focusSession, resumeSessions, sendCheck } from './zellij';

/** 감시 주기 */
const POLL_MS = 2000;

// Codex가 앱을 실행할 때 도구 출력용으로 지정한 NO_COLOR가 터미널과 Worker에 전달되지 않게 합니다.
if (process.env.CODEX_CI === '1' && process.env.CODEX_TOOL_CALL_ID && process.env.NO_COLOR === '1') {
  delete process.env.NO_COLOR;
}

// Windows 알림은 앱 ID 가 있어야 뜬다 — whenReady 전에 한 번. 값은 electron-builder.yml 의 appId 와 같아야 한다
if (process.platform === 'win32') app.setAppUserModelId('local.agentking');

const monitor = new Monitor();
let mainWindow: BrowserWindow | null = null;
let latest: Snapshot | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'AgentKing',
    backgroundColor: '#0e1117',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
    closeTerminal(); // 터미널 화면이 사라졌으니 셸도 끝낸다
  });
  // 화면은 다른 페이지로 가거나 새 창을 열지 않는다
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());

  if (process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
}

/**
 * Electron 기본 겉모습을 AgentKing 것으로 바꾼다.
 * - 메뉴: 기본 메뉴에서 Electron 홈페이지로 가는 「도움말」만 뺐다.
 * - 「AgentKing 에 관하여」: 개발 실행에서 Electron 버전 번호가 괄호로 붙지 않게 한다.
 * - Dock 아이콘: 개발 실행은 Electron 기본 아이콘으로 뜬다. 패키징본은 electron-builder 가 build/icon.icns 를 넣는다.
 */
function applyBranding(): void {
  // 앱 이름 메뉴(appMenu)는 macOS 전용 — Windows 에서는 뺀다
  const appMenu: MenuItemConstructorOptions[] = process.platform === 'darwin' ? [{ role: 'appMenu' }] : [];
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([...appMenu, { role: 'fileMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]),
  );
  app.setAboutPanelOptions({ applicationName: 'AgentKing', applicationVersion: app.getVersion(), version: '' });
  if (!app.isPackaged) app.dock?.setIcon(join(app.getAppPath(), 'build/icon.png'));
}

/** Dock 아이콘 숫자 — 사람을 기다리는 세션 + 검수할 차례인데 검수 세션이 아직 없는 차수 */
const attentionCount = (snapshot: Snapshot): number =>
  snapshot.sessions.filter((session) => session.waiting).length +
  snapshot.projects.flatMap((project) => project.rounds).filter((round) => round.ready && !round.auditSessionId).length;

/** 2초마다 상태를 읽어 화면에 보낸다. 앞 주기가 끝난 뒤에 다음 주기를 잡는다 */
async function poll(): Promise<void> {
  try {
    latest = await monitor.take();
    mainWindow?.webContents.send('snapshot', latest);
    const count = attentionCount(latest);
    app.dock?.setBadge(count > 0 ? String(count) : '');
  } catch (error) {
    console.error('[monitor]', error);
  }
  setTimeout(() => void poll(), POLL_MS);
}

void app.whenReady().then(() => {
  applyBranding();
  dropSavedDefaultModels();
  ipcMain.handle('snapshot:latest', () => latest);
  ipcMain.handle('launch', async (_event, request: LaunchRequest) => {
    // 방금 상태로 판단한다 — 그사이 떠 있게 된 Worker 를 또 띄우지 않게
    const snapshot = await monitor.take();
    return launch(request, loadConfig().config, snapshot);
  });
  ipcMain.handle('kill', async (_event, ids: unknown, restingOnly: unknown) => {
    // 화면이 보낸 id 중 방금 읽은 세션에 있는 것만 끝낸다 — 아무 pid 나 끝내지 않게
    const wanted = new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
    const snapshot = await monitor.take();
    const found = snapshot.sessions.filter((session) => wanted.has(session.id));
    // 「쉬는 세션 종료」는 방금 상태로 다시 고른다 — 창을 연 뒤 일을 시작했거나 사람을 기다리게 된 세션은 남긴다
    const targets = restingOnly === true ? found.filter(isResting) : found;
    const result = await killSessions(targets, loadConfig().config.programs.zellij);
    const skipped = found.length - targets.length;
    if (skipped === 0) return result;
    return { ...result, message: t('main.killSkippedResting', { message: result.message, count: skipped }) };
  });
  ipcMain.handle('check:send', async (_event, id: unknown) => {
    // 프로세스 목록에서 잠깐 빠지면 한 번 더 조회합니다. 전송 자체는 반복하지 않습니다.
    const findSession = async () => (await monitor.take()).sessions.find((candidate) => candidate.id === id);
    const session = (await findSession()) ?? (await findSession());
    if (!session) return { ok: false, message: t('main.sessionNotFound') };
    return sendCheck(session, loadConfig().config.programs.zellij);
  });
  ipcMain.handle('resume:errored', async () => {
    // 방금 상태로 다시 고른다 — 그사이 사람이 이어 간 세션에 또 보내지 않게
    const snapshot = await monitor.take();
    return resumeSessions(
      snapshot.sessions.filter((session) => session.error),
      loadConfig().config.programs.zellij,
    );
  });
  ipcMain.handle('session:focus', (_event, id: unknown) => {
    // 누르자마자 옮겨 가게 방금 보낸 상태(2초 이내)로 찾는다. 그사이 끝난 세션이면 zellij 명령이 실패로 알린다
    const session = latest?.sessions.find((candidate) => candidate.id === id);
    if (!session) return { ok: false, message: t('main.sessionNotFound') };
    return focusSession(session, loadConfig().config.programs.zellij);
  });
  ipcMain.handle('open', (_event, path: unknown) => openInHarness(path, loadConfig().config));
  ipcMain.handle('config:open', async () => {
    loadConfig(); // 없으면 기본값으로 만든다
    await shell.openPath(configPath());
  });
  ipcMain.handle('language:set', async (_event, setting: unknown) => {
    const found = LANGUAGE_SETTINGS.find((candidate) => candidate === setting);
    if (!found) return { ok: false, message: t('main.configLanguage') };
    const error = saveLanguage(found);
    if (error) return { ok: false, message: t('main.languageSaveFailed', { reason: error }) };
    // 다음 주기(2초)를 기다리지 않고 바로 새 언어로 보낸다
    latest = await monitor.take();
    mainWindow?.webContents.send('snapshot', latest);
    return { ok: true, message: '' };
  });
  ipcMain.handle('terminal:open', (event, cols: number, rows: number) => openTerminal(event.sender, cols, rows));
  ipcMain.on('terminal:write', (_event, data: string) => writeTerminal(data));
  ipcMain.on('terminal:resize', (_event, cols: number, rows: number) => resizeTerminal(cols, rows));

  createWindow();
  void poll();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', closeTerminal);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
