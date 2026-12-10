import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { i18nOptions, pickLanguage } from '../../shared/i18n';

/*
 * 화면 언어. 첫 Snapshot 이 오기 전에는 macOS 언어(navigator.languages)로 그리고,
 * 그 뒤로는 main 이 Snapshot 에 실어 보낸 언어(설정 language 반영)를 따른다 — App.tsx.
 */
void i18next.use(initReactI18next).init(i18nOptions(pickLanguage('auto', navigator.languages)));
