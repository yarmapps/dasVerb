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
      marginTop: 8,
    },
    cardWrapper: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.promoCardBorder,
      overflow: 'visible',
    },
    gradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md + 3,
      paddingBottom: Spacing.md,
      minHeight: 52,
      borderRadius: 11,
      overflow: 'hidden',
    },
    leftContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
      marginRight: Spacing.sm,
    },
    promoTagText: {
      color: isDark ? colors.white : colors.textPrimary,
      fontSize: 11,
      lineHeight: 16,
      fontWeight: '800',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      includeFontPadding: false,
      flexShrink: 1,
    },
    discountBadge: {
      position: 'absolute',
      top: -10,
      alignSelf: 'center',
      backgroundColor: colors.promoAccent,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 8,
      zIndex: 2,
    },
    discountBadgeText: {
      color: colors.promoAccentText,
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.3,
      textTransform: 'uppercase',
      textAlign: 'center',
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
      fontSize: Typography.fontSize.xs,
      lineHeight: 16,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      letterSpacing: 0,
      includeFontPadding: false,
    },
    secondsBox: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    chevron: {
      color: colors.promoAccent,
    },
  });
