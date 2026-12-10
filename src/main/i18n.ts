import { app } from 'electron';
import i18next from 'i18next';
import { i18nOptions, pickLanguage, type Language, type LanguageSetting } from '../shared/i18n';

/*
 * main 의 언어. 이 파일을 불러오면 영어로 초기화하고, syncLanguage 가 설정 · macOS 언어에 맞춘다.
 * main 의 글(버튼 결과 · 오류 · 「지금 하는 일」)은 i18next 의 t 로 만든다.
 */

void i18next.init(i18nOptions('en'));

/** 설정(language)과 macOS 선호 언어로 main 언어를 맞추고 그 언어를 돌려준다. 설정을 고치면 다음 주기(2초)부터 바뀐다 */
export const syncLanguage = (setting: LanguageSetting): Language => {
  const language = pickLanguage(setting, app.getPreferredSystemLanguages());
  if (i18next.language !== language) void i18next.changeLanguage(language);
  return language;
};
