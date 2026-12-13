import {
  formatCountdownHHMMSS,
  getDebugCustomPromoExpiresAt,
  isDebugBlackFridayEnabled,
  isDebugCustomPromoEnabled,
  resetPromoState,
  setDebugBlackFriday,
  setDebugCustomPromo,
} from '../services/promoService';

describe('formatCountdownHHMMSS', () => {
  it('returns HH:MM:SS without day prefix when remaining time is under 24 hours', () => {
    const remainingUnder24HoursMs = (23 * 3600 + 59 * 60 + 59) * 1000;
    expect(formatCountdownHHMMSS(remainingUnder24HoursMs, 'д')).toBe('23:59:59');
    expect(formatCountdownHHMMSS(0, 'd')).toBe('00:00:00');
  });

  it('formats days and short unit without an intervening space when 24 hours or more remain', () => {
    const twoDaysPlusMs = (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000;
    const oneDayOneSecMs = (86400 + 1) * 1000;

    expect(formatCountdownHHMMSS(twoDaysPlusMs, 'd')).toBe('2d 03:04:05');
    expect(formatCountdownHHMMSS(oneDayOneSecMs, 'д')).toBe('1д 00:00:01');
  });

  it('keeps total hours when no daysLabel is provided', () => {
    const twentyFiveHoursMs = 25 * 3600 * 1000;
    expect(formatCountdownHHMMSS(twentyFiveHoursMs)).toBe('25:00:00');
  });
});

describe('promo debug state controls', () => {
  beforeEach(() => {
    resetPromoState();
  });

  it('toggles localized custom remote promo simulation and clears it on resetPromoState', () => {
    expect(isDebugCustomPromoEnabled()).toBe(false);
    expect(getDebugCustomPromoExpiresAt()).toBeNull();

    setDebugCustomPromo(true, 24);
    expect(isDebugCustomPromoEnabled()).toBe(true);
    expect(getDebugCustomPromoExpiresAt()).toBeGreaterThan(Date.now());

    setDebugBlackFriday(true, 12);
    expect(isDebugBlackFridayEnabled()).toBe(true);

    resetPromoState();
    expect(isDebugCustomPromoEnabled()).toBe(false);
    expect(getDebugCustomPromoExpiresAt()).toBeNull();
    expect(isDebugBlackFridayEnabled()).toBe(false);
  });
});
