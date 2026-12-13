import { createStorage } from './storageService';
import { isPremiumEnabled } from './premiumAccessService';

const storage = createStorage('app-promo-storage');

const WELCOME_PROMO_EXPIRES_AT_KEY = 'welcome_promo_expires_at';
const DEBUG_SIMULATE_BLACK_FRIDAY_KEY = 'debug_simulate_black_friday';
const DEBUG_BLACK_FRIDAY_EXPIRES_AT_KEY = 'debug_black_friday_expires_at';
const DEBUG_SIMULATE_CUSTOM_PROMO_KEY = 'debug_simulate_custom_promo';
const DEBUG_CUSTOM_PROMO_EXPIRES_AT_KEY = 'debug_custom_promo_expires_at';

type PromoListener = () => void;
const listeners: Set<PromoListener> = new Set();

function notifyListeners(): void {
  listeners.forEach(listener => listener());
}

function getNumber(key: string): number | null {
  const rawValue = storage.getString(key);
  if (rawValue === undefined) {
    return null;
  }
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Subscribe to promo state changes (activation, expiration, debug toggles).
 */
export function subscribeToPromoChanges(listener: PromoListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Activate the 24-hour Welcome Promo window when the user dismisses the First-Open Paywall.
 * Does not overwrite an existing timestamp unless `force` is true.
 */
export function activateWelcomePromo(durationHours = 24, force = false): void {
  if (isPremiumEnabled() && !force) {
    return;
  }

  const existing = getNumber(WELCOME_PROMO_EXPIRES_AT_KEY);
  if (existing !== null && !force) {
    return;
  }

  const expiresAt = Date.now() + durationHours * 60 * 60 * 1000;
  storage.set(WELCOME_PROMO_EXPIRES_AT_KEY, String(expiresAt));
  notifyListeners();
}

/**
 * Activate the Welcome Promo with a custom duration in milliseconds (for debug testing).
 */
export function activateWelcomePromoMs(durationMs: number): void {
  const expiresAt = Date.now() + durationMs;
  storage.set(WELCOME_PROMO_EXPIRES_AT_KEY, String(expiresAt));
  notifyListeners();
}

/**
 * Returns the expiration timestamp (ms) of the Welcome Promo, or null if never activated.
 */
export function getWelcomePromoExpiresAt(): number | null {
  return getNumber(WELCOME_PROMO_EXPIRES_AT_KEY);
}

/**
 * Returns the remaining milliseconds for the Welcome Promo, or 0 if inactive/expired.
 */
export function getWelcomePromoRemainingMs(): number {
  if (isPremiumEnabled()) {
    return 0;
  }
  const expiresAt = getWelcomePromoExpiresAt();
  if (!expiresAt) {
    return 0;
  }
  return Math.max(0, expiresAt - Date.now());
}

/**
 * Whether the Welcome Promo is currently within its active 24h window.
 */
export function isWelcomePromoActive(): boolean {
  return getWelcomePromoRemainingMs() > 0;
}

/**
 * Toggle local Black Friday simulation (for testing without changing RevenueCat metadata).
 */
export function setDebugBlackFriday(enabled: boolean, durationHours = 48): void {
  storage.set(DEBUG_SIMULATE_BLACK_FRIDAY_KEY, enabled ? 'true' : 'false');
  if (enabled) {
    const expiresAt = Date.now() + durationHours * 60 * 60 * 1000;
    storage.set(DEBUG_BLACK_FRIDAY_EXPIRES_AT_KEY, String(expiresAt));
  } else {
    storage.delete(DEBUG_BLACK_FRIDAY_EXPIRES_AT_KEY);
  }
  notifyListeners();
}

export function isDebugBlackFridayEnabled(): boolean {
  return storage.getString(DEBUG_SIMULATE_BLACK_FRIDAY_KEY) === 'true';
}

export function getDebugBlackFridayExpiresAt(): number | null {
  return getNumber(DEBUG_BLACK_FRIDAY_EXPIRES_AT_KEY);
}

/**
 * Toggle local localized custom remote promo simulation (e.g. New Year campaign, priority 4).
 */
export function setDebugCustomPromo(enabled: boolean, durationHours = 48): void {
  storage.set(DEBUG_SIMULATE_CUSTOM_PROMO_KEY, enabled ? 'true' : 'false');
  if (enabled) {
    const expiresAt = Date.now() + durationHours * 60 * 60 * 1000;
    storage.set(DEBUG_CUSTOM_PROMO_EXPIRES_AT_KEY, String(expiresAt));
  } else {
    storage.delete(DEBUG_CUSTOM_PROMO_EXPIRES_AT_KEY);
  }
  notifyListeners();
}

export function isDebugCustomPromoEnabled(): boolean {
  return storage.getString(DEBUG_SIMULATE_CUSTOM_PROMO_KEY) === 'true';
}

export function getDebugCustomPromoExpiresAt(): number | null {
  return getNumber(DEBUG_CUSTOM_PROMO_EXPIRES_AT_KEY);
}

/**
 * Reset all promo state (used by Debug screen and fresh install simulation).
 */
export function resetPromoState(): void {
  storage.delete(WELCOME_PROMO_EXPIRES_AT_KEY);
  storage.delete(DEBUG_SIMULATE_BLACK_FRIDAY_KEY);
  storage.delete(DEBUG_BLACK_FRIDAY_EXPIRES_AT_KEY);
  storage.delete(DEBUG_SIMULATE_CUSTOM_PROMO_KEY);
  storage.delete(DEBUG_CUSTOM_PROMO_EXPIRES_AT_KEY);
  notifyListeners();
}

/**
 * Format remaining milliseconds into `[D<daysLabel> ]HH:MM:SS`.
 */
export function formatCountdownHHMMSS(remainingMs: number, daysLabel?: string): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = daysLabel ? Math.floor(totalSeconds / 86400) : 0;
  const remainingAfterDays = days > 0 ? totalSeconds % 86400 : totalSeconds;
  const hours = Math.floor(remainingAfterDays / 3600);
  const minutes = Math.floor((remainingAfterDays % 3600) / 60);
  const seconds = remainingAfterDays % 60;
  const timeStr = [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
  return days > 0 && daysLabel ? `${days}${daysLabel} ${timeStr}` : timeStr;
}
