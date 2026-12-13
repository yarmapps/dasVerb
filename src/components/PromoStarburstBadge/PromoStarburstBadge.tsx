import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleProp, ViewStyle } from 'react-native';
import { Svg, Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useIntl } from 'react-intl';
import { useAppTheme } from '../../context/ThemeContext';
import { createStyles } from './PromoStarburstBadge.styles';
import {
  ActivePromoInfo,
  getActivePromoFallback,
  getMappedPackages,
  resolvePromoSaleBadge,
} from '../../services/revenueCatService';
import { subscribeToPromoChanges } from '../../services/promoService';

interface PromoStarburstBadgeProps {
  /** Explicit discount percentage override (if omitted, fetched from active promo) */
  discountPercent?: number;
  style?: StyleProp<ViewStyle>;
}

// Mathematically generated 16-point symmetrical retail starburst path (54x54)
const STARBURST_PATH =
  'M 27.0 1.5 L 31.1 6.4 L 36.8 3.4 L 38.7 9.5 L 45.0 9.0 L 44.5 15.3 L 50.6 17.2 L 47.6 22.9 L 52.5 27.0 L 47.6 31.1 L 50.6 36.8 L 44.5 38.7 L 45.0 45.0 L 38.7 44.5 L 36.8 50.6 L 31.1 47.6 L 27.0 52.5 L 22.9 47.6 L 17.2 50.6 L 15.3 44.5 L 9.0 45.0 L 9.5 38.7 L 3.4 36.8 L 6.4 31.1 L 1.5 27.0 L 6.4 22.9 L 3.4 17.2 L 9.5 15.3 L 9.0 9.0 L 15.3 9.5 L 17.2 3.4 L 22.9 6.4 Z';

export const PromoStarburstBadge = memo(function PromoStarburstBadge({
  discountPercent: explicitPercent,
  style,
}: PromoStarburstBadgeProps) {
  const intl = useIntl();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [promo, setPromo] = useState<ActivePromoInfo | null>(() => getActivePromoFallback());
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const refreshPromo = () => {
      getMappedPackages()
        .then(mapped => {
          if (!cancelled) {
            setPromo(mapped?.activePromo ?? getActivePromoFallback());
            setNowMs(Date.now());
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPromo(getActivePromoFallback());
            setNowMs(Date.now());
          }
        });
    };

    refreshPromo();

    const unsubscribe = subscribeToPromoChanges(() => {
      if (!cancelled) {
        setPromo(getActivePromoFallback());
        setNowMs(Date.now());
        refreshPromo();
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!promo?.expiresAt) {
      return;
    }
    const remaining = Math.max(0, promo.expiresAt - Date.now());
    const timer = setTimeout(() => setNowMs(Date.now()), remaining);
    return () => clearTimeout(timer);
  }, [promo?.expiresAt]);

  const discount = explicitPercent ?? promo?.discountPercent;
  const isExpired =
    promo?.expiresAt !== null && promo?.expiresAt !== undefined && promo.expiresAt <= nowMs;

  if (!discount || (explicitPercent === undefined && isExpired)) {
    return null;
  }

  const saleLabel = resolvePromoSaleBadge(promo, intl);

  return (
    <View style={[styles.container, style]} pointerEvents="none" testID="promo-starburst-badge">
      <Svg width={54} height={54} viewBox="0 0 54 54">
        <Defs>
          <LinearGradient id="starburstGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colors.starburstGradient[0]} />
            <Stop offset="100%" stopColor={colors.starburstGradient[1]} />
          </LinearGradient>
        </Defs>
        <Path d={STARBURST_PATH} fill="url(#starburstGrad)" />
      </Svg>

      <View style={styles.textContainer}>
        <Text style={styles.saleText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {saleLabel}
        </Text>
        <Text
          style={styles.percentText}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {`-${discount}%`}
        </Text>
      </View>
    </View>
  );
});
