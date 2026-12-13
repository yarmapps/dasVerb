import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Animated, LayoutAnimation, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FontAwesome5 } from '@expo/vector-icons';
import { useIntl } from 'react-intl';
import { useAppTheme } from '../../context/ThemeContext';
import { createStyles } from './PromoCountdownCard.styles';
import {
  ActivePromoInfo,
  PromoType,
  getActivePromoFallback,
  getMappedPackages,
  resolvePromoTag,
} from '../../services/revenueCatService';
import { formatCountdownHHMMSS, subscribeToPromoChanges } from '../../services/promoService';
import { soundService } from '../../services/soundService';
import { trackEvent } from '../../services/analyticsService';

interface PromoCountdownCardProps {
  isPremium: boolean;
  hidden?: boolean;
  onPress: (promoType: PromoType) => void;
}

export const PromoCountdownCard = memo(function PromoCountdownCard({
  isPremium,
  hidden = false,
  onPress,
}: PromoCountdownCardProps) {
  const intl = useIntl();
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [promo, setPromo] = useState<ActivePromoInfo | null>(() =>
    isPremium ? null : getActivePromoFallback(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const applyFallbackAndFetch = useCallback(() => {
    setPromo(getActivePromoFallback());
    setNowMs(Date.now());
    getMappedPackages()
      .then(mapped => {
        setPromo(mapped?.activePromo ?? getActivePromoFallback());
        setNowMs(Date.now());
      })
      .catch(() => {
        setPromo(getActivePromoFallback());
        setNowMs(Date.now());
      });
  }, []);

  useEffect(() => {
    if (isPremium) {
      return;
    }

    let cancelled = false;
    getMappedPackages()
      .then(mapped => {
        if (cancelled) {
          return;
        }
        setPromo(mapped?.activePromo ?? getActivePromoFallback());
        setNowMs(Date.now());
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setPromo(getActivePromoFallback());
        setNowMs(Date.now());
      });

    const unsubscribe = subscribeToPromoChanges(() => {
      if (!cancelled) {
        applyFallbackAndFetch();
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isPremium, applyFallbackAndFetch]);

  useEffect(() => {
    if (!promo?.expiresAt) {
      return;
    }

    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (promo.expiresAt && promo.expiresAt - current <= 0) {
        applyFallbackAndFetch();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [promo?.expiresAt, applyFallbackAndFetch]);

  const handlePress = useCallback(() => {
    if (!promo) {
      return;
    }
    soundService.playTapSound();
    trackEvent('promo_countdown_card_clicked', {
      promo_type: promo.type,
      offering_id: promo.offeringId,
      discount_percent: promo.discountPercent,
    });
    onPress(promo.type);
  }, [promo, onPress]);

  const remainingMs =
    promo?.expiresAt !== null && promo?.expiresAt !== undefined
      ? Math.max(0, promo.expiresAt - nowMs)
      : 0;
  const isExpired = promo?.expiresAt !== null && promo?.expiresAt !== undefined && remainingMs <= 0;
  const shouldBeVisible = !isPremium && !hidden && Boolean(promo) && !isExpired;

  const [animValue] = useState(() => new Animated.Value(0));
  const [secondsScaleAnim] = useState(() => new Animated.Value(1));
  const [isRendered, setIsRendered] = useState(false);

  const daysShortLabel = intl.formatMessage({ id: 'promoBanner.daysShort' });
  const countdownStr =
    promo?.expiresAt !== null && promo?.expiresAt !== undefined
      ? formatCountdownHHMMSS(remainingMs, daysShortLabel)
      : '';
  const lastColonIndex = countdownStr.lastIndexOf(':');
  const prefix = lastColonIndex >= 0 ? countdownStr.slice(0, lastColonIndex + 1) : countdownStr;
  const secondsStr = lastColonIndex >= 0 ? countdownStr.slice(lastColonIndex + 1) : '';

  const prevSecondsRef = useRef<string | null>(null);

  useEffect(() => {
    if (!secondsStr) {
      return;
    }
    if (prevSecondsRef.current !== null && prevSecondsRef.current !== secondsStr) {
      secondsScaleAnim.setValue(1.4);
      Animated.timing(secondsScaleAnim, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
    prevSecondsRef.current = secondsStr;
  }, [secondsStr, secondsScaleAnim]);

  useEffect(() => {
    let timer: NodeJS.Timeout | undefined;
    if (shouldBeVisible) {
      timer = setTimeout(() => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsRendered(true);
        animValue.setValue(0);
        Animated.spring(animValue, {
          toValue: 1,
          tension: 45,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }, 350);
    } else {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      animValue.setValue(0);
      timer = setTimeout(() => {
        setIsRendered(false);
      }, 0);
    }

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [shouldBeVisible, animValue]);

  const animatedStyle = useMemo(
    () => ({
      opacity: animValue,
      transform: [
        { translateY: animValue.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) },
        { scale: animValue.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
      ],
    }),
    [animValue],
  );

  const animatedSecondsStyle = useMemo(
    () => ({
      transform: [{ scale: secondsScaleAnim }],
    }),
    [secondsScaleAnim],
  );

  if (isPremium || hidden || !promo || !isRendered || isExpired) {
    return null;
  }

  const promoTag = resolvePromoTag(promo, intl);
  const discountBadgeLabel = intl.formatMessage(
    { id: 'premiumSheets.plans.discountBadge' },
    { percent: promo.discountPercent },
  );

  return (
    <Animated.View style={[styles.animatedContainer, animatedStyle]}>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={handlePress}
        style={styles.cardWrapper}
        testID="promo-countdown-card"
      >
        <LinearGradient
          colors={colors.promoCardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}
        >
          {/* Left: Clean Text Tag */}
          <View style={styles.leftContent}>
            <Text
              style={styles.promoTagText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {promoTag}
            </Text>
          </View>

          {/* Right: Theme-Adaptive CTA Timer + Chevron */}
          <View style={styles.rightContent}>
            {promo.expiresAt !== null && countdownStr !== '' && (
              <View style={styles.timerRow}>
                <Text style={styles.timerText}>{prefix}</Text>
                <Animated.View style={[styles.secondsBox, animatedSecondsStyle]}>
                  <Text style={styles.timerText}>{secondsStr}</Text>
                </Animated.View>
              </View>
            )}
            <FontAwesome5 name="chevron-right" size={13} style={styles.chevron} />
          </View>
        </LinearGradient>

        {/* Top-border floating discount pill (matching Paywall planBadge) */}
        <View style={styles.discountBadge}>
          <Text style={styles.discountBadgeText}>{discountBadgeLabel}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
});
