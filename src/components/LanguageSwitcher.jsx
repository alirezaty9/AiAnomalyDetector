import React from 'react';
import { useTranslation } from 'react-i18next';

export default function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'fa' : 'en';
    i18n.changeLanguage(newLang);
  };

  return (
    <button
      onClick={toggleLanguage}
      className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg font-medium shadow-lg transition-all transform hover:scale-105 flex items-center gap-2"
      title={i18n.language === 'en' ? 'Switch to Persian' : 'تغییر به انگلیسی'}
    >
      <span className="text-lg">🌐</span>
      <span>{i18n.language === 'en' ? 'فارسی' : 'English'}</span>
    </button>
  );
}
