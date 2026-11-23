import { File, Directory, Paths } from 'expo-file-system';

// Endpoint where the CDN hosts audio files
const REMOTE_AUDIO_BASE_URL = 'https://das-verb.yapps.studio/audio/';
const audioCacheDir = new Directory(Paths.cache, 'audio');

const ensureDirectory = (directory: Directory) => {
  try {
    if (!directory.exists) {
      directory.create({ intermediates: true, idempotent: true });
    }
  } catch (error) {
    if (!directory.exists) {
      // eslint-disable-next-line no-console
      console.warn('[AudioService] Failed to ensure audio cache directory:', error);
    }
  }
};

const resolveCacheFile = (filePath: string): File => {
  ensureDirectory(audioCacheDir);
  const pathSegments = filePath.split('/').filter(Boolean);
  if (pathSegments.length <= 1) {
    return new File(audioCacheDir, filePath);
  }
  const subDirectoryPath = pathSegments.slice(0, -1).join('/');
  const leafFileName = pathSegments[pathSegments.length - 1];
  const subDirectory = new Directory(audioCacheDir, subDirectoryPath);
  ensureDirectory(subDirectory);
  return new File(subDirectory, leafFileName);
};

const calculateDirectorySize = (directory: Directory): number => {
  if (!directory.exists) {
    return 0;
  }
  let totalSize = 0;
  for (const item of directory.list()) {
    if (item instanceof File) {
      totalSize += item.size;
    } else if (item instanceof Directory) {
      totalSize += calculateDirectorySize(item);
    }
  }
  return totalSize;
};

// Track files that are known to not exist on CDN (e.g. returned 404)
const missingAudioFiles = new Set<string>();

function isSyntheticAudioTrack(fileName: string): boolean {
  return fileName.includes('_conj_') || fileName.includes('_verb_forms_');
}

export const audioService = {
  /**
   * Retrieves an audio source (checks local cache first, then downloads from CDN).
   * Returns null immediately if file is known to be missing or failed to download.
   *
   * @param fileName - e.g. "anrufen_s1_female.m4a" or "en/anrufen_s1_female.m4a"
   */
  async getAudioSource(fileName: string): Promise<{ uri: string } | null> {
    try {
      if (isSyntheticAudioTrack(fileName) || missingAudioFiles.has(fileName)) {
        return null;
      }

      const file = resolveCacheFile(fileName);

      // 1. Check if cached locally
      if (file.exists) {
        return { uri: file.uri };
      }

      // 2. Download directly to local cache
      const localUri = await this.downloadAndCacheAudio(fileName);
      if (localUri) {
        return { uri: localUri };
      }

      // If download failed or file does not exist, return null so caller falls back immediately to TTS
      return null;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[AudioService] Error getting audio source:', error);
      return null;
    }
  },

  /**
   * Preloads a batch of audio files into local cache in background.
   */
  async preloadAudioFiles(fileNames: string[]): Promise<void> {
    try {
      ensureDirectory(audioCacheDir);
      const validFiles = fileNames.filter(fileName => !isSyntheticAudioTrack(fileName));
      await Promise.all(
        validFiles.map(async fileName => {
          try {
            const file = resolveCacheFile(fileName);
            if (!file.exists) {
              await this.downloadAndCacheAudio(fileName);
            }
          } catch {
            // Preload is best effort
          }
        }),
      );
    } catch {
      // Preload is best effort
    }
  },

  /**
   * Downloads an audio file from the CDN into local cache.
   */
  async downloadAndCacheAudio(fileName: string): Promise<string | null> {
    if (isSyntheticAudioTrack(fileName)) {
      return null;
    }
    const file = resolveCacheFile(fileName);
    try {
      const remoteUrl = `${REMOTE_AUDIO_BASE_URL}${fileName}`;

      await File.downloadFileAsync(remoteUrl, file, {
        idempotent: true,
      });

      if (file.exists) {
        return file.uri;
      }
      return null;
    } catch (error) {
      missingAudioFiles.add(fileName);
      // eslint-disable-next-line no-console
      console.warn(`[AudioService] Failed to download audio ${fileName}:`, error);
      if (file.exists) {
        try {
          file.delete();
        } catch {
          // ignore error
        }
      }
      return null;
    }
  },

  /**
   * Clears the audio cache directory.
   */
  async clearCache(): Promise<void> {
    try {
      if (audioCacheDir.exists) {
        audioCacheDir.delete();
      }
      ensureDirectory(audioCacheDir);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('[AudioService] Error clearing audio cache:', error);
    }
  },

  /**
   * Returns total cache size in bytes.
   */
  async getCacheSize(): Promise<number> {
    try {
      return calculateDirectorySize(audioCacheDir);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[AudioService] Error calculating audio cache size:', error);
      return 0;
    }
  },
};
