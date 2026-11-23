import * as Speech from 'expo-speech';
import { speechService, resolveTranslationAudioLocale } from '../services/speechService';
import { audioService } from '../services/audioService';
import { resetAppConfigForTesting } from '../services/appConfigService';
import { updateSettings } from '../services/settingsService';

describe('speechService', () => {
  beforeEach(() => {
    resetAppConfigForTesting();
    jest.clearAllMocks();
  });

  it('should call Speech.speak with de-DE language and appropriate settings', async () => {
    updateSettings({ ttsVoiceGender: 'female' });
    await speechService.speak('Ich fahre nach Berlin.');

    expect(Speech.speak).toHaveBeenCalledWith(
      'Ich fahre nach Berlin.',
      expect.objectContaining({
        language: 'de-DE',
        pitch: expect.any(Number),
        rate: expect.any(Number),
      }),
    );
  });

  it('should call Speech.speak with male voice when set to male', async () => {
    updateSettings({ ttsVoiceGender: 'male' });
    await speechService.speak('Ich fahre nach Berlin.');

    expect(Speech.speak).toHaveBeenCalledWith(
      'Ich fahre nach Berlin.',
      expect.objectContaining({
        language: 'de-DE',
      }),
    );
  });

  it('should stop speech when stop() is called', async () => {
    await speechService.stop();
    expect(Speech.stop).toHaveBeenCalled();
    expect(speechService.getIsSpeaking()).toBe(false);
  });

  it('should check if male voice is available', async () => {
    const hasMale = await speechService.hasMaleVoiceAvailable();
    expect(typeof hasMale).toBe('boolean');
  });

  it('should play via audio player when audio source is available and not call Speech.speak if it finishes', async () => {
    const onComplete = jest.fn();
    await speechService.speakSentence('fuehren', 's1', 'Er fuehrt das Team.', onComplete);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('should fall back to Speech.speak when audio source is not found', async () => {
    jest.spyOn(audioService, 'getAudioSource').mockResolvedValueOnce(null);

    await speechService.speakSentence('unknown_verb', 's1', 'Ein Beispielsatz.');
    expect(Speech.speak).toHaveBeenCalledWith('Ein Beispielsatz.', expect.any(Object));
  });

  it('should map German UI locale to English for translation audio and keep other locales', () => {
    expect(resolveTranslationAudioLocale('de')).toBe('en');
    expect(resolveTranslationAudioLocale('de-DE')).toBe('en');
    expect(resolveTranslationAudioLocale('ru-RU')).toBe('ru');
    expect(resolveTranslationAudioLocale('en')).toBe('en');
  });

  it('should request subfolder CDN audio in speakTranslation and fall back to localized Speech.speak', async () => {
    updateSettings({ ttsVoiceGender: 'female' });
    const getAudioSpy = jest.spyOn(audioService, 'getAudioSource').mockResolvedValueOnce(null);

    await speechService.speakTranslation('anrufen', 's1', 'de', 'I am calling my mother.');
    expect(getAudioSpy).toHaveBeenCalledWith('en/anrufen_s1_female.m4a');
    expect(Speech.speak).toHaveBeenCalledWith(
      'I am calling my mother.',
      expect.objectContaining({
        language: 'en-US',
      }),
    );

    updateSettings({ ttsVoiceGender: 'male' });
    getAudioSpy.mockResolvedValueOnce(null);
    await speechService.speakTranslation('anrufen', 's1', 'ru-RU', 'Я звоню маме.');
    expect(getAudioSpy).toHaveBeenCalledWith('ru/anrufen_s1_male.m4a');
    expect(Speech.speak).toHaveBeenCalledWith(
      'Я звоню маме.',
      expect.objectContaining({
        language: 'ru-RU',
      }),
    );

    getAudioSpy.mockRestore();
  });

  it('should skip CDN audio lookup and invoke Speech.speak immediately for locales in tts_fallback_translation_locales', async () => {
    updateSettings({ ttsVoiceGender: 'male' });
    const getAudioSpy = jest.spyOn(audioService, 'getAudioSource');

    await speechService.speakTranslation(
      'anrufen',
      's1',
      'fr-FR',
      "J'appelle ma mère ce soir parce que c'est son anniversaire.",
    );

    expect(getAudioSpy).not.toHaveBeenCalled();
    expect(Speech.speak).toHaveBeenCalledWith(
      "J'appelle ma mère ce soir parce que c'est son anniversaire.",
      expect.objectContaining({
        language: 'fr-FR',
      }),
    );

    getAudioSpy.mockRestore();
  });
});
