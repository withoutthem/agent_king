import type { Messages } from './en';

/** t('열쇠') 를 타입으로 확인한다 — 없는 열쇠를 쓰면 typecheck 가 실패한다 */
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: Messages };
  }
}
