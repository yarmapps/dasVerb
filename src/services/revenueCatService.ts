import { Platform, Linking } from 'react-native';
import type { IntlShape } from 'react-intl';
import Purchases, {
  LOG_LEVEL,
  PurchasesPackage,
  PurchasesOffering,
  CustomerInfo,
  PurchasesOfferings,
  PACKAGE_TYPE,
} from 'react-native-purchases';
import { setPremiumEnabled, isPremiumEnabled } from './premiumAccessService';
import { setTrialStartDate, getTrialStartDate } from './usageService';
import { scheduleTrialReminder } from './notificationService';
import { isFeatureEnabled } from './featuresService';
import { ensureInitialPremiumBackup, restoreCloudProgress } from './cloudSyncService';
import {
  activateWelcomePromo,
  getDebugBlackFridayExpiresAt,
  getDebugCustomPromoExpiresAt,
  getWelcomePromoExpiresAt,
  isDebugBlackFridayEnabled,
  isDebugCustomPromoEnabled,
  isWelcomePromoActive,
} from './promoService';
import {
  evaluatePromoSchedule,
  extractLocalizedStrings,
  getCanonicalPromoType,
  isRemotePromoOffering,
  parsePromoPriority,
  resolveLocalizedPromoText,
} from '../utils/promoMetadataParser';
import { initAppsFlyer } from './appsFlyerService';

/* ── API keys ──────────────────────────────────────────────── */
const API_KEYS = {
  ios: process.env.EXPO_PUBLIC_REVENUE_CAT_IOS_KEY || 'test_XaREDugSrXVhJcPAWsIWRfDkgLd',
  android: process.env.EXPO_PUBLIC_REVENUE_CAT_ANDROID_KEY || 'test_XaREDugSrXVhJcPAWsIWRfDkgLd',
};

/* ── Dev guard (prevents fake installs/customers during dev & E2E) ─ */
function isRevenueCatEnabled(): boolean {
  return !__DEV__ || process.env.EXPO_PUBLIC_ENABLE_DEV_PURCHASES === 'true';
}
let isRevenueCatConfigured = false;

/* ── Entitlement identifier (matches RevenueCat dashboard) ─ */
export const PREMIUM_ENTITLEMENT = 'premium';

/* ── Helpers ───────────────────────────────────────────────── */
function isEntitlementActive(info: CustomerInfo): boolean {
  return info.entitlements.active[PREMIUM_ENTITLEMENT] !== undefined;
}

function updatePremiumFromCustomerInfo(info: CustomerInfo): void {
  const isPremium = isEntitlementActive(info);
  if (__DEV__) {
    console.log('[RevenueCat] updatePremiumFromCustomerInfo:', {
      isPremium,
      activeEntitlements: Object.keys(info.entitlements.active),
      allEntitlements: Object.keys(info.entitlements.all),
    });
  }
  setPremiumEnabled(isPremium);
}

function formatPrice(amount: number, currencyCode: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

/* ── Public API ────────────────────────────────────────────── */

/**
 * Call once at app startup (before any purchase-related UI).
 */
export async function initRevenueCat(): Promise<void> {
  if (!isRevenueCatEnabled()) {
    if (__DEV__) {
      console.log(
        '[RevenueCat] Disabled in __DEV__ (run with EXPO_PUBLIC_ENABLE_DEV_PURCHASES=true to test purchases)',
      );
    }
    return;
  }

  if (!isFeatureEnabled('ENABLE_PREMIUM')) {
    if (__DEV__) {
      console.log('[RevenueCat] ENABLE_PREMIUM is false, skipping initialization');
    }
    return;
  }

  const apiKey = Platform.OS === 'ios' ? API_KEYS.ios : API_KEYS.android;

  if (!apiKey) {
    if (__DEV__) {
      console.log('[RevenueCat] No API key provided for platform', Platform.OS);
    }
    return;
  }

  // Guard against using test_ keys in non-dev builds where native billing might throw
  if (!__DEV__ && apiKey.startsWith('test_')) {
    console.warn(
      '[RevenueCat] Skipping Purchases.configure: test keys cannot be used in release builds',
    );
    return;
  }

  try {
    if (__DEV__) {
      Purchases.setLogLevel(LOG_LEVEL.VERBOSE);
    }

    Purchases.configure({ apiKey });
    isRevenueCatConfigured = true;

    // Enable Apple Search Ads attribution token collection via AdServices
    if (Platform.OS === 'ios') {
      Purchases.enableAdServicesAttributionTokenCollection();
    }

    // Initialize AppsFlyer and link attribution UID with RevenueCat
    initAppsFlyer().catch(() => {});

    // Listen for subscription status changes (renewals, cancellations, etc.)
    Purchases.addCustomerInfoUpdateListener(updatePremiumFromCustomerInfo);

    // Sync current status on launch
    await checkPremiumStatus();
  } catch (error) {
    if (__DEV__) {
      console.warn('[RevenueCat] Purchases.configure failed:', error);
    }
  }
}

/**
 * Check current entitlement status and update the local flag.
 */
export async function checkPremiumStatus(): Promise<boolean> {
  if (!isRevenueCatConfigured) {
    return isPremiumEnabled();
  }

  if (!isFeatureEnabled('ENABLE_PREMIUM')) {
    return isPremiumEnabled();
  }

  try {
    const customerInfo = await Purchases.getCustomerInfo();
    const isPremium = isEntitlementActive(customerInfo);
    setPremiumEnabled(isPremium);
    if (isPremium) {
      ensureInitialPremiumBackup().catch(err => {
        if (__DEV__) {
          console.warn('[RevenueCat] Background initial backup check failed:', err);
        }
      });
    }
    return isPremium;
  } catch (error) {
    if (__DEV__) {
      console.warn('[RevenueCat] Failed to check premium status:', error);
    }
    return false;
  }
}

/**
 * Get the current RevenueCat App User ID.
 */
export async function getRevenueCatAppUserID(): Promise<string | null> {
  if (!isRevenueCatConfigured) {
    return null;
  }

  try {
    return await Purchases.getAppUserID();
  } catch (error) {
    if (__DEV__) {
      console.warn('[RevenueCat] Failed to get App User ID:', error);
    }
    return null;
  }
}

/**
 * Fetch the current offerings (packages with localised prices).
 * Returns `null` when offerings are unavailable.
 */
export async function getOfferings(): Promise<PurchasesOfferings | null> {
  if (!isRevenueCatConfigured) {
    return null;
  }

  try {
    const offerings = await Purchases.getOfferings();
    if (__DEV__) {
      console.log('[RevenueCat] getOfferings raw result:', {
        hasCurrent: offerings.current !== null,
        currentPackages: offerings.current?.availablePackages?.map(p => ({
          identifier: p.identifier,
          packageType: p.packageType,
          productId: p.product?.identifier,
          priceString: p.product?.priceString,
        })),
        allOfferingKeys: Object.keys(offerings.all || {}),
      });
    }
    const activeOffering =
      offerings.current ||
      offerings.all?.premium ||
      (offerings.all ? Object.values(offerings.all)[0] : null);

    if (activeOffering && activeOffering.availablePackages?.length > 0) {
      return {
        ...offerings,
        current: activeOffering,
      };
    }

    return null;
  } catch (error) {
    if (__DEV__) {
      console.warn('[RevenueCat] Failed to fetch offerings:', error);
    }
    return null;
  }
}

export type PromoType = string;

export interface ActivePromoInfo {
  type: PromoType;
  offeringId?: string;
  priority: number;
  pkg?: PurchasesPackage;
  priceString: string;
  monthlyPriceString: string;
  originalPriceString: string;
  discountPercent: number;
  expiresAt: number | null;
  localizedTags?: Record<string, string>;
  localizedSaleBadges?: Record<string, string>;
}

const DEBUG_CUSTOM_PROMO_TAGS: Record<string, string> = {
  de: 'NEUJAHRS-AKTION',
  en: 'NEW YEAR SALE',
  ru: 'НОВОГОДНЯЯ АКЦИЯ',
  uk: 'НОВОРІЧНА АКЦІЯ',
  es: 'OFERTA AÑO NUEVO',
  fr: 'PROMO NOUVEL AN',
  it: 'PROMO CAPODANNO',
  pt: 'OFERTA ANO NOVO',
  pl: 'NOWY ROK PROMO',
  nl: 'NIEUWJAARSACTIE',
  cs: 'NOVOROČNÍ AKCE',
  sk: 'NOVOROČNÁ AKCIA',
  hu: 'ÚJÉVI AKCIÓ',
  ro: 'OFERTĂ ANUL NOU',
  hr: 'NOVOGOD. AKCIJA',
  sl: 'NOVOLETNA AKCIJA',
  el: 'ΝΕΟ ΕΤΟΣ • SALE',
  tr: 'YILBAŞI FIRSATI',
  ar: 'عرض العام الجديد',
  fa: 'تخفیف سال نو',
  id: 'PROMO TAHUN BARU',
  vi: 'ƯU ĐÃI NĂM MỚI',
};

/**
 * Resolve the display tag for an active promo using RevenueCat localized metadata,
 * falling back to built-in translation keys for legacy promo types.
 */
export function resolvePromoTag(promo: ActivePromoInfo, intl: IntlShape): string {
  const remoteTag = resolveLocalizedPromoText(promo.localizedTags, intl.locale);
  if (remoteTag) {
    return remoteTag;
  }

  if (promo.type === 'welcome') {
    return intl.formatMessage({ id: 'promoBanner.welcomeTag' });
  }
  if (promo.type === 'black_friday') {
    return intl.formatMessage({ id: 'promoBanner.blackFridayTag' });
  }
  return intl.formatMessage({ id: 'promoBanner.saleBadge' });
}

/**
 * Resolve the short starburst badge label (e.g. "SALE" / "АКЦИЯ"), preferring
 * optional `metadata.saleBadge` localization over the built-in translation key.
 */
export function resolvePromoSaleBadge(
  promo: ActivePromoInfo | null | undefined,
  intl: IntlShape,
): string {
  if (promo) {
    const remoteBadge = resolveLocalizedPromoText(promo.localizedSaleBadges, intl.locale);
    if (remoteBadge) {
      return remoteBadge;
    }
  }
  return intl.formatMessage({ id: 'promoBanner.saleBadge' });
}

export interface FreeTrialInfo {
  count: number;
  unit: 'day' | 'week' | 'month' | 'year';
}

export interface MappedPackage {
  pkg: PurchasesPackage;
  priceString: string;
  /** Price per month string (only for 3m / 6m / 12m) */
  monthlyPriceString?: string;
  /** Free trial info */
  freeTrialInfo?: FreeTrialInfo;
}

export type MappedPackages = {
  monthly: MappedPackage | null;
  threeMonth: MappedPackage | null;
  sixMonth?: MappedPackage | null;
  yearly: MappedPackage | null;
  activePromo?: ActivePromoInfo | null;
};

/**
 * Evaluate remote RevenueCat promo offering schedule & priority.
 */
function evaluateRemotePromoOffering(offering: PurchasesOffering): {
  active: boolean;
  expiresAt: number | null;
  priority: number;
} {
  const priority = parsePromoPriority(offering.metadata?.priority, 3);
  const schedule = evaluatePromoSchedule(offering.metadata);
  return {
    active: schedule.active,
    expiresAt: schedule.expiresAt,
    priority,
  };
}

/**
 * Resolve active promo fallback info when local promo state is active (or before RevenueCat finishes loading).
 */
export function getActivePromoFallback(): ActivePromoInfo | null {
  if (isDebugCustomPromoEnabled()) {
    return {
      type: 'promo_new_year',
      offeringId: 'promo_new_year',
      priority: 4,
      priceString: '€12.99',
      monthlyPriceString: '€1.08',
      originalPriceString: '€24.99',
      discountPercent: 78,
      expiresAt: getDebugCustomPromoExpiresAt(),
      localizedTags: DEBUG_CUSTOM_PROMO_TAGS,
    };
  }

  if (isDebugBlackFridayEnabled()) {
    return {
      type: 'black_friday',
      offeringId: 'premium_black_friday',
      priority: 3,
      priceString: '€12.99',
      monthlyPriceString: '€1.08',
      originalPriceString: '€24.99',
      discountPercent: 78,
      expiresAt: getDebugBlackFridayExpiresAt(),
    };
  }

  if (isWelcomePromoActive()) {
    return {
      type: 'welcome',
      offeringId: 'premium_welcome',
      priority: 2,
      priceString: '€16.99',
      monthlyPriceString: '€1.42',
      originalPriceString: '€24.99',
      discountPercent: 72,
      expiresAt: getWelcomePromoExpiresAt(),
    };
  }

  return null;
}

/**
 * Map the current offering into a typed record keyed by plan id.
 * Returns `null` when the offering cannot be loaded.
 */
export async function getMappedPackages(): Promise<MappedPackages | null> {
  const offerings = await getOfferings();

  if (offerings?.current && offerings.current.availablePackages.length > 0) {
    const packagesList = offerings.current.availablePackages;

    const findPackage = (
      packageId: string,
      iosProductId: string,
      androidProductId: string,
    ): PurchasesPackage | undefined =>
      packagesList.find(
        p =>
          p.identifier === packageId ||
          p.product?.identifier === iosProductId ||
          p.product?.identifier === androidProductId,
      );

    const monthlyPackage = findPackage(
      '$rc_monthly',
      'dasverb_premium_monthly',
      'dasverb_premium_monthly:dasverb-premium-monthly',
    );
    const threeMonthPackage = findPackage(
      '$rc_three_month',
      'dasverb_premium_3months',
      'dasverb_premium_3months:dasverb-premium-3months',
    );
    const sixMonthPackage = findPackage(
      '$rc_six_month',
      'dasverb_premium_6months',
      'dasverb_premium_6months:dasverb-premium-6months',
    );
    const yearlyPackage = findPackage(
      '$rc_annual',
      'dasverb_premium_year',
      'dasverb_premium_yearly:dasverb-premium-yearly',
    );

    const userHadTrial = getTrialStartDate() !== null;

    const buildMapped = (pkg: PurchasesPackage | undefined): MappedPackage | null => {
      if (!pkg) {
        return null;
      }

      const mapped: MappedPackage = {
        pkg,
        priceString: pkg.product?.priceString || '$4.99',
      };

      // Extract free trial info from introPrice only if user has not activated a trial previously
      if (!userHadTrial) {
        const intro = pkg.product?.introPrice;
        if (intro && intro.price === 0 && intro.periodNumberOfUnits > 0) {
          const unit = intro.periodUnit?.toLowerCase() as FreeTrialInfo['unit'];
          mapped.freeTrialInfo = { count: intro.periodNumberOfUnits, unit: unit || 'day' };
        }
      }

      return mapped;
    };

    const threeMonthMapped = buildMapped(threeMonthPackage);
    if (threeMonthMapped && threeMonthPackage?.product?.price) {
      const { price, currencyCode } = threeMonthPackage.product;
      threeMonthMapped.monthlyPriceString = formatPrice(price / 3, currencyCode || 'USD');
    }

    const sixMonthMapped = buildMapped(sixMonthPackage);
    if (sixMonthMapped && sixMonthPackage?.product?.price) {
      const { price, currencyCode } = sixMonthPackage.product;
      sixMonthMapped.monthlyPriceString = formatPrice(price / 6, currencyCode || 'USD');
    }

    const yearlyMapped = buildMapped(yearlyPackage);
    if (yearlyMapped && yearlyPackage?.product?.price) {
      const { price, currencyCode } = yearlyPackage.product;
      yearlyMapped.monthlyPriceString = formatPrice(price / 12, currencyCode || 'USD');
    }

    // Evaluate candidate promos by RevenueCat offering priority
    const candidates: ActivePromoInfo[] = [];
    const originalAnnualPriceString = yearlyPackage?.product?.priceString ?? '€24.99';
    const monthlyPriceNum = monthlyPackage?.product?.price ?? 4.99;
    const annualIfMonthly = monthlyPriceNum > 0 ? monthlyPriceNum * 12 : 59.88;

    const buildPromoCandidate = (
      type: PromoType,
      offering: PurchasesOffering | undefined,
      priority: number,
      expiresAt: number | null,
      fallbackPriceStr: string,
      fallbackMonthlyStr: string,
      fallbackDiscount: number,
      fallbackOfferingId?: string,
      fallbackLocalizedTags?: Record<string, string>,
    ): ActivePromoInfo => {
      const promoPkg =
        offering?.annual ??
        offering?.availablePackages.find(
          packageItem => packageItem.packageType === PACKAGE_TYPE.ANNUAL,
        ) ??
        offering?.availablePackages[0];

      const offeringId = offering?.identifier ?? fallbackOfferingId;
      const localizedTags =
        extractLocalizedStrings(offering?.metadata?.tag) ?? fallbackLocalizedTags;
      const localizedSaleBadges = extractLocalizedStrings(offering?.metadata?.saleBadge);

      if (promoPkg?.product) {
        const { price, currencyCode, priceString, pricePerMonthString } = promoPkg.product;
        const monthlyPrice = price / 12;
        const monthlyPriceString =
          pricePerMonthString ?? formatPrice(monthlyPrice, currencyCode || 'EUR');
        const calculatedDiscount =
          annualIfMonthly > 0 && price > 0
            ? Math.round((1 - price / annualIfMonthly) * 100)
            : fallbackDiscount;

        return {
          type,
          offeringId,
          priority,
          pkg: promoPkg,
          priceString: priceString || fallbackPriceStr,
          monthlyPriceString,
          originalPriceString: originalAnnualPriceString,
          discountPercent: calculatedDiscount > 0 ? calculatedDiscount : fallbackDiscount,
          expiresAt,
          localizedTags,
          localizedSaleBadges,
        };
      }

      return {
        type,
        offeringId,
        priority,
        pkg: yearlyPackage,
        priceString: fallbackPriceStr,
        monthlyPriceString: fallbackMonthlyStr,
        originalPriceString: originalAnnualPriceString,
        discountPercent: fallbackDiscount,
        expiresAt,
        localizedTags,
        localizedSaleBadges,
      };
    };

    const welcomeOffering = offerings.all?.premium_welcome ?? offerings.all?.welcome;
    if (
      welcomeOffering &&
      welcomeOffering.availablePackages?.length > 0 &&
      !isPremiumEnabled() &&
      getWelcomePromoExpiresAt() === null
    ) {
      activateWelcomePromo(24);
    }

    if (isWelcomePromoActive()) {
      const welcomePriority = parsePromoPriority(welcomeOffering?.metadata?.priority, 2);
      candidates.push(
        buildPromoCandidate(
          'welcome',
          welcomeOffering,
          welcomePriority,
          getWelcomePromoExpiresAt(),
          '€16.99',
          '€1.42',
          72,
          welcomeOffering?.identifier ?? 'premium_welcome',
        ),
      );
    }

    const bfOffering = offerings.all?.premium_black_friday ?? offerings.all?.black_friday;
    if (isDebugBlackFridayEnabled()) {
      candidates.push(
        buildPromoCandidate(
          'black_friday',
          bfOffering,
          parsePromoPriority(bfOffering?.metadata?.priority, 3),
          getDebugBlackFridayExpiresAt(),
          '€12.99',
          '€1.08',
          78,
          bfOffering?.identifier ?? 'premium_black_friday',
        ),
      );
    }

    if (isDebugCustomPromoEnabled()) {
      const customOffering = offerings.all?.promo_new_year;
      candidates.push(
        buildPromoCandidate(
          'promo_new_year',
          customOffering,
          4,
          getDebugCustomPromoExpiresAt(),
          '€12.99',
          '€1.08',
          78,
          customOffering?.identifier ?? 'promo_new_year',
          DEBUG_CUSTOM_PROMO_TAGS,
        ),
      );
    }

    for (const offering of Object.values(offerings.all || {})) {
      if (!isRemotePromoOffering(offering.identifier, offering.metadata)) {
        continue;
      }
      if (
        isDebugBlackFridayEnabled() &&
        (offering.identifier === 'premium_black_friday' || offering.identifier === 'black_friday')
      ) {
        continue;
      }
      if (isDebugCustomPromoEnabled() && offering.identifier === 'promo_new_year') {
        continue;
      }

      const evalResult = evaluateRemotePromoOffering(offering);
      if (evalResult.active) {
        const promoType = getCanonicalPromoType(offering.identifier, offering.metadata);
        candidates.push(
          buildPromoCandidate(
            promoType,
            offering,
            evalResult.priority,
            evalResult.expiresAt,
            '€12.99',
            '€1.08',
            78,
          ),
        );
      }
    }

    candidates.sort(
      (firstCandidate, secondCandidate) =>
        secondCandidate.priority - firstCandidate.priority ||
        secondCandidate.discountPercent - firstCandidate.discountPercent,
    );
    const activePromo = candidates.length > 0 ? candidates[0] : null;

    if (monthlyPackage || threeMonthPackage || sixMonthPackage || yearlyPackage) {
      return {
        monthly: buildMapped(monthlyPackage),
        threeMonth: threeMonthMapped,
        sixMonth: sixMonthMapped,
        yearly: yearlyMapped,
        activePromo,
      };
    }
  }

  // In DEV, if RevenueCat Dashboard is not fully configured yet, return fallback mock packages for seamless testing
  if (__DEV__) {
    console.log('[RevenueCat] DEV mode: Using mock packages for local UI/flow testing');
    const userHadTrial = getTrialStartDate() !== null;
    return {
      monthly: {
        pkg: {
          identifier: '$rc_monthly',
          packageType: PACKAGE_TYPE.MONTHLY,
          product: {
            identifier: 'dasverb_premium_monthly',
            priceString: '€3.99',
            price: 3.99,
            currencyCode: 'EUR',
          },
        } as unknown as PurchasesPackage,
        priceString: '€3.99',
      },
      threeMonth: {
        pkg: {
          identifier: '$rc_three_month',
          packageType: PACKAGE_TYPE.THREE_MONTH,
          product: {
            identifier: 'dasverb_premium_3months',
            priceString: '€8.99',
            price: 8.99,
            currencyCode: 'EUR',
          },
        } as unknown as PurchasesPackage,
        priceString: '€8.99',
        monthlyPriceString: '€3.00',
      },
      sixMonth: {
        pkg: {
          identifier: '$rc_six_month',
          packageType: PACKAGE_TYPE.SIX_MONTH,
          product: {
            identifier: 'dasverb_premium_6months',
            priceString: '€14.99',
            price: 14.99,
            currencyCode: 'EUR',
          },
        } as unknown as PurchasesPackage,
        priceString: '€14.99',
        monthlyPriceString: '€2.50',
      },
      yearly: {
        pkg: {
          identifier: '$rc_annual',
          packageType: PACKAGE_TYPE.ANNUAL,
          product: {
            identifier: 'dasverb_premium_year',
            priceString: '€24.99',
            price: 24.99,
            currencyCode: 'EUR',
            introPrice: {
              price: 0,
              periodNumberOfUnits: 3,
              periodUnit: 'DAY',
            },
          },
        } as unknown as PurchasesPackage,
        priceString: '€24.99',
        monthlyPriceString: '€2.08',
        freeTrialInfo: userHadTrial ? undefined : { count: 3, unit: 'day' },
      },
      activePromo: getActivePromoFallback(),
    };
  }

  return null;
}

/**
 * Purchase a package. Returns `true` on success, `false` on user cancellation.
 * Throws on unexpected errors.
 */
export async function purchasePackage(pkg: PurchasesPackage): Promise<boolean> {
  if (!isRevenueCatConfigured) {
    return false;
  }

  try {
    if (__DEV__) {
      console.log('[RevenueCat] Purchasing package:', pkg.identifier, pkg.packageType);
    }
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    updatePremiumFromCustomerInfo(customerInfo);
    const hasPremium = customerInfo.entitlements.active[PREMIUM_ENTITLEMENT] !== undefined;

    if (hasPremium) {
      const intro = pkg.product?.introPrice;
      if (intro && intro.price === 0 && intro.periodNumberOfUnits > 0) {
        const nowMs = Date.now();
        setTrialStartDate(nowMs);
        scheduleTrialReminder(nowMs).catch(() => {});
      }
      ensureInitialPremiumBackup(true).catch(e => {
        if (__DEV__) {
          console.warn('[RevenueCat] Background initial backup creation failed:', e);
        }
      });
    }

    return hasPremium;
  } catch (error: unknown) {
    const errorRecord = error as { userCancelled?: boolean; message?: string };
    if (errorRecord.userCancelled) {
      if (__DEV__) {
        console.log('[RevenueCat] User cancelled purchase');
      }
      return false;
    }

    // In DEV: if StoreKit/Sandbox in simulator fails due to test key or mock package, activate premium for testing
    if (__DEV__) {
      console.warn('[RevenueCat] DEV purchase error (simulating activation):', error);
      setPremiumEnabled(true);
      return true;
    }

    throw error;
  }
}

/**
 * Restore previous purchases (e.g. after reinstall or device switch).
 * Returns `true` if premium entitlement was restored.
 */
export async function restorePurchases(): Promise<boolean> {
  if (!isRevenueCatConfigured) {
    return false;
  }

  try {
    const customerInfo = await Purchases.restorePurchases();
    updatePremiumFromCustomerInfo(customerInfo);
    const hasPremium = customerInfo.entitlements.active[PREMIUM_ENTITLEMENT] !== undefined;

    if (hasPremium) {
      await restoreCloudProgress('manual_restore');
    }

    return hasPremium;
  } catch (error) {
    if (__DEV__) {
      console.warn('[RevenueCat] Restore failed:', error);
    }
    throw error;
  }
}

/**
 * Open native subscription management UI (Google Play / App Store).
 */
export async function openManageSubscriptions(): Promise<void> {
  if (isRevenueCatConfigured) {
    try {
      await Purchases.showManageSubscriptions();
      return;
    } catch (error) {
      if (__DEV__) {
        console.warn(
          '[RevenueCat] Native showManageSubscriptions failed, falling back to URL:',
          error,
        );
      }
    }
  }

  try {
    if (Platform.OS === 'ios') {
      await Linking.openURL('https://apps.apple.com/account/subscriptions');
    } else {
      await Linking.openURL('https://play.google.com/store/account/subscriptions');
    }
  } catch (fallbackError) {
    if (__DEV__) {
      console.warn('[RevenueCat] Failed to open fallback subscription URL:', fallbackError);
    }
  }
}
