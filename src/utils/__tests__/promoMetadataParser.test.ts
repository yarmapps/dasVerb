import {
  evaluatePromoSchedule,
  extractLocalizedStrings,
  getCanonicalPromoType,
  isRemotePromoOffering,
  parsePromoPriority,
  resolveLocalizedPromoText,
} from '../promoMetadataParser';

describe('promoMetadataParser', () => {
  describe('evaluatePromoSchedule', () => {
    it('returns inactive when metadata is missing or enabled is false (kill switch)', () => {
      const insideWindow = Date.parse('2026-11-25T12:00:00.000Z');

      expect(evaluatePromoSchedule(undefined, insideWindow)).toEqual({
        active: false,
        expiresAt: null,
      });
      expect(
        evaluatePromoSchedule(
          {
            isPromo: true,
            enabled: false,
            startDate: '2026-11-20T00:00:00Z',
            endDate: '2026-12-02T23:59:59Z',
          },
          insideWindow,
        ),
      ).toEqual({
        active: false,
        expiresAt: null,
      });
    });

    it('supports manual toggle when enabled is true and no dates are provided', () => {
      expect(
        evaluatePromoSchedule(
          {
            isPromo: true,
            enabled: true,
          },
          Date.parse('2026-05-10T10:00:00.000Z'),
        ),
      ).toEqual({
        active: true,
        expiresAt: null,
      });
    });

    it('fails closed on malformed dates or invalid calendar days (e.g. non-leap Feb 29)', () => {
      const nowMs = Date.parse('2026-03-01T12:00:00.000Z');

      expect(
        evaluatePromoSchedule(
          {
            isPromo: true,
            enabled: true,
            startDate: 'not-a-valid-date',
            endDate: '2026-12-01',
          },
          nowMs,
        ),
      ).toEqual({ active: false, expiresAt: null });

      expect(
        evaluatePromoSchedule(
          {
            isPromo: true,
            enabled: true,
            startDate: '2026-02-29',
            endDate: '2026-03-05',
          },
          nowMs,
        ),
      ).toEqual({ active: false, expiresAt: null });

      expect(
        evaluatePromoSchedule(
          {
            isPromo: true,
            enabled: true,
            startDate: '04-31',
            endDate: '05-02',
          },
          nowMs,
        ),
      ).toEqual({ active: false, expiresAt: null });
    });

    it('evaluates fixed ISO windows strictly inside [startDate, endDate]', () => {
      const metadata = {
        isPromo: true,
        enabled: true,
        startDate: '2026-06-21',
        endDate: '2026-06-28',
      };
      const expectedEnd = Date.parse('2026-06-28T23:59:59.999Z');

      expect(evaluatePromoSchedule(metadata, Date.parse('2026-06-20T23:59:59.999Z')).active).toBe(
        false,
      );
      expect(evaluatePromoSchedule(metadata, Date.parse('2026-06-21T00:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: expectedEnd,
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2026-06-29T00:00:00.000Z')).active).toBe(
        false,
      );
    });

    it('repeats ISO dates annually when recurringYearly is true', () => {
      const metadata = {
        isPromo: true,
        enabled: true,
        recurringYearly: true,
        startDate: '2026-11-20T00:00:00Z',
        endDate: '2026-12-02T23:59:59Z',
      };

      const nov2027 = Date.parse('2027-11-25T15:00:00.000Z');
      expect(evaluatePromoSchedule(metadata, nov2027)).toEqual({
        active: true,
        expiresAt: Date.parse('2027-12-02T23:59:59.000Z'),
      });

      const nov2030 = Date.parse('2030-11-20T00:00:00.000Z');
      expect(evaluatePromoSchedule(metadata, nov2030)).toEqual({
        active: true,
        expiresAt: Date.parse('2030-12-02T23:59:59.000Z'),
      });

      const oct2028 = Date.parse('2028-10-15T12:00:00.000Z');
      expect(evaluatePromoSchedule(metadata, oct2028)).toEqual({
        active: false,
        expiresAt: null,
      });
    });

    it('normalizes yearless MM-DD date-only bounds to 00:00:00.000Z and 23:59:59.999Z', () => {
      const metadata = {
        isPromo: true,
        enabled: true,
        startDate: '11-20',
        endDate: '12-02',
      };

      expect(evaluatePromoSchedule(metadata, Date.parse('2027-11-20T00:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: Date.parse('2027-12-02T23:59:59.999Z'),
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2027-11-19T23:59:59.999Z')).active).toBe(
        false,
      );
    });

    it('handles cross-year wrap-around windows (12-26 -> 01-07)', () => {
      const metadata = {
        isPromo: true,
        enabled: true,
        startDate: '12-26T00:00:00Z',
        endDate: '01-07T23:59:59Z',
      };

      expect(evaluatePromoSchedule(metadata, Date.parse('2026-12-25T23:59:59.000Z'))).toEqual({
        active: false,
        expiresAt: null,
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2026-12-28T10:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: Date.parse('2027-01-07T23:59:59.000Z'),
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2027-01-02T10:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: Date.parse('2027-01-07T23:59:59.000Z'),
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2027-01-08T00:00:00.000Z'))).toEqual({
        active: false,
        expiresAt: null,
      });
    });

    it('clamps recurring Feb 29 dates safely in non-leap years vs leap years', () => {
      const metadata = {
        isPromo: true,
        enabled: true,
        startDate: '02-28',
        endDate: '02-29',
      };

      expect(evaluatePromoSchedule(metadata, Date.parse('2027-02-28T12:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: Date.parse('2027-02-28T23:59:59.999Z'),
      });
      expect(evaluatePromoSchedule(metadata, Date.parse('2028-02-29T12:00:00.000Z'))).toEqual({
        active: true,
        expiresAt: Date.parse('2028-02-29T23:59:59.999Z'),
      });
    });
  });

  describe('localization and offering helpers', () => {
    it('extracts normalized locale maps and resolves exact -> base -> en -> first -> null', () => {
      const map = extractLocalizedStrings({
        ' pt-BR ': '  OFERTA ESPECIAL ',
        EN: 'SPRING SALE',
        DE: 'FRÜHLINGS-AKTION',
        empty: '   ',
      });

      expect(map).toEqual({
        'pt-br': 'OFERTA ESPECIAL',
        en: 'SPRING SALE',
        de: 'FRÜHLINGS-AKTION',
      });

      expect(resolveLocalizedPromoText(map, 'pt-BR')).toBe('OFERTA ESPECIAL');
      expect(resolveLocalizedPromoText(map, 'de-DE')).toBe('FRÜHLINGS-AKTION');
      expect(resolveLocalizedPromoText(map, 'fr-FR')).toBe('SPRING SALE');
      expect(resolveLocalizedPromoText({ tr: 'BAHAR FIRSATI' }, 'fr')).toBe('BAHAR FIRSATI');
      expect(resolveLocalizedPromoText(undefined, 'en')).toBeNull();
    });

    it('identifies remote promo offerings, excludes base offerings, and parses priorities', () => {
      expect(isRemotePromoOffering('default', { isPromo: true })).toBe(false);
      expect(isRemotePromoOffering('premium', { isPromo: true })).toBe(false);
      expect(isRemotePromoOffering('premium_v1', { isPromo: true })).toBe(false);
      expect(isRemotePromoOffering('premium_welcome', { isPromo: true })).toBe(false);
      expect(isRemotePromoOffering('welcome', { isPromo: true })).toBe(false);

      expect(isRemotePromoOffering('premium_black_friday', {})).toBe(true);
      expect(isRemotePromoOffering('black_friday', {})).toBe(true);
      expect(isRemotePromoOffering('promo_new_year', { isPromo: true })).toBe(true);
      expect(isRemotePromoOffering('promo_new_year', {})).toBe(false);

      expect(getCanonicalPromoType('premium_black_friday', { promoId: 'custom' })).toBe(
        'black_friday',
      );
      expect(getCanonicalPromoType('promo_spring', { promoId: 'spring_2027' })).toBe('spring_2027');
      expect(getCanonicalPromoType('promo_spring', {})).toBe('promo_spring');

      expect(parsePromoPriority(4, 3)).toBe(4);
      expect(parsePromoPriority('5', 3)).toBe(5);
      expect(parsePromoPriority(0, 3)).toBe(3);
      expect(parsePromoPriority('invalid', 3)).toBe(3);
    });
  });
});
