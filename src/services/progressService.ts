import { createStorage } from './storageService';

export type VerbProgressStatus = 'uncompleted' | 'bronze' | 'silver' | 'trophy';

export interface VerbProgress {
  score: number;
  status: VerbProgressStatus;
  lastPracticedAt?: number;
}

const progressStorage = createStorage('verb_progress');
const sentenceErrorsStorage = createStorage('sentence_error_stats');
const checkpointStorage = createStorage('checkpoint_progress');
const prefixLevelsStorage = createStorage('prefix_levels_progress');
const conjugationLevelsStorage = createStorage('conjugation_levels_progress');
const verbFormsLevelsStorage = createStorage('verb_forms_levels_progress');
const prepositionLevelsStorage = createStorage('preposition_levels_progress');

export function calculateVerbStatus(score: number): VerbProgressStatus {
  if (score < 60) return 'uncompleted';
  if (score < 80) return 'bronze';
  if (score < 100) return 'silver';
  return 'trophy';
}

function getAlternativeKeys(key: string): string[] {
  const keys = new Set<string>();
  const cleanKey = key.trim();
  keys.add(cleanKey);
  keys.add(cleanKey.toLowerCase());

  // Транслитерация умлаутов (können -> koennen, hängen -> haengen)
  const transliterated = cleanKey
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
  keys.add(transliterated);

  // Обратная транслитерация (koennen -> können, haengen -> hängen)
  const detransliterated = cleanKey
    .toLowerCase()
    .replace(/ae/g, 'ä')
    .replace(/oe/g, 'ö')
    .replace(/ue/g, 'ü')
    .replace(/ss/g, 'ß');
  keys.add(detransliterated);

  return Array.from(keys);
}

export interface SentenceProgressStats {
  attempts: number;
  correct: number;
  incorrect: number;
  consecutiveCorrect?: number;
}

export interface VerbProgressSnapshot {
  verbProgress: Record<string, VerbProgress>;
  sentenceErrors: Record<string, SentenceProgressStats>;
  checkpointProgress: Record<string, VerbProgress>;
  prefixLevelsProgress: Record<string, VerbProgress>;
  conjugationLevelsProgress: Record<string, VerbProgress>;
  verbFormsLevelsProgress: Record<string, VerbProgress>;
  prepositionLevelsProgress: Record<string, VerbProgress>;
}

function parseStorageRecords<T>(
  storageInstance: ReturnType<typeof createStorage>,
): Record<string, T> {
  const allKeys = storageInstance.getAllKeys();
  const records: Record<string, T> = {};
  for (const key of allKeys) {
    const raw = storageInstance.getString(key);
    if (raw) {
      try {
        records[key] = JSON.parse(raw);
      } catch {
        // ignore corrupted json
      }
    }
  }
  return records;
}

export const progressService = {
  getVerbProgress(verbId: string): VerbProgress {
    const candidateKeys = getAlternativeKeys(verbId);
    let bestScore = 0;
    let latestPracticedAt: number | undefined;

    for (const key of candidateKeys) {
      const rawData = progressStorage.getString(key);
      if (rawData) {
        try {
          const parsed = JSON.parse(rawData);
          const score = typeof parsed.score === 'number' ? parsed.score : 0;
          if (score > bestScore) {
            bestScore = score;
            latestPracticedAt = parsed.lastPracticedAt;
          }
        } catch {
          // ignore corrupted json
        }
      }
    }

    return {
      score: bestScore,
      status: calculateVerbStatus(bestScore),
      lastPracticedAt: latestPracticedAt,
    };
  },

  setVerbProgress(verbId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getVerbProgress(verbId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    const jsonStr = JSON.stringify(progressData);
    const candidateKeys = getAlternativeKeys(verbId);
    candidateKeys.forEach(key => {
      progressStorage.set(key, jsonStr);
    });
  },

  recordSentenceResult(sentenceKey: string, isCorrect: boolean): void {
    const stats = this.getSentenceStats(sentenceKey);
    const updated: SentenceProgressStats = {
      attempts: stats.attempts + 1,
      correct: isCorrect ? stats.correct + 1 : stats.correct,
      incorrect: isCorrect ? stats.incorrect : stats.incorrect + 1,
      consecutiveCorrect: isCorrect ? (stats.consecutiveCorrect ?? 0) + 1 : 0,
    };
    sentenceErrorsStorage.set(sentenceKey, JSON.stringify(updated));
  },

  recordSentenceError(sentenceKey: string): void {
    this.recordSentenceResult(sentenceKey, false);
  },

  recordSentenceSuccess(sentenceKey: string): void {
    this.recordSentenceResult(sentenceKey, true);
  },

  getSentenceStats(sentenceKey: string): SentenceProgressStats {
    const rawValue = sentenceErrorsStorage.getString(sentenceKey);
    if (!rawValue) {
      return { attempts: 0, correct: 0, incorrect: 0, consecutiveCorrect: 0 };
    }
    try {
      const parsed = JSON.parse(rawValue);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          attempts: typeof parsed.attempts === 'number' ? parsed.attempts : 0,
          correct: typeof parsed.correct === 'number' ? parsed.correct : 0,
          incorrect: typeof parsed.incorrect === 'number' ? parsed.incorrect : 0,
          consecutiveCorrect:
            typeof parsed.consecutiveCorrect === 'number' ? parsed.consecutiveCorrect : 0,
        };
      }
      const count = parseInt(rawValue, 10);
      if (Number.isFinite(count) && count > 0) {
        return { attempts: count, correct: 0, incorrect: count, consecutiveCorrect: 0 };
      }
    } catch {
      const count = parseInt(rawValue, 10);
      if (Number.isFinite(count) && count > 0) {
        return { attempts: count, correct: 0, incorrect: count, consecutiveCorrect: 0 };
      }
    }
    return { attempts: 0, correct: 0, incorrect: 0, consecutiveCorrect: 0 };
  },

  getSentenceErrors(sentenceKey: string): number {
    return this.getSentenceStats(sentenceKey).incorrect;
  },

  getCheckpointProgress(checkpointId: string): VerbProgress {
    let rawData = checkpointStorage.getString(checkpointId);
    if (!rawData && checkpointId.startsWith('checkpoint-a1-')) {
      const legacyId = checkpointId.replace('checkpoint-a1-', 'checkpoint-');
      rawData = checkpointStorage.getString(legacyId);
    }
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        const score = typeof parsed.score === 'number' ? parsed.score : 0;
        return {
          score,
          status: calculateVerbStatus(score),
          lastPracticedAt: parsed.lastPracticedAt,
        };
      } catch {
        // ignore corrupted json
      }
    }

    return {
      score: 0,
      status: 'uncompleted',
    };
  },

  setCheckpointProgress(checkpointId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getCheckpointProgress(checkpointId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    checkpointStorage.set(checkpointId, JSON.stringify(progressData));
  },

  clearAllProgress(): void {
    progressStorage.clearAll();
    sentenceErrorsStorage.clearAll();
    checkpointStorage.clearAll();
    prefixLevelsStorage.clearAll();
    conjugationLevelsStorage.clearAll();
    verbFormsLevelsStorage.clearAll();
    prepositionLevelsStorage.clearAll();
  },

  getPrefixLevelProgress(levelId: string): VerbProgress {
    const rawData = prefixLevelsStorage.getString(levelId);
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        const score = typeof parsed.score === 'number' ? parsed.score : 0;
        return {
          score,
          status: calculateVerbStatus(score),
          lastPracticedAt: parsed.lastPracticedAt,
        };
      } catch {
        // ignore corrupted json
      }
    }

    return {
      score: 0,
      status: 'uncompleted',
    };
  },

  setPrefixLevelProgress(levelId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getPrefixLevelProgress(levelId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    prefixLevelsStorage.set(levelId, JSON.stringify(progressData));
  },

  getConjugationLevelProgress(levelId: string): VerbProgress {
    const rawData = conjugationLevelsStorage.getString(levelId);
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        const score = typeof parsed.score === 'number' ? parsed.score : 0;
        return {
          score,
          status: calculateVerbStatus(score),
          lastPracticedAt: parsed.lastPracticedAt,
        };
      } catch {
        // ignore corrupted json
      }
    }

    return {
      score: 0,
      status: 'uncompleted',
    };
  },

  setConjugationLevelProgress(levelId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getConjugationLevelProgress(levelId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    conjugationLevelsStorage.set(levelId, JSON.stringify(progressData));
  },

  getVerbFormsLevelProgress(levelId: string): VerbProgress {
    const rawData = verbFormsLevelsStorage.getString(levelId);
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        const score = typeof parsed.score === 'number' ? parsed.score : 0;
        return {
          score,
          status: calculateVerbStatus(score),
          lastPracticedAt: parsed.lastPracticedAt,
        };
      } catch {
        // ignore corrupted json
      }
    }

    return {
      score: 0,
      status: 'uncompleted',
    };
  },

  setVerbFormsLevelProgress(levelId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getVerbFormsLevelProgress(levelId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    verbFormsLevelsStorage.set(levelId, JSON.stringify(progressData));
  },

  getPrepositionLevelProgress(levelId: string): VerbProgress {
    const rawData = prepositionLevelsStorage.getString(levelId);
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        const score = typeof parsed.score === 'number' ? parsed.score : 0;
        return {
          score,
          status: calculateVerbStatus(score),
          lastPracticedAt: parsed.lastPracticedAt,
        };
      } catch {
        // ignore corrupted json
      }
    }

    return {
      score: 0,
      status: 'uncompleted',
    };
  },

  setPrepositionLevelProgress(levelId: string, score: number): void {
    const clampedScore = Math.max(0, Math.min(100, score));
    const previousProgress = this.getPrepositionLevelProgress(levelId);
    const bestScore = Math.max(previousProgress.score, clampedScore);
    const status = calculateVerbStatus(bestScore);
    const progressData: VerbProgress = {
      score: bestScore,
      status,
      lastPracticedAt: Date.now(),
    };
    prepositionLevelsStorage.set(levelId, JSON.stringify(progressData));
  },

  getAllProgressSnapshot(): VerbProgressSnapshot {
    return {
      verbProgress: parseStorageRecords<VerbProgress>(progressStorage),
      sentenceErrors: parseStorageRecords<SentenceProgressStats>(sentenceErrorsStorage),
      checkpointProgress: parseStorageRecords<VerbProgress>(checkpointStorage),
      prefixLevelsProgress: parseStorageRecords<VerbProgress>(prefixLevelsStorage),
      conjugationLevelsProgress: parseStorageRecords<VerbProgress>(conjugationLevelsStorage),
      verbFormsLevelsProgress: parseStorageRecords<VerbProgress>(verbFormsLevelsStorage),
      prepositionLevelsProgress: parseStorageRecords<VerbProgress>(prepositionLevelsStorage),
    };
  },

  restoreAllProgressSnapshot(snapshot: Partial<VerbProgressSnapshot>, merge = false): void {
    const restoreProgressStore = (
      storageInstance: ReturnType<typeof createStorage>,
      records?: Record<string, VerbProgress>,
    ) => {
      if (!records) return;
      Object.entries(records).forEach(([key, record]) => {
        if (!record || typeof record.score !== 'number') return;
        let finalScore = Math.max(0, Math.min(100, record.score));
        let finalLastPracticedAt = record.lastPracticedAt;

        if (merge) {
          const rawExisting = storageInstance.getString(key);
          if (rawExisting) {
            try {
              const existing = JSON.parse(rawExisting);
              if (typeof existing.score === 'number') {
                finalScore = Math.max(existing.score, finalScore);
              }
              if (typeof existing.lastPracticedAt === 'number') {
                finalLastPracticedAt = Math.max(
                  existing.lastPracticedAt,
                  finalLastPracticedAt || 0,
                );
              }
            } catch {
              // ignore
            }
          }
        }

        const toSave: VerbProgress = {
          score: finalScore,
          status: calculateVerbStatus(finalScore),
          lastPracticedAt: finalLastPracticedAt,
        };
        storageInstance.set(key, JSON.stringify(toSave));
      });
    };

    restoreProgressStore(progressStorage, snapshot.verbProgress);
    restoreProgressStore(checkpointStorage, snapshot.checkpointProgress);
    restoreProgressStore(prefixLevelsStorage, snapshot.prefixLevelsProgress);
    restoreProgressStore(conjugationLevelsStorage, snapshot.conjugationLevelsProgress);
    restoreProgressStore(verbFormsLevelsStorage, snapshot.verbFormsLevelsProgress);
    restoreProgressStore(prepositionLevelsStorage, snapshot.prepositionLevelsProgress);

    if (snapshot.sentenceErrors) {
      Object.entries(snapshot.sentenceErrors).forEach(([key, stats]) => {
        if (!stats) return;
        let finalAttempts = stats.attempts || 0;
        let finalCorrect = stats.correct || 0;
        let finalIncorrect = stats.incorrect || 0;

        if (merge) {
          const rawExisting = sentenceErrorsStorage.getString(key);
          if (rawExisting) {
            try {
              const existing = JSON.parse(rawExisting);
              finalAttempts = Math.max(existing.attempts || 0, finalAttempts);
              finalCorrect = Math.max(existing.correct || 0, finalCorrect);
              finalIncorrect = Math.max(existing.incorrect || 0, finalIncorrect);
            } catch {
              // ignore
            }
          }
        }

        const toSave: SentenceProgressStats = {
          attempts: finalAttempts,
          correct: finalCorrect,
          incorrect: finalIncorrect,
        };
        sentenceErrorsStorage.set(key, JSON.stringify(toSave));
      });
    }
  },
};
