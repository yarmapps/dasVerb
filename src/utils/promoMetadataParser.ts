export interface PromoScheduleResult {
  active: boolean;
  expiresAt: number | null;
}

type RecurringDateSpec = {
  kind: 'recurring';
  month: number;
  day: number;
  timeSuffix: string;
};

type FixedDateSpec = {
  kind: 'fixed';
  timestampMs: number;
};

type ParsedDateSpec = RecurringDateSpec | FixedDateSpec;

const EXCLUDED_BASE_OFFERINGS = new Set([
  'default',
  'premium',
  'premium_v1',
  'premium_welcome',
  'welcome',
]);

const LEGACY_BLACK_FRIDAY_IDS = new Set(['premium_black_friday', 'black_friday']);

const YEARLESS_ISO_REGEX =
  /^(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const FULL_ISO_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/;

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidTimeParts(
  hourString?: string,
  minuteString?: string,
  secondString?: string,
): boolean {
  if (hourString === undefined || minuteString === undefined) {
    return true;
  }
  const hour = Number(hourString);
  const minute = Number(minuteString);
  const second = secondString !== undefined ? Number(secondString) : 0;
  return (
    Number.isInteger(hour) &&
    hour >= 0 &&
    hour <= 23 &&
    Number.isInteger(minute) &&
    minute >= 0 &&
    minute <= 59 &&
    Number.isInteger(second) &&
    second >= 0 &&
    second <= 59
  );
}

function buildTimeSuffix(
  bound: 'start' | 'end',
  hourString?: string,
  minuteString?: string,
  secondString?: string,
  millisecondString?: string,
  timezoneString?: string,
): string {
  if (hourString === undefined || minuteString === undefined) {
    return bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
  }
  const seconds = secondString ?? '00';
  const milliseconds = millisecondString ? `.${millisecondString.padEnd(3, '0')}` : '.000';
  const timezone = timezoneString ?? 'Z';
  return `T${hourString}:${minuteString}:${seconds}${milliseconds}${timezone}`;
}

function parseDateSpec(
  rawValue: unknown,
  bound: 'start' | 'end',
  forceRecurringYearly: boolean,
): ParsedDateSpec | null {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const trimmedValue = rawValue.trim();
  if (!trimmedValue) {
    return null;
  }

  const yearlessMatch = YEARLESS_ISO_REGEX.exec(trimmedValue);
  if (yearlessMatch) {
    const [
      ,
      monthString,
      dayString,
      hourString,
      minuteString,
      secondString,
      millisecondString,
      timezoneString,
    ] = yearlessMatch;
    const month = Number(monthString);
    const day = Number(dayString);
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > daysInMonthUtc(2024, month) ||
      !isValidTimeParts(hourString, minuteString, secondString)
    ) {
      return null;
    }
    return {
      kind: 'recurring',
      month,
      day,
      timeSuffix: buildTimeSuffix(
        bound,
        hourString,
        minuteString,
        secondString,
        millisecondString,
        timezoneString,
      ),
    };
  }

  const fullMatch = FULL_ISO_REGEX.exec(trimmedValue);
  if (fullMatch) {
    const [
      ,
      yearString,
      monthString,
      dayString,
      hourString,
      minuteString,
      secondString,
      millisecondString,
      timezoneString,
    ] = fullMatch;
    const year = Number(yearString);
    const month = Number(monthString);
    const day = Number(dayString);
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > daysInMonthUtc(year, month) ||
      !isValidTimeParts(hourString, minuteString, secondString)
    ) {
      return null;
    }
    const timeSuffix = buildTimeSuffix(
      bound,
      hourString,
      minuteString,
      secondString,
      millisecondString,
      timezoneString,
    );
    const timestampMs = Date.parse(`${yearString}-${monthString}-${dayString}${timeSuffix}`);
    if (Number.isNaN(timestampMs)) {
      return null;
    }
    if (forceRecurringYearly) {
      return { kind: 'recurring', month, day, timeSuffix };
    }
    return { kind: 'fixed', timestampMs };
  }

  const parsedMs = Date.parse(trimmedValue);
  if (Number.isNaN(parsedMs)) {
    return null;
  }
  if (forceRecurringYearly) {
    const dateObject = new Date(parsedMs);
    const hours = String(dateObject.getUTCHours()).padStart(2, '0');
    const minutes = String(dateObject.getUTCMinutes()).padStart(2, '0');
    const seconds = String(dateObject.getUTCSeconds()).padStart(2, '0');
    const milliseconds = String(dateObject.getUTCMilliseconds()).padStart(3, '0');
    return {
      kind: 'recurring',
      month: dateObject.getUTCMonth() + 1,
      day: dateObject.getUTCDate(),
      timeSuffix: `T${hours}:${minutes}:${seconds}.${milliseconds}Z`,
    };
  }

  return { kind: 'fixed', timestampMs: parsedMs };
}

function projectRecurringToYear(year: number, spec: RecurringDateSpec): number {
  const { month, day, timeSuffix } = spec;
  const clampedDay = Math.min(day, daysInMonthUtc(year, month));
  const paddedMonth = String(month).padStart(2, '0');
  const paddedDay = String(clampedDay).padStart(2, '0');
  return Date.parse(`${year}-${paddedMonth}-${paddedDay}${timeSuffix}`);
}

function resolveBoundTimestamp(spec: ParsedDateSpec | null, currentYear: number): number | null {
  if (!spec) {
    return null;
  }
  if (spec.kind === 'fixed') {
    return spec.timestampMs;
  }
  return projectRecurringToYear(currentYear, spec);
}

/**
 * Extract a normalized map of lowercase locale code -> trimmed display string
 * from RevenueCat offering metadata JSON objects.
 */
export function extractLocalizedStrings(rawValue: unknown): Record<string, string> | undefined {
  if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
    return undefined;
  }

  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawValue)) {
    const normalizedKey = key.trim().toLowerCase();
    const normalizedValue = typeof value === 'string' ? value.trim() : '';
    if (normalizedKey && normalizedValue) {
      result[normalizedKey] = normalizedValue;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Resolve a localized string from a metadata translation map:
 * exact locale -> base language code -> 'en' -> first available -> null.
 */
export function resolveLocalizedPromoText(
  map: Record<string, string> | undefined,
  locale: string,
): string | null {
  if (!map) {
    return null;
  }

  const normalizedLocale = locale.trim().toLowerCase();
  const baseLanguage = normalizedLocale.split('-')[0];

  if (normalizedLocale && map[normalizedLocale]) {
    return map[normalizedLocale];
  }
  if (baseLanguage && map[baseLanguage]) {
    return map[baseLanguage];
  }
  if (map.en) {
    return map.en;
  }

  for (const value of Object.values(map)) {
    if (value) {
      return value;
    }
  }

  return null;
}

/**
 * Parse a positive finite numeric priority from metadata, falling back when invalid or non-positive.
 */
export function parsePromoPriority(rawValue: unknown, fallback: number): number {
  const numericPriority = Number(rawValue);
  return Number.isFinite(numericPriority) && numericPriority > 0 ? numericPriority : fallback;
}

/**
 * Determine whether a RevenueCat offering represents a remote promotional campaign.
 */
export function isRemotePromoOffering(
  identifier: string,
  metadata?: Record<string, unknown> | null,
): boolean {
  if (EXCLUDED_BASE_OFFERINGS.has(identifier)) {
    return false;
  }
  return metadata?.isPromo === true || LEGACY_BLACK_FRIDAY_IDS.has(identifier);
}

/**
 * Resolve canonical promo type identifier for analytics and fallback label mapping.
 */
export function getCanonicalPromoType(
  identifier: string,
  metadata?: Record<string, unknown> | null,
): string {
  if (LEGACY_BLACK_FRIDAY_IDS.has(identifier)) {
    return 'black_friday';
  }
  if (typeof metadata?.promoId === 'string' && metadata.promoId.trim().length > 0) {
    return metadata.promoId.trim();
  }
  return identifier;
}

/**
 * Evaluate remote promo activation & expiration across fixed ISO dates,
 * ISO + `recurringYearly: true`, yearless `MM-DD` dates, and manual toggles.
 */
export function evaluatePromoSchedule(
  metadata?: Record<string, unknown> | null,
  nowMs: number = Date.now(),
): PromoScheduleResult {
  if (!metadata) {
    return { active: false, expiresAt: null };
  }

  const { enabled, recurringYearly, startDate, endDate } = metadata;

  if (enabled === false) {
    return { active: false, expiresAt: null };
  }

  const forceRecurring = recurringYearly === true;
  const hasStart = startDate !== undefined && startDate !== null && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== null && endDate !== '';

  if (hasStart || hasEnd) {
    const startSpec = hasStart ? parseDateSpec(startDate, 'start', forceRecurring) : null;
    const endSpec = hasEnd ? parseDateSpec(endDate, 'end', forceRecurring) : null;

    // Fail closed if a provided date string cannot be parsed so typos never permanently enable a promo.
    if ((hasStart && !startSpec) || (hasEnd && !endSpec)) {
      return { active: false, expiresAt: null };
    }

    const currentYear = new Date(nowMs).getUTCFullYear();

    if (startSpec?.kind === 'recurring' && endSpec?.kind === 'recurring') {
      const sameYearStart = projectRecurringToYear(currentYear, startSpec);
      const sameYearEnd = projectRecurringToYear(currentYear, endSpec);

      if (sameYearStart <= sameYearEnd) {
        const active = nowMs >= sameYearStart && nowMs <= sameYearEnd;
        return { active, expiresAt: active ? sameYearEnd : null };
      }

      // Cross-year wrap-around window (e.g. Dec 26 -> Jan 07)
      const prevYearStart = projectRecurringToYear(currentYear - 1, startSpec);
      if (nowMs >= prevYearStart && nowMs <= sameYearEnd) {
        return { active: true, expiresAt: sameYearEnd };
      }

      const nextYearEnd = projectRecurringToYear(currentYear + 1, endSpec);
      if (nowMs >= sameYearStart && nowMs <= nextYearEnd) {
        return { active: true, expiresAt: nextYearEnd };
      }

      return { active: false, expiresAt: null };
    }

    const startMs = resolveBoundTimestamp(startSpec, currentYear);
    const endMs = resolveBoundTimestamp(endSpec, currentYear);

    if (startMs !== null && nowMs < startMs) {
      return { active: false, expiresAt: null };
    }
    if (endMs !== null && nowMs > endMs) {
      return { active: false, expiresAt: null };
    }

    return { active: true, expiresAt: endMs };
  }

  if (enabled === true) {
    return { active: true, expiresAt: null };
  }

  return { active: false, expiresAt: null };
}
