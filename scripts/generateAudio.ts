import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { VerbCard } from '../docs/verb.types';

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CDN_AUDIO_DIR = path.join(ROOT_DIR, 'assets', 'cdn', 'audio');
const USAGE_LEDGER_PATH = path.join(CDN_AUDIO_DIR, '.tts-usage.json');

type VoiceGender = 'male' | 'female';
type TtsProvider = 'google' | 'azure';
type VoiceTier = 'Standard' | 'WaveNet' | 'Neural2' | 'Studio' | 'Chirp3-HD' | 'AzureNeural';

interface VoiceSpec {
  provider: TtsProvider;
  cloudVoice: string;
  gender: 'MALE' | 'FEMALE';
  tier: VoiceTier;
  suffix: VoiceGender;
}

interface LanguageAudioConfig {
  languageCode: string;
  subfolder: string | null;
  useSsmlTailBreak: boolean;
  defaultRate: number;
  female: VoiceSpec;
  male: VoiceSpec;
}

const MONTHLY_FREE_LIMITS: Record<VoiceTier, number> = {
  Standard: 4_000_000,
  WaveNet: 4_000_000,
  Neural2: 1_000_000,
  Studio: 1_000_000,
  'Chirp3-HD': 1_000_000,
  AzureNeural: 500_000,
};

const PAID_COST_PER_MILLION: Record<VoiceTier, number> = {
  Standard: 4,
  WaveNet: 4,
  Neural2: 16,
  Studio: 160,
  'Chirp3-HD': 30,
  AzureNeural: 15,
};

// Verified against Google Cloud Text-to-Speech /v1/voices & Azure AI Speech /cognitiveservices/voices/list
const LANGUAGE_VOICES: Record<string, LanguageAudioConfig> = {
  de: {
    languageCode: 'de-DE',
    subfolder: null,
    useSsmlTailBreak: true,
    defaultRate: 0.92,
    female: {
      provider: 'google',
      cloudVoice: 'de-DE-Studio-C',
      gender: 'FEMALE',
      tier: 'Studio',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'de-DE-Neural2-B',
      gender: 'MALE',
      tier: 'Neural2',
      suffix: 'male',
    },
  },
  en: {
    languageCode: 'en-US',
    subfolder: 'en',
    useSsmlTailBreak: false,
    defaultRate: 0.95,
    female: {
      provider: 'google',
      cloudVoice: 'en-US-Neural2-C',
      gender: 'FEMALE',
      tier: 'Neural2',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'en-US-Neural2-J',
      gender: 'MALE',
      tier: 'Neural2',
      suffix: 'male',
    },
  },
  ru: {
    languageCode: 'ru-RU',
    subfolder: 'ru',
    useSsmlTailBreak: false,
    defaultRate: 0.95,
    female: {
      provider: 'google',
      cloudVoice: 'ru-RU-Wavenet-C',
      gender: 'FEMALE',
      tier: 'WaveNet',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'ru-RU-Wavenet-D',
      gender: 'MALE',
      tier: 'WaveNet',
      suffix: 'male',
    },
  },
  uk: {
    languageCode: 'uk-UA',
    subfolder: 'uk',
    useSsmlTailBreak: false,
    defaultRate: 0.95,
    female: {
      provider: 'google',
      cloudVoice: 'uk-UA-Wavenet-B',
      gender: 'FEMALE',
      tier: 'WaveNet',
      suffix: 'female',
    },
    male: {
      provider: 'azure',
      cloudVoice: 'uk-UA-OstapNeural',
      gender: 'MALE',
      tier: 'AzureNeural',
      suffix: 'male',
    },
  },
  es: {
    languageCode: 'es-ES',
    subfolder: 'es',
    useSsmlTailBreak: false,
    defaultRate: 1.0,
    female: {
      provider: 'google',
      cloudVoice: 'es-ES-Chirp3-HD-Leda',
      gender: 'FEMALE',
      tier: 'Chirp3-HD',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'es-ES-Chirp3-HD-Orus',
      gender: 'MALE',
      tier: 'Chirp3-HD',
      suffix: 'male',
    },
  },
  fr: {
    languageCode: 'fr-FR',
    subfolder: 'fr',
    useSsmlTailBreak: false,
    defaultRate: 0.95,
    female: {
      provider: 'google',
      cloudVoice: 'fr-FR-Wavenet-F',
      gender: 'FEMALE',
      tier: 'WaveNet',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'fr-FR-Wavenet-G',
      gender: 'MALE',
      tier: 'WaveNet',
      suffix: 'male',
    },
  },
  tr: {
    languageCode: 'tr-TR',
    subfolder: 'tr',
    useSsmlTailBreak: false,
    defaultRate: 0.95,
    female: {
      provider: 'google',
      cloudVoice: 'tr-TR-Wavenet-D',
      gender: 'FEMALE',
      tier: 'WaveNet',
      suffix: 'female',
    },
    male: {
      provider: 'google',
      cloudVoice: 'tr-TR-Wavenet-B',
      gender: 'MALE',
      tier: 'WaveNet',
      suffix: 'male',
    },
  },
};

function inferProvider(voiceName: string): TtsProvider {
  return /Neural$/i.test(voiceName) ? 'azure' : 'google';
}

function inferVoiceTier(voiceName: string): VoiceTier {
  if (/Neural$/i.test(voiceName)) return 'AzureNeural';
  if (voiceName.includes('Studio')) return 'Studio';
  if (voiceName.includes('Neural2')) return 'Neural2';
  if (voiceName.includes('Chirp3-HD')) return 'Chirp3-HD';
  if (voiceName.includes('Wavenet') || voiceName.includes('WaveNet')) return 'WaveNet';
  return 'Standard';
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface TierUsageEntry {
  chars: number;
  files: number;
}

type UsageLedger = Record<string, Partial<Record<VoiceTier, TierUsageEntry>>>;

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function loadUsageLedger(): UsageLedger {
  try {
    if (fs.existsSync(USAGE_LEDGER_PATH)) {
      const raw = fs.readFileSync(USAGE_LEDGER_PATH, 'utf8');
      const parsed = JSON.parse(raw) as UsageLedger;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch (error) {
    console.warn('⚠️ Failed to read .tts-usage.json, starting fresh ledger:', error);
  }
  return {};
}

function saveUsageLedger(
  ledger: UsageLedger,
  updatedMonthKey?: string,
  updatedTiers?: Set<VoiceTier>,
): void {
  if (!fs.existsSync(CDN_AUDIO_DIR)) {
    fs.mkdirSync(CDN_AUDIO_DIR, { recursive: true });
  }
  let mergedLedger: UsageLedger = ledger;
  if (
    updatedMonthKey &&
    updatedTiers &&
    updatedTiers.size > 0 &&
    fs.existsSync(USAGE_LEDGER_PATH)
  ) {
    try {
      const diskLedger = JSON.parse(fs.readFileSync(USAGE_LEDGER_PATH, 'utf8')) as UsageLedger;
      if (diskLedger && typeof diskLedger === 'object') {
        mergedLedger = {
          ...diskLedger,
          [updatedMonthKey]: { ...(diskLedger[updatedMonthKey] || {}) },
        };
        for (const tier of updatedTiers) {
          if (ledger[updatedMonthKey]?.[tier]) {
            mergedLedger[updatedMonthKey]![tier] = ledger[updatedMonthKey]![tier];
          }
        }
      }
    } catch {
      mergedLedger = ledger;
    }
  }
  const tmpPath = `${USAGE_LEDGER_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(mergedLedger, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, USAGE_LEDGER_PATH);
}

function ensureMonthTierEntry(
  ledger: UsageLedger,
  monthKey: string,
  tier: VoiceTier,
): TierUsageEntry {
  if (!ledger[monthKey]) {
    ledger[monthKey] = {};
  }
  if (!ledger[monthKey][tier]) {
    ledger[monthKey][tier] = { chars: 0, files: 0 };
  }
  return ledger[monthKey][tier]!;
}

interface ParsedArgs {
  lang: string;
  languageCodeOverride: string | null;
  femaleVoiceOverride: string | null;
  maleVoiceOverride: string | null;
  levelFilter: string[] | null;
  verbFilter: string[] | null;
  limit: number;
  genderFilter: VoiceGender | 'both';
  concurrency: number;
  delayMs: number;
  speakingRateOverride: number | null;
  maxChars: number;
  allowPaid: boolean;
  dryRun: boolean;
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  let lang = 'de';
  let languageCodeOverride: string | null = null;
  let femaleVoiceOverride: string | null = null;
  let maleVoiceOverride: string | null = null;
  let levelFilter: string[] | null = null;
  let verbFilter: string[] | null = null;
  let limit = Infinity;
  let genderFilter: VoiceGender | 'both' = 'both';
  let concurrency = 5;
  let delayMs = 60;
  let speakingRateOverride: number | null = null;
  let maxChars = Infinity;
  let allowPaid = false;
  let dryRun = false;

  for (const arg of args) {
    if (arg.startsWith('--lang=')) {
      lang = arg.replace('--lang=', '').trim().toLowerCase() || 'de';
    } else if (arg.startsWith('--language-code=')) {
      languageCodeOverride = arg.replace('--language-code=', '').trim() || null;
    } else if (arg.startsWith('--female-voice=')) {
      femaleVoiceOverride = arg.replace('--female-voice=', '').trim() || null;
    } else if (arg.startsWith('--male-voice=')) {
      maleVoiceOverride = arg.replace('--male-voice=', '').trim() || null;
    } else if (arg.startsWith('--level=')) {
      levelFilter = arg
        .replace('--level=', '')
        .toUpperCase()
        .split(',')
        .map(l => l.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--verb=')) {
      verbFilter = arg
        .replace('--verb=', '')
        .toLowerCase()
        .split(',')
        .map(v => v.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--limit=')) {
      const parsed = parseInt(arg.replace('--limit=', ''), 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        limit = parsed;
      }
    } else if (arg.startsWith('--gender=')) {
      const genderArg = arg.replace('--gender=', '').toLowerCase();
      if (genderArg === 'male' || genderArg === 'female' || genderArg === 'both') {
        genderFilter = genderArg;
      }
    } else if (arg.startsWith('--concurrency=')) {
      concurrency = parseInt(arg.replace('--concurrency=', ''), 10) || 5;
    } else if (arg.startsWith('--delay=')) {
      const parsedDelay = parseInt(arg.replace('--delay=', ''), 10);
      delayMs = Number.isFinite(parsedDelay) && parsedDelay >= 0 ? parsedDelay : 60;
    } else if (arg.startsWith('--rate=')) {
      const parsedRate = parseFloat(arg.replace('--rate=', ''));
      if (!Number.isNaN(parsedRate) && parsedRate >= 0.25 && parsedRate <= 2.0) {
        speakingRateOverride = parsedRate;
      }
    } else if (arg.startsWith('--max-chars=')) {
      const parsedMaxChars = parseInt(arg.replace('--max-chars=', ''), 10);
      if (Number.isFinite(parsedMaxChars) && parsedMaxChars > 0) {
        maxChars = parsedMaxChars;
      }
    } else if (arg === '--allow-paid') {
      allowPaid = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    }
  }

  return {
    lang,
    languageCodeOverride,
    femaleVoiceOverride,
    maleVoiceOverride,
    levelFilter,
    verbFilter,
    limit,
    genderFilter,
    concurrency,
    delayMs,
    speakingRateOverride,
    maxChars,
    allowPaid,
    dryRun,
  };
}

function resolveLanguageConfig(parsed: ParsedArgs): LanguageAudioConfig {
  const base = LANGUAGE_VOICES[parsed.lang];
  if (!base && (!parsed.languageCodeOverride || !parsed.femaleVoiceOverride || !parsed.maleVoiceOverride)) {
    throw new Error(
      `Unsupported --lang=${parsed.lang}. Preconfigured: ${Object.keys(LANGUAGE_VOICES).join(', ')}. ` +
        `For others, pass --language-code, --female-voice, and --male-voice.`,
    );
  }

  const languageCode = parsed.languageCodeOverride || base.languageCode;
  const femaleCloudVoice = parsed.femaleVoiceOverride || base.female.cloudVoice;
  const maleCloudVoice = parsed.maleVoiceOverride || base.male.cloudVoice;

  return {
    languageCode,
    subfolder: parsed.lang === 'de' ? null : parsed.lang,
    useSsmlTailBreak: parsed.lang === 'de',
    defaultRate: base ? base.defaultRate : 0.95,
    female: {
      provider: parsed.femaleVoiceOverride || !base ? inferProvider(femaleCloudVoice) : base.female.provider,
      cloudVoice: femaleCloudVoice,
      gender: 'FEMALE',
      tier: inferVoiceTier(femaleCloudVoice),
      suffix: 'female',
    },
    male: {
      provider: parsed.maleVoiceOverride || !base ? inferProvider(maleCloudVoice) : base.male.provider,
      cloudVoice: maleCloudVoice,
      gender: 'MALE',
      tier: inferVoiceTier(maleCloudVoice),
      suffix: 'male',
    },
  };
}

interface TtsCredentials {
  googleApiKey: string;
  azureKey: string;
  azureRegion: string;
}

interface AudioTask {
  verbId: string;
  sentenceId: string;
  level: string;
  text: string;
  billedChars: number;
  voiceConfig: VoiceSpec;
  fileName: string;
}

function buildAzureSsml(
  text: string,
  languageCode: string,
  voiceName: string,
  speakingRate: number,
): string {
  const escapedText = escapeXml(text);
  if (Math.abs(speakingRate - 1.0) < 0.001) {
    return `<speak version='1.0' xml:lang='${languageCode}'><voice xml:lang='${languageCode}' name='${voiceName}'>${escapedText}</voice></speak>`;
  }
  const ratePercent = Math.round((speakingRate - 1) * 100);
  const rateAttr = `${ratePercent >= 0 ? '+' : ''}${ratePercent}%`;
  return `<speak version='1.0' xml:lang='${languageCode}'><voice xml:lang='${languageCode}' name='${voiceName}'><prosody rate='${rateAttr}'>${escapedText}</prosody></voice></speak>`;
}

async function synthesizeTextWithRetry(
  text: string,
  languageCode: string,
  voiceConfig: VoiceSpec,
  credentials: TtsCredentials,
  useSsmlTailBreak: boolean,
  speakingRate: number,
  maxRetries = 3,
): Promise<Buffer> {
  const effectiveMaxRetries = voiceConfig.provider === 'azure' ? Math.max(maxRetries, 8) : maxRetries;
  let attempt = 0;

  while (attempt < effectiveMaxRetries) {
    try {
      if (voiceConfig.provider === 'azure') {
        const endpoint = `https://${credentials.azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;
        const ssml = buildAzureSsml(text, languageCode, voiceConfig.cloudVoice, speakingRate);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': credentials.azureKey,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
            'User-Agent': 'dasVerbAudioGenerator',
          },
          body: ssml,
        });

        if (!res.ok) {
          const errorText = await res.text();
          if (res.status === 429) {
            const retryAfterSec = parseInt(res.headers.get('retry-after') || '', 10);
            const fallbackSec = Math.min(65, 15 * (attempt + 1));
            const waitMs =
              (Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec + 1 : fallbackSec) *
              1000;
            attempt++;
            if (attempt >= effectiveMaxRetries) {
              throw new Error(`Azure TTS HTTP 429: ${errorText}`);
            }
            console.warn(
              `⏳ Azure rate limit (429) on ${voiceConfig.cloudVoice}, waiting ${Math.round(waitMs / 1000)}s before retry ${attempt}/${effectiveMaxRetries}...`,
            );
            await new Promise(resolve => setTimeout(resolve, waitMs));
            continue;
          }
          throw new Error(`Azure TTS HTTP ${res.status}: ${errorText}`);
        }

        const audioBuffer = Buffer.from(await res.arrayBuffer());
        if (audioBuffer.length > 0) {
          return audioBuffer;
        }
        throw new Error(`Empty Azure TTS audio response for ${voiceConfig.cloudVoice}`);
      }

      // Official Google Cloud Text-to-Speech API. German keeps SSML tail break to avoid clipping prefixes (e.g. "ab.").
      const ssml = `<speak>${escapeXml(text)}<break time="250ms"/></speak>`;
      const input = useSsmlTailBreak ? { ssml } : { text };

      const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${credentials.googleApiKey}`;
      const audioConfig: { audioEncoding: string; speakingRate?: number } = {
        audioEncoding: 'MP3',
      };
      if (voiceConfig.tier !== 'Chirp3-HD' || Math.abs(speakingRate - 1.0) >= 0.001) {
        audioConfig.speakingRate = speakingRate;
      }

      const body = {
        input,
        voice: {
          languageCode,
          name: voiceConfig.cloudVoice,
          ssmlGender: voiceConfig.gender,
        },
        audioConfig,
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Cloud TTS HTTP ${res.status}: ${errorText}`);
      }

      const data = (await res.json()) as { audioContent?: string };
      if (data.audioContent) {
        return Buffer.from(data.audioContent, 'base64');
      }
      throw new Error(`Invalid Cloud TTS response: ${JSON.stringify(data).slice(0, 300)}`);
    } catch (err: unknown) {
      attempt++;
      if (attempt >= effectiveMaxRetries) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      const waitTime = message.includes('429') ? 5000 * attempt : Math.pow(2, attempt) * 1500;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  throw new Error('Unreachable');
}

function formatNum(value: number): string {
  return value.toLocaleString('en-US');
}

async function main() {
  const parsed = parseArgs();
  const langConfig = resolveLanguageConfig(parsed);
  const speakingRate = parsed.speakingRateOverride ?? langConfig.defaultRate;

  const targetDir = langConfig.subfolder
    ? path.join(CDN_AUDIO_DIR, langConfig.subfolder)
    : CDN_AUDIO_DIR;
  const displayTargetDir = langConfig.subfolder
    ? `assets/cdn/audio/${langConfig.subfolder}/`
    : 'assets/cdn/audio/';

  const selectedGenders: VoiceGender[] =
    parsed.genderFilter === 'both' ? ['female', 'male'] : [parsed.genderFilter];
  const needsGoogle = selectedGenders.some(
    gender => (gender === 'female' ? langConfig.female : langConfig.male).provider === 'google',
  );
  const needsAzure = selectedGenders.some(
    gender => (gender === 'female' ? langConfig.female : langConfig.male).provider === 'azure',
  );

  const googleApiKey = (process.env.GOOGLE_TTS_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  const azureKey = (process.env.AZURE_SPEECH_KEY || '').trim();
  const azureRegion = (process.env.AZURE_SPEECH_REGION || '').trim();

  if (!parsed.dryRun && needsGoogle && !googleApiKey) {
    console.error('❌ Error: Neither GOOGLE_TTS_API_KEY nor GEMINI_API_KEY environment variable is set.');
    console.error('👉 Please set GOOGLE_TTS_API_KEY="your_key"');
    process.exit(1);
  }
  if (!parsed.dryRun && needsAzure && (!azureKey || !azureRegion)) {
    console.error('❌ Error: AZURE_SPEECH_KEY and AZURE_SPEECH_REGION must be set for Azure Neural voices.');
    process.exit(1);
  }

  const credentials: TtsCredentials = { googleApiKey, azureKey, azureRegion };
  const activeProviders = [
    ...(needsGoogle ? ['Google Cloud TTS'] : []),
    ...(needsAzure ? [`Azure AI Speech (${azureRegion || 'region?'})`] : []),
  ].join(' + ');

  console.log(`🎙️ TTS Engine: ${activeProviders}${parsed.dryRun ? ' (DRY RUN)' : ''}`);
  console.log(`🌍 Language: ${parsed.lang} (${langConfig.languageCode}) -> ${displayTargetDir}`);
  console.log(
    `🗣️ Voices: Female=${langConfig.female.cloudVoice} (${langConfig.female.provider}/${langConfig.female.tier}), Male=${langConfig.male.cloudVoice} (${langConfig.male.provider}/${langConfig.male.tier})`,
  );
  console.log(
    `⚡ Speaking Rate: ${speakingRate} | Input: ${langConfig.useSsmlTailBreak ? 'SSML + 250ms tail break' : 'Plain text / Azure prosody'}`,
  );
  console.log(
    `🛡️ Budget Mode: ${parsed.allowPaid ? 'ALLOW PAID OVERAGE (--allow-paid)' : 'FREE TIER ONLY (monthly cap enforced)'}${Number.isFinite(parsed.maxChars) ? ` | Run max chars: ${formatNum(parsed.maxChars)}` : ''}`,
  );

  if (!parsed.dryRun && !fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const existingFiles = new Set<string>(
    fs.existsSync(targetDir) ? fs.readdirSync(targetDir) : [],
  );

  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json')).sort();
  console.log(`🔍 Found ${files.length} verb card files in data/`);
  if (parsed.levelFilter) {
    console.log(`🎯 Level filter active: ${parsed.levelFilter.join(', ')}`);
  }
  if (parsed.verbFilter) {
    console.log(`🎯 Verb filter active: ${parsed.verbFilter.join(', ')}`);
  }

  const tasks: AudioTask[] = [];
  let alreadyExistingCount = 0;

  for (const file of files) {
    const cardPath = path.join(DATA_DIR, file);
    const card = JSON.parse(fs.readFileSync(cardPath, 'utf8')) as VerbCard;

    if (parsed.levelFilter && !parsed.levelFilter.includes(card.level.toUpperCase())) {
      continue;
    }

    if (parsed.verbFilter && !parsed.verbFilter.includes(card.id.toLowerCase())) {
      continue;
    }

    const sentences = card.sentences || [];
    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i];
      const sentenceId = sentence.id || `s${i + 1}`;
      const rawText =
        parsed.lang === 'de'
          ? sentence.german || ''
          : sentence.translation?.[parsed.lang] || '';
      const text = rawText.trim();

      if (!text) continue;

      for (const gender of selectedGenders) {
        const voiceConfig = gender === 'female' ? langConfig.female : langConfig.male;
        const billedChars =
          langConfig.useSsmlTailBreak && voiceConfig.provider === 'google'
            ? `<speak>${escapeXml(text)}<break time="250ms"/></speak>`.length
            : text.length;
        const fileName = `${card.id}_${sentenceId}_${voiceConfig.suffix}.m4a`;
        if (existingFiles.has(fileName)) {
          alreadyExistingCount++;
          continue;
        }
        tasks.push({
          verbId: card.id,
          sentenceId,
          level: card.level,
          text,
          billedChars,
          voiceConfig,
          fileName,
        });
      }
    }
  }

  const tasksToProcess = tasks.slice(0, parsed.limit);
  const ledger = loadUsageLedger();
  const monthKey = getCurrentMonthKey();

  const totalPendingCharsByTier: Partial<Record<VoiceTier, number>> = {};
  const totalPendingFilesByTier: Partial<Record<VoiceTier, number>> = {};
  for (const task of tasksToProcess) {
    const tier = task.voiceConfig.tier;
    totalPendingCharsByTier[tier] = (totalPendingCharsByTier[tier] || 0) + task.billedChars;
    totalPendingFilesByTier[tier] = (totalPendingFilesByTier[tier] || 0) + 1;
  }

  console.log(
    `📦 Existing matching files: ${formatNum(alreadyExistingCount)} | New files queued: ${formatNum(tasksToProcess.length)}`,
  );

  // Dry-run budget simulation (no API calls, no ledger mutation)
  if (parsed.dryRun) {
    console.log(`\n📊 DRY RUN SUMMARY (Month ${monthKey}):`);
    const simTierChars: Partial<Record<VoiceTier, number>> = {};
    let simRunChars = 0;
    let fitCount = 0;
    let skippedCount = 0;

    for (const tier of Object.keys(totalPendingCharsByTier) as VoiceTier[]) {
      const pendingChars = totalPendingCharsByTier[tier] || 0;
      const pendingFiles = totalPendingFilesByTier[tier] || 0;
      const usedThisMonth = ledger[monthKey]?.[tier]?.chars || 0;
      const freeLimit = MONTHLY_FREE_LIMITS[tier];
      const freeRemaining = Math.max(0, freeLimit - usedThisMonth);
      const projectedTotal = usedThisMonth + pendingChars;
      const overageChars = Math.max(0, projectedTotal - freeLimit);
      const estimatedOverageCost = (overageChars / 1_000_000) * PAID_COST_PER_MILLION[tier];

      console.log(
        `  • Tier ${tier}: pending ${formatNum(pendingFiles)} files (${formatNum(pendingChars)} chars) | ` +
          `Month used: ${formatNum(usedThisMonth)} / ${formatNum(freeLimit)} free | ` +
          `Free headroom: ${formatNum(freeRemaining)} chars` +
          (overageChars > 0
            ? ` | Projected overage: ${formatNum(overageChars)} chars (~$${estimatedOverageCost.toFixed(2)})`
            : ' | Fits 100% in free tier'),
      );
      simTierChars[tier] = usedThisMonth;
    }

    for (const task of tasksToProcess) {
      const tier = task.voiceConfig.tier;
      const currentTierUsed = simTierChars[tier] || 0;
      const withinRunCap = simRunChars + task.billedChars <= parsed.maxChars;
      const withinFreeCap =
        parsed.allowPaid || currentTierUsed + task.billedChars <= MONTHLY_FREE_LIMITS[tier];

      if (withinRunCap && withinFreeCap) {
        simRunChars += task.billedChars;
        simTierChars[tier] = currentTierUsed + task.billedChars;
        fitCount++;
      } else {
        skippedCount++;
      }
    }

    console.log(
      `\n✅ With current flags, ${formatNum(fitCount)} files (${formatNum(simRunChars)} chars) would run; ` +
        `${formatNum(skippedCount)} files would be stopped by cap.`,
    );
    return;
  }

  if (tasksToProcess.length === 0) {
    console.log(`✅ All requested audio files are already generated in ${displayTargetDir}!`);
    return;
  }

  console.log(`🚀 Starting generation with concurrency=${parsed.concurrency}...`);

  let completedCount = 0;
  let failedCount = 0;
  let skippedDueToLimitCount = 0;
  let runCharsBilled = 0;

  const touchedTiers = new Set<VoiceTier>(
    Object.keys(totalPendingCharsByTier) as VoiceTier[],
  );

  const tmpBaseDir = path.join(targetDir, '.tmp');
  const tempDir = path.join(tmpBaseDir, `run_${process.pid}`);
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const handleSigint = () => {
    saveUsageLedger(ledger, monthKey, touchedTiers);
    console.log('\n🛑 Interrupted. Saved monthly usage ledger to .tts-usage.json.');
    process.exit(130);
  };
  process.once('SIGINT', handleSigint);

  function tryReserveTaskBudget(task: AudioTask): boolean {
    if (runCharsBilled + task.billedChars > parsed.maxChars) {
      return false;
    }
    const tier = task.voiceConfig.tier;
    const entry = ensureMonthTierEntry(ledger, monthKey, tier);
    if (!parsed.allowPaid && entry.chars + task.billedChars > MONTHLY_FREE_LIMITS[tier]) {
      return false;
    }
    runCharsBilled += task.billedChars;
    entry.chars += task.billedChars;
    entry.files += 1;
    return true;
  }

  function refundTaskBudget(task: AudioTask): void {
    runCharsBilled = Math.max(0, runCharsBilled - task.billedChars);
    const entry = ensureMonthTierEntry(ledger, monthKey, task.voiceConfig.tier);
    entry.chars = Math.max(0, entry.chars - task.billedChars);
    entry.files = Math.max(0, entry.files - 1);
  }

  async function worker(workerId: number) {
    while (tasksToProcess.length > 0) {
      const task = tasksToProcess.shift();
      if (!task) break;

      if (!tryReserveTaskBudget(task)) {
        skippedDueToLimitCount++;
        continue;
      }

      const tempFile = path.join(tempDir, `tmp_${workerId}_${Date.now()}`);
      const targetM4a = path.join(targetDir, task.fileName);

      try {
        const mp3Buffer = await synthesizeTextWithRetry(
          task.text,
          langConfig.languageCode,
          task.voiceConfig,
          credentials,
          langConfig.useSsmlTailBreak,
          speakingRate,
        );

        const tempMp3 = `${tempFile}.mp3`;
        fs.writeFileSync(tempMp3, mp3Buffer);
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', tempMp3, targetM4a]);
        if (fs.existsSync(tempMp3)) fs.unlinkSync(tempMp3);

        completedCount++;
        if (completedCount % 10 === 0) {
          saveUsageLedger(ledger, monthKey, touchedTiers);
        }
        if (completedCount % 5 === 0 || completedCount === 1) {
          const totalProcessed = completedCount + failedCount + skippedDueToLimitCount;
          const percent = ((totalProcessed / (totalProcessed + tasksToProcess.length)) * 100).toFixed(1);
          console.log(
            `[${percent}%] Generated ${task.fileName} (${task.level}, ${task.voiceConfig.cloudVoice}) - "${task.text.slice(0, 35)}..."`,
          );
        }
      } catch (err: unknown) {
        refundTaskBudget(task);
        failedCount++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`❌ Failed ${task.fileName}:`, msg);
      }

      if (parsed.delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, parsed.delayMs));
      }
    }
  }

  try {
    const workers = Array(parsed.concurrency)
      .fill(null)
      .map((_, idx) => worker(idx));

    await Promise.all(workers);
  } finally {
    process.removeListener('SIGINT', handleSigint);
    saveUsageLedger(ledger, monthKey, touchedTiers);
    if (fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
        fs.rmdirSync(tmpBaseDir);
      } catch {
        // ignore if another concurrent run still uses .tmp
      }
    }
  }

  const finalDiskLedger = loadUsageLedger();
  console.log(
    `\n🎉 Finished! Completed: ${completedCount}, Failed: ${failedCount}, Stopped by limit: ${skippedDueToLimitCount}`,
  );
  console.log(`🔤 Billed characters this run: ${formatNum(runCharsBilled)}`);
  const monthEntries = finalDiskLedger[monthKey] || {};
  for (const [tier, stats] of Object.entries(monthEntries)) {
    if (!stats) continue;
    const freeLimit = MONTHLY_FREE_LIMITS[tier as VoiceTier];
    console.log(
      `📊 Month ${monthKey} [${tier}]: ${formatNum(stats.chars)} / ${formatNum(freeLimit)} free chars (${stats.files} files)`,
    );
  }
  console.log(`📁 Files saved to: ${displayTargetDir}`);
  console.log(`☁️  To upload to CDN, run: yarn publish:app-audio --lang=${parsed.lang}`);
}

main().catch(err => {
  console.error('Fatal error during audio generation:', err);
  process.exit(1);
});
