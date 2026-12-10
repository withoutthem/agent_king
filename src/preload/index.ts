import { contextBridge, ipcRenderer, webFrame, type IpcRendererEvent } from 'electron';
import type { AgentKingBridge, Snapshot } from '../shared/types';

/** main 이 보내는 이벤트를 듣는다. IPC 이벤트 객체는 화면으로 넘기지 않는다. 돌려준 함수를 부르면 그만 듣는다 */
const listen = <T>(channel: string, callback: (value: T) => void): (() => void) => {
  const listener = (_event: IpcRendererEvent, value: T) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

const bridge: AgentKingBridge = {
  latest: () => ipcRenderer.invoke('snapshot:latest'),
  onSnapshot: (callback) => listen<Snapshot>('snapshot', callback),
  launch: (request) => ipcRenderer.invoke('launch', request),
  kill: (ids, restingOnly) => ipcRenderer.invoke('kill', ids, restingOnly),
  sendCheck: (id) => ipcRenderer.invoke('check:send', id),
  resumeErrored: () => ipcRenderer.invoke('resume:errored'),
  focusSession: (id) => ipcRenderer.invoke('session:focus', id),
  open: (path) => ipcRenderer.invoke('open', path),
  openConfig: () => ipcRenderer.invoke('config:open'),
  setLanguage: (setting) => ipcRenderer.invoke('language:set', setting),
  zoomFactor: () => webFrame.getZoomFactor(),
  terminal: {
    open: (cols, rows) => ipcRenderer.invoke('terminal:open', cols, rows),
    write: (data) => ipcRenderer.send('terminal:write', data),
    resize: (cols, rows) => ipcRenderer.send('terminal:resize', cols, rows),
    onData: (callback) => listen<string>('terminal:data', callback),
    onExit: (callback) => listen<void>('terminal:exit', () => callback()),
  },
};

contextBridge.exposeInMainWorld('agentKing', bridge);
