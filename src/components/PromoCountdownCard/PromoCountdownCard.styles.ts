import { StyleSheet, Platform, UIManager } from 'react-native';
import { ThemeColors } from '../../styles/themeColors';
import { Spacing } from '../../styles/spacing';
import { Typography } from '../../styles/typography';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    animatedContainer: {
      width: '100%',
    },
    cardWrapper: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.promoCardBorder,
      overflow: 'hidden',
    },
    gradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.lg,
      paddingVertical: Spacing.md,
      minHeight: 52,
    },
    leftContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm + 2,
      flexShrink: 1,
    },
    promoTagText: {
      color: isDark ? colors.white : colors.textPrimary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    discountBadge: {
      backgroundColor: colors.promoAccent,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 3,
      borderRadius: 8,
    },
    discountBadgeText: {
      color: colors.promoAccentText,
      fontSize: Typography.fontSize.xxs,
      fontWeight: '900',
      letterSpacing: 0.3,
    },
    rightContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm + 2,
      flexShrink: 0,
    },
    timerRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    timerText: {
      color: colors.promoAccent,
      fontSize: Typography.fontSize.sm,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      letterSpacing: 0.5,
    },
    secondsBox: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    chevron: {
      color: colors.promoAccent,
    },
  });
