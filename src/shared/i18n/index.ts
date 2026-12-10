import type { InitOptions } from 'i18next';
import { en } from './en';
import { ko } from './ko';

/*
 * 화면 언어 — main · 화면이 같은 문구 표를 쓴다.
 * main 이 설정(language)과 macOS 언어로 언어를 정해 Snapshot 에 실어 보내고, 화면은 그 언어를 따른다.
 */

export type Language = 'en' | 'ko';

/** 설정 파일의 language — auto 는 macOS 언어를 따른다 */
export type LanguageSetting = 'auto' | Language;

export const LANGUAGE_SETTINGS: readonly LanguageSetting[] = ['auto', 'en', 'ko'];

export const resources = {
  en: { translation: en },
  ko: { translation: ko },
} as const;

/**
 * 쓸 언어를 고른다. auto 면 사용자가 고른 첫 언어(예: ko-KR · en-US)를 보고, 한국어가 아니면 영어다.
 * locales = macOS 선호 언어 차례(main: app.getPreferredSystemLanguages(), 화면: navigator.languages)
 */
export const pickLanguage = (setting: LanguageSetting, locales: readonly string[]): Language => {
  if (setting !== 'auto') return setting;
  return locales[0]?.toLowerCase().startsWith('ko') ? 'ko' : 'en';
};

/** main · 화면 공통 초기화 값. initAsync false — 문구가 코드 안에 있어 바로 쓸 수 있다 */
export const i18nOptions = (lng: Language): InitOptions => ({
  resources,
  lng,
  fallbackLng: 'en',
  initAsync: false,
  // 화면은 React 가, main 글은 알림 · 버튼 결과로만 쓰여 HTML 로 바꾸지 않는다
  interpolation: { escapeValue: false },
});
