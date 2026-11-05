import { StyleSheet, Dimensions, Platform } from 'react-native';
import { ThemeColors } from '../../styles/themeColors';
import { Spacing, BorderRadius } from '../../styles/spacing';

const { width: windowWidth } = Dimensions.get('window');

export const createStyles = (colors: ThemeColors, isDark = false) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    backdropPressable: {
      ...StyleSheet.absoluteFillObject,
    },
    spotlightMask: {
      ...StyleSheet.absoluteFillObject,
    },
    spotlightHitArea: {
      position: 'absolute',
      zIndex: 10002,
    },
    arrowContainer: {
      position: 'absolute',
      zIndex: 10001,
    },
    tooltipContainer: {
      position: 'absolute',
      alignSelf: 'center',
      width: windowWidth - Spacing.xl * 2,
      zIndex: 10000,
    },
    modalContent: {
      backgroundColor: colors.blockBackground,
      borderRadius: BorderRadius.xl,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.blockBorder,
      padding: Spacing.xl,
      elevation: 10,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.35 : 0.15,
      shadowRadius: 20,
    },
    description: {
      fontSize: 16,
      lineHeight: 24,
      marginBottom: Spacing.xl,
      textAlign: 'center',
      color: colors.textPrimary,
    },
    inlineIconWrapper: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.08)',
      justifyContent: 'center',
      alignItems: 'center',
      transform: [{ translateY: Platform.OS === 'ios' ? 8.5 : 6.5 }],
      marginHorizontal: 2,
    },
    buttonRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    dismissButton: {
      paddingVertical: 10,
      paddingHorizontal: Spacing.lg,
      borderRadius: 16,
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 5,
    },
    dismissButtonText: {
      fontWeight: 'bold',
      fontSize: 14,
      textTransform: 'uppercase',
      letterSpacing: 1,
      color: colors.white,
    },
  });
