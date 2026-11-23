import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);
const audioRootDir = path.resolve(currentDirPath, '..', 'assets', 'cdn', 'audio');
const remoteBaseTarget = 'der-artikel:das-verb-assets/audio';
const defaultTransfers = 16;

function printUsage() {
  console.log(`Usage:
  yarn publish:app-audio [--lang=<code>] [--dry-run] [--transfers=<n>]
  yarn publish:app-audio [<code>]

Options:
  --lang=<code>       Upload only a single locale folder (e.g. --lang=ru, --lang=en)
                      or top-level German files only (--lang=de).
                      Omit to upload the entire audio directory (all locales).
  --dry-run           Simulate upload without modifying files on CDN.
  --transfers=<n>     Number of parallel rclone transfers (default: ${defaultTransfers}).
  --help, -h          Show this help message.

Examples:
  yarn publish:app-audio --lang=ru
  yarn publish:app-audio --lang=en --dry-run
  yarn publish:app-audio --lang=de
  yarn publish:app-audio`);
}

function parseCliArgs(rawArgs) {
  let localeCode = null;
  let isDryRun = false;
  let transferConcurrency = defaultTransfers;

  for (let index = 0; index < rawArgs.length; index += 1) {
    const arg = rawArgs[index];

    if (arg === '--') {
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      return { showHelp: true };
    }

    if (arg === '--dry-run') {
      isDryRun = true;
      continue;
    }

    if (arg.startsWith('--lang=')) {
      const value = arg.slice('--lang='.length).trim().toLowerCase();
      if (!value) {
        throw new Error('Missing locale code after --lang=');
      }
      localeCode = value;
      continue;
    }

    if (arg === '--lang') {
      const nextArg = rawArgs[index + 1];
      if (!nextArg || nextArg.startsWith('-')) {
        throw new Error('Missing locale code after --lang');
      }
      localeCode = nextArg.trim().toLowerCase();
      index += 1;
      continue;
    }

    if (arg.startsWith('--transfers=')) {
      const rawValue = arg.slice('--transfers='.length).trim();
      const parsedValue = Number(rawValue);
      if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
        throw new Error(`Invalid --transfers value "${rawValue}". Expected a positive integer.`);
      }
      transferConcurrency = parsedValue;
      continue;
    }

    if (arg === '--transfers') {
      const nextArg = rawArgs[index + 1];
      const parsedValue = Number(nextArg);
      if (!nextArg || !Number.isInteger(parsedValue) || parsedValue <= 0) {
        throw new Error(
          `Invalid --transfers value "${nextArg ?? ''}". Expected a positive integer.`,
        );
      }
      transferConcurrency = parsedValue;
      index += 1;
      continue;
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (localeCode !== null) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }

    localeCode = arg.trim().toLowerCase();
  }

  return {
    showHelp: false,
    localeCode,
    isDryRun,
    transferConcurrency,
  };
}

function getAvailableLocaleDirs() {
  if (!fs.existsSync(audioRootDir)) {
    return [];
  }

  return fs
    .readdirSync(audioRootDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort();
}

function buildRcloneArgs({ localeCode, isDryRun, transferConcurrency }) {
  if (!fs.existsSync(audioRootDir)) {
    throw new Error(`Audio directory not found: ${audioRootDir}`);
  }

  const sharedFlags = [
    '--s3-no-check-bucket',
    `--transfers=${transferConcurrency}`,
    '--progress',
  ];

  if (isDryRun) {
    sharedFlags.push('--dry-run');
  }

  if (!localeCode) {
    return [
      'copy',
      audioRootDir,
      remoteBaseTarget,
      ...sharedFlags,
      '--exclude',
      '.tts-usage.json',
      '--exclude',
      '.DS_Store',
      '--exclude',
      '.tmp/**',
    ];
  }

  if (!/^[a-z]{2,3}$/.test(localeCode)) {
    throw new Error(
      `Invalid locale code "${localeCode}". Expected a 2-3 letter ISO code (e.g. ru, en, de).`,
    );
  }

  if (localeCode === 'de') {
    return [
      'copy',
      audioRootDir,
      remoteBaseTarget,
      ...sharedFlags,
      '--max-depth',
      '1',
      '--include',
      '*.m4a',
    ];
  }

  const localeAudioDir = path.join(audioRootDir, localeCode);
  if (!fs.existsSync(localeAudioDir) || !fs.statSync(localeAudioDir).isDirectory()) {
    const availableLocales = getAvailableLocaleDirs();
    const availableText =
      availableLocales.length > 0 ? availableLocales.join(', ') : '(none found)';
    throw new Error(
      `Locale audio folder not found: ${localeAudioDir}\nAvailable locale folders: ${availableText}`,
    );
  }

  const remoteLocaleTarget = `${remoteBaseTarget}/${localeCode}`;
  return [
    'copy',
    localeAudioDir,
    remoteLocaleTarget,
    ...sharedFlags,
    '--exclude',
    '.DS_Store',
    '--exclude',
    '.tmp/**',
  ];
}

function main() {
  let parsedArgs;
  try {
    parsedArgs = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}\n`);
    printUsage();
    process.exit(1);
  }

  if (parsedArgs.showHelp) {
    printUsage();
    process.exit(0);
  }

  let rcloneArgs;
  try {
    rcloneArgs = buildRcloneArgs(parsedArgs);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }

  console.log(`Running: rclone ${rcloneArgs.join(' ')}`);

  const executionResult = spawnSync('rclone', rcloneArgs, { stdio: 'inherit' });

  if (executionResult.error) {
    console.error(`Failed to start rclone: ${executionResult.error.message}`);
    process.exit(1);
  }

  process.exit(executionResult.status ?? 1);
}

main();
