import { StyleSheet } from 'react-native';
import { ThemeColors } from '../../styles/themeColors';

export const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      top: -14,
      right: -10,
      width: 54,
      height: 54,
      alignItems: 'center',
      justifyContent: 'center',
      transform: [{ rotate: '12deg' }],
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.28,
      shadowRadius: 4,
      elevation: 6,
      zIndex: 10,
    },
    textContainer: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    saleText: {
      color: colors.white,
      fontSize: 8.5,
      fontWeight: '900',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      lineHeight: 10,
    },
    percentText: {
      color: colors.white,
      fontSize: 12.5,
      fontWeight: '900',
      letterSpacing: -0.3,
      lineHeight: 14,
    },
  });
