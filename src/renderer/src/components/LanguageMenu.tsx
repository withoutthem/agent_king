import { useState } from 'react';
import CheckRounded from '@mui/icons-material/CheckRounded';
import TranslateOutlined from '@mui/icons-material/TranslateOutlined';
import { Button, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { Language, LanguageSetting } from '../../../shared/i18n';
import type { LaunchResult } from '../../../shared/types';

/** 언어 이름은 그 언어로 쓴다 — 지금 화면 언어를 못 읽어도 찾을 수 있게 */
const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ko: '한국어' };

interface Props {
  /** 지금 쓰는 언어(버튼 글) */
  language: Language;
  /** 설정 파일의 값(메뉴의 체크 표시) */
  setting: LanguageSetting;
  /** 저장하지 못했을 때 알린다 */
  onFail: (result: LaunchResult) => void;
}

/** 머리 줄 언어 버튼 — 고르면 설정 파일 language 에 저장하고 바로 바뀐다 */
export function LanguageMenu({ language, setting, onFail }: Props) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const choose = async (next: LanguageSetting) => {
    setAnchor(null);
    if (next === setting) return;
    const result = await window.agentKing.setLanguage(next);
    if (!result.ok) onFail(result);
  };

  const options: { value: LanguageSetting; label: string }[] = [
    { value: 'auto', label: t('header.languageAuto') },
    { value: 'en', label: LANGUAGE_NAMES.en },
    { value: 'ko', label: LANGUAGE_NAMES.ko },
  ];

  return (
    <>
      <Tooltip title={t('header.language')}>
        <Button size="small" variant="outlined" startIcon={<TranslateOutlined />} onClick={(event) => setAnchor(event.currentTarget)}>
          {language.toUpperCase()}
        </Button>
      </Tooltip>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {options.map((option) => (
          <MenuItem key={option.value} dense selected={option.value === setting} onClick={() => void choose(option.value)}>
            <ListItemIcon>{option.value === setting && <CheckRounded fontSize="small" />}</ListItemIcon>
            <ListItemText>{option.label}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
