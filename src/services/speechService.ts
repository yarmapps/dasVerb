import type { Voice } from 'expo-speech';
import { Platform } from 'react-native';
import { createAudioPlayer, AudioPlayer } from 'expo-audio';
import { shouldUseTtsFallbackForTranslationLocale } from './appConfigService';
import { getSettings } from './settingsService';
import { createStorage } from './storageService';
import { audioService } from './audioService';

const voiceCache = createStorage('app-speech-voice-cache');
const RESOLVED_MALE_VOICE_KEY = 'resolved-male-de-de';

const GERMAN_MALE_NAMES = ['martin', 'markus', 'yannick', 'viktor', 'daniel', 'stefan', 'niko'];
const GERMAN_FEMALE_NAMES = ['anna', 'helena', 'petra', 'elena', 'katja', 'steffi', 'marlene'];

const IOS_FEMALE_VOICE_ID = 'com.apple.voice.compact.de-DE.Anna';

const ANDROID_FEMALE_HINTS = ['-x-dec-', '-x-dee-', '-x-deg-'];
const ANDROID_MALE_HINTS = ['-x-deb-', '-x-ded-', '-x-def-'];

const LOCALE_TO_BCP47: Record<string, string> = {
  en: 'en-US',
  de: 'de-DE',
  ru: 'ru-RU',
  uk: 'uk-UA',
  es: 'es-ES',
  fr: 'fr-FR',
  tr: 'tr-TR',
  it: 'it-IT',
  pt: 'pt-PT',
  nl: 'nl-NL',
  pl: 'pl-PL',
  cs: 'cs-CZ',
  sk: 'sk-SK',
  sl: 'sl-SI',
  hr: 'hr-HR',
  hu: 'hu-HU',
  ro: 'ro-RO',
  el: 'el-GR',
  vi: 'vi-VN',
  id: 'id-ID',
  ar: 'ar-SA',
  fa: 'fa-IR',
};

/**
 * Resolves the translation audio subfolder / locale for a UI language code.
 * German interface users see English translations, so `'de'` maps to `'en'`.
 */
export function resolveTranslationAudioLocale(locale: string): string {
  const baseLocale = locale.split('-')[0].toLowerCase().trim();
  if (!baseLocale || baseLocale === 'de') {
    return 'en';
  }
  return baseLocale;
}

function getSpeechModule(): typeof import('expo-speech') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-speech');
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('[SpeechService] Native ExpoSpeech module is not available:', error);
    return null;
  }
}

class SpeechService {
  private isSpeaking = false;
  private cachedVoices: Voice[] | null = null;
  private currentPlayer: AudioPlayer | null = null;
  private playbackWatchdogTimeout: ReturnType<typeof setTimeout> | null = null;
  private playbackToken = 0;

  private async getGermanVoiceIdentifier(
    gender: 'male' | 'female',
  ): Promise<{ identifier: string | undefined; isExactGenderMatch: boolean }> {
    if (Platform.OS === 'ios' && gender === 'female') {
      return { identifier: IOS_FEMALE_VOICE_ID, isExactGenderMatch: true };
    }

    if (Platform.OS === 'ios' && gender === 'male') {
      const cached = voiceCache.getString(RESOLVED_MALE_VOICE_KEY);
      if (cached !== undefined) {
        if (cached === '') {
          return { identifier: IOS_FEMALE_VOICE_ID, isExactGenderMatch: false };
        }
        return { identifier: cached, isExactGenderMatch: true };
      }
    }

    const iosFallback =
      Platform.OS === 'ios'
        ? { identifier: IOS_FEMALE_VOICE_ID, isExactGenderMatch: false }
        : { identifier: undefined, isExactGenderMatch: false };

    const result = await this.enumerateAndMatchGermanVoice(gender, iosFallback);

    if (Platform.OS === 'ios' && gender === 'male') {
      const toStore = result.isExactGenderMatch ? (result.identifier ?? '') : '';
      voiceCache.set(RESOLVED_MALE_VOICE_KEY, toStore);
    }

    return result;
  }

  private async enumerateAndMatchGermanVoice(
    gender: 'male' | 'female',
    iosFallback: { identifier: string | undefined; isExactGenderMatch: boolean },
  ): Promise<{ identifier: string | undefined; isExactGenderMatch: boolean }> {
    try {
      const speech = getSpeechModule();
      if (!speech) {
        return iosFallback;
      }

      if (!this.cachedVoices || this.cachedVoices.length === 0) {
        this.cachedVoices = await speech.getAvailableVoicesAsync();
      }

      const germanVoices = this.cachedVoices.filter(v => v.language.startsWith('de'));
      if (germanVoices.length === 0) {
        return iosFallback;
      }

      const knownNames = gender === 'male' ? GERMAN_MALE_NAMES : GERMAN_FEMALE_NAMES;

      const genderMatch = germanVoices.find(
        v => (v as unknown as { gender?: string }).gender === gender,
      );
      if (genderMatch) return { identifier: genderMatch.identifier, isExactGenderMatch: true };

      const knownMatch = germanVoices.find(v =>
        knownNames.some(name => v.name.toLowerCase().includes(name)),
      );
      if (knownMatch) return { identifier: knownMatch.identifier, isExactGenderMatch: true };

      const idMatch = germanVoices.find(v =>
        knownNames.some(name => v.identifier.toLowerCase().includes(name)),
      );
      if (idMatch) return { identifier: idMatch.identifier, isExactGenderMatch: true };

      const keyword = gender === 'male' ? 'male' : 'female';
      const keywordMatch = germanVoices.find(
        v => v.name.toLowerCase().includes(keyword) || v.identifier.toLowerCase().includes(keyword),
      );
      if (keywordMatch) return { identifier: keywordMatch.identifier, isExactGenderMatch: true };

      const hints = gender === 'female' ? ANDROID_FEMALE_HINTS : ANDROID_MALE_HINTS;
      const hintMatch = germanVoices.find(v =>
        hints.some(hint => v.identifier.toLowerCase().includes(hint)),
      );
      if (hintMatch) return { identifier: hintMatch.identifier, isExactGenderMatch: true };

      if (Platform.OS === 'ios') return iosFallback;
      return { identifier: germanVoices[0].identifier, isExactGenderMatch: false };
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[SpeechService] Failed to resolve German voice:', error);
      return iosFallback;
    }
  }

  async speak(text: string, onComplete?: () => void, language = 'de-DE'): Promise<void> {
    this.playbackToken += 1;
    const token = this.playbackToken;
    this.cleanupPlayer();

    try {
      const speech = getSpeechModule();
      if (!speech) {
        this.isSpeaking = false;
        onComplete?.();
        return;
      }

      if (this.isSpeaking) {
        await speech.stop();
      }

      if (token !== this.playbackToken) {
        return;
      }

      this.isSpeaking = true;

      if (!language.startsWith('de')) {
        speech.speak(text, {
          language,
          rate: 0.95,
          onDone: () => {
            if (token === this.playbackToken) {
              this.isSpeaking = false;
              onComplete?.();
            }
          },
          onStopped: () => {
            if (token === this.playbackToken) {
              this.isSpeaking = false;
            }
          },
          onError: () => {
            if (token === this.playbackToken) {
              this.isSpeaking = false;
              onComplete?.();
            }
          },
        });
        return;
      }

      const { ttsVoiceGender } = getSettings();
      const gender = ttsVoiceGender || 'male';

      const { identifier: voiceId, isExactGenderMatch } =
        await this.getGermanVoiceIdentifier(gender);

      if (token !== this.playbackToken || !this.isSpeaking) {
        return;
      }

      let pitch: number;
      let rate: number;
      if (isExactGenderMatch) {
        pitch = gender === 'female' ? 1.05 : 0.95;
        rate = 0.85;
      } else {
        pitch = gender === 'female' ? 1.3 : 0.5;
        rate = gender === 'female' ? 0.85 : 0.78;
      }

      speech.speak(text, {
        language: 'de-DE',
        ...(voiceId ? { voice: voiceId } : {}),
        pitch,
        rate,
        onDone: () => {
          if (token === this.playbackToken) {
            this.isSpeaking = false;
            onComplete?.();
          }
        },
        onStopped: () => {
          if (token === this.playbackToken) {
            this.isSpeaking = false;
          }
        },
        onError: () => {
          if (token === this.playbackToken) {
            this.isSpeaking = false;
            onComplete?.();
          }
        },
      });
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Failed to speak text:', error);
      if (token === this.playbackToken) {
        this.isSpeaking = false;
        onComplete?.();
      }
    }
  }

  private cleanupPlayer(): void {
    if (this.playbackWatchdogTimeout) {
      clearTimeout(this.playbackWatchdogTimeout);
      this.playbackWatchdogTimeout = null;
    }
    if (this.currentPlayer) {
      try {
        this.currentPlayer.pause();
        this.currentPlayer.remove();
      } catch {
        // ignore
      }
      this.currentPlayer = null;
    }
  }

  private async playCdnFileWithFallback(
    fileName: string,
    fallbackText: string,
    fallbackLanguage: string,
    onComplete?: () => void,
  ): Promise<void> {
    this.playbackToken += 1;
    const token = this.playbackToken;

    this.cleanupPlayer();
    const speech = getSpeechModule();
    if (speech) {
      try {
        await speech.stop();
      } catch {
        // ignore
      }
    }

    if (token !== this.playbackToken) {
      return;
    }

    this.isSpeaking = true;

    try {
      const source = await audioService.getAudioSource(fileName);
      if (token !== this.playbackToken || !this.isSpeaking) {
        return;
      }

      if (!source) {
        await this.speak(fallbackText, onComplete, fallbackLanguage);
        return;
      }

      this.currentPlayer = createAudioPlayer({ uri: source.uri });

      let hasHandledAttempt = false;

      // Watchdog only fires if player fails to load or start playing within timeout.
      const watchdogDelay = process.env.NODE_ENV === 'test' ? 50 : 3000;
      this.playbackWatchdogTimeout = setTimeout(() => {
        if (token !== this.playbackToken || hasHandledAttempt || !this.isSpeaking) {
          return;
        }
        hasHandledAttempt = true;
        this.cleanupPlayer();
        void this.speak(fallbackText, onComplete, fallbackLanguage);
      }, watchdogDelay);
      if (
        this.playbackWatchdogTimeout &&
        typeof this.playbackWatchdogTimeout.unref === 'function'
      ) {
        this.playbackWatchdogTimeout.unref();
      }

      if (typeof this.currentPlayer.addListener === 'function') {
        this.currentPlayer.addListener('playbackStatusUpdate', status => {
          if (token !== this.playbackToken || hasHandledAttempt) {
            return;
          }

          // If track successfully loaded or started playing, cancel initial load watchdog
          if ((status.isLoaded || status.playing) && this.playbackWatchdogTimeout) {
            clearTimeout(this.playbackWatchdogTimeout);
            this.playbackWatchdogTimeout = null;
          }

          if (status.didJustFinish) {
            hasHandledAttempt = true;
            this.cleanupPlayer();
            this.isSpeaking = false;
            onComplete?.();
          } else if (
            (status as unknown as { error?: unknown }).error ||
            status.playbackState === 'failed'
          ) {
            hasHandledAttempt = true;
            this.cleanupPlayer();
            void this.speak(fallbackText, onComplete, fallbackLanguage);
          }
        });
      }

      this.currentPlayer.play();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn(`[SpeechService] Failed to play CDN audio ${fileName}, falling back:`, error);
      if (token !== this.playbackToken) {
        return;
      }
      this.cleanupPlayer();
      await this.speak(fallbackText, onComplete, fallbackLanguage);
    }
  }

  /**
   * Speaks a German sentence by prioritizing high-quality CDN audio (with local cache),
   * and automatically falling back to device TTS if offline or unavailable.
   */
  async speakSentence(
    verbId: string,
    sentenceId: string,
    text: string,
    onComplete?: () => void,
  ): Promise<void> {
    const { ttsVoiceGender } = getSettings();
    const gender = ttsVoiceGender || 'female';
    const fileName = `${verbId}_${sentenceId}_${gender}.m4a`;
    await this.playCdnFileWithFallback(fileName, text, 'de-DE', onComplete);
  }

  /**
   * Speaks a sentence translation in the user's selected locale (using `'en'` when UI locale is `'de'`),
   * prioritizing cached/CDN subfolder audio and falling back to device TTS.
   */
  async speakTranslation(
    verbId: string,
    sentenceId: string,
    locale: string,
    text: string,
    onComplete?: () => void,
  ): Promise<void> {
    const trimmedText = text.trim();
    if (!trimmedText) {
      onComplete?.();
      return;
    }

    const resolvedLocale = resolveTranslationAudioLocale(locale);
    const fallbackLanguage = LOCALE_TO_BCP47[resolvedLocale] || 'en-US';

    if (shouldUseTtsFallbackForTranslationLocale(resolvedLocale)) {
      await this.speak(trimmedText, onComplete, fallbackLanguage);
      return;
    }

    const { ttsVoiceGender } = getSettings();
    const gender = ttsVoiceGender || 'female';
    const fileName = `${resolvedLocale}/${verbId}_${sentenceId}_${gender}.m4a`;

    await this.playCdnFileWithFallback(fileName, trimmedText, fallbackLanguage, onComplete);
  }

  async stop(): Promise<void> {
    this.playbackToken += 1;
    try {
      this.isSpeaking = false;
      this.cleanupPlayer();
      const speech = getSpeechModule();
      if (speech) {
        await speech.stop();
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Failed to stop speech:', error);
    }
  }

  getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  async hasMaleVoiceAvailable(): Promise<boolean> {
    if (Platform.OS === 'ios') {
      this.cachedVoices = null;
      const result = await this.enumerateAndMatchGermanVoice('male', {
        identifier: IOS_FEMALE_VOICE_ID,
        isExactGenderMatch: false,
      });
      voiceCache.set(
        RESOLVED_MALE_VOICE_KEY,
        result.isExactGenderMatch ? (result.identifier ?? '') : '',
      );
      return result.isExactGenderMatch;
    }
    const { isExactGenderMatch } = await this.getGermanVoiceIdentifier('male');
    return isExactGenderMatch;
  }
}

export const speechService = new SpeechService();
