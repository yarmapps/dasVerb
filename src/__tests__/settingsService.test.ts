import {
  getSettings,
  updateSettings,
  resetAllSettings,
  getNativeLanguage,
  getIsLanguageSelected,
  updateLanguageSettings,
} from '../services/settingsService';

describe('settingsService with MMKV', () => {
  it('should return default settings initially', () => {
    const settings = getSettings();
    expect(settings).toBeDefined();
    expect(settings.soundEffects).toBe(true);
    expect(settings.notifications).toBe(true);
    expect(settings.themeMode).toBe('system');
    expect(settings.speakOnCorrectAnswer).toBe(true);
    expect(settings.speakTranslationOnQuestion).toBe(true);
    expect(settings.ttsVoiceGender).toBe('male');
    expect(settings.quizInputMode).toBe('choice');
  });

  it('should update and reset settings properly', () => {
    updateSettings({
      soundEffects: false,
      themeMode: 'dark',
      speakOnCorrectAnswer: false,
      speakTranslationOnQuestion: false,
      ttsVoiceGender: 'male',
      quizInputMode: 'type_in',
    });
    const settings = getSettings();
    expect(settings.soundEffects).toBe(false);
    expect(settings.themeMode).toBe('dark');
    expect(settings.speakOnCorrectAnswer).toBe(false);
    expect(settings.speakTranslationOnQuestion).toBe(false);
    expect(settings.ttsVoiceGender).toBe('male');
    expect(settings.quizInputMode).toBe('type_in');

    resetAllSettings();
    expect(getSettings().speakTranslationOnQuestion).toBe(true);
  });

  it('should manage language settings properly', () => {
    expect(getIsLanguageSelected()).toBe(false);
    expect(getNativeLanguage()).toBeNull();

    updateLanguageSettings(true, 'en');
    expect(getIsLanguageSelected()).toBe(true);
    expect(getNativeLanguage()).toBe('en');

    updateLanguageSettings(true, 'ru');
    expect(getIsLanguageSelected()).toBe(true);
    expect(getNativeLanguage()).toBe('ru');
  });
});
