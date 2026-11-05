import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Modal,
  Dimensions,
  Animated,
  Easing,
  Platform,
  StatusBar,
} from 'react-native';
import { Svg, Path, Defs, Mask, Rect } from 'react-native-svg';
import { FontAwesome5 } from '@expo/vector-icons';
import { useIntl } from 'react-intl';
import { useAppTheme } from '../../context/ThemeContext';
import { Spacing } from '../../styles/spacing';
import { createStyles } from './QuizSettingsOnboardingOverlay.styles';

export interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QuizSettingsOnboardingOverlayProps {
  visible: boolean;
  spotlightRect: SpotlightRect;
  onDismiss: () => void;
  onPressSpotlight?: () => void;
}

const { width: windowWidth } = Dimensions.get('window');

export function QuizSettingsOnboardingOverlay(
  props: QuizSettingsOnboardingOverlayProps,
): React.JSX.Element | null {
  const { visible, spotlightRect, onDismiss, onPressSpotlight } = props;
  const intl = useIntl();
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const fadeAnim = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    if (visible) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
  }, [visible, fadeAnim]);

  if (!visible) {
    return null;
  }

  const padding = 6;
  const statusBarOffset = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;

  const holeWidth = spotlightRect.width > 0 ? spotlightRect.width : 34;
  const holeHeight = spotlightRect.height > 0 ? spotlightRect.height : 34;
  const holeX = spotlightRect.x > 0 ? spotlightRect.x : windowWidth - Spacing.xl - 20 - holeWidth;
  const holeY = (spotlightRect.y > 0 ? spotlightRect.y : 140) + statusBarOffset;

  const holeCenterX = holeX + holeWidth / 2;
  const spotlightBottom = holeY + holeHeight + padding;
  const equalGap = 12;
  const tipY = 8;
  const baseY = 80;
  const arrowTop = spotlightBottom + equalGap - tipY;
  const arrowLeft = holeCenterX - 110;
  const tooltipTop = arrowTop + baseY + equalGap;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <Animated.View
        style={[styles.container, { opacity: fadeAnim }]}
        testID="quiz-settings-onboarding-overlay"
      >
        <Svg height="100%" width="100%" style={styles.spotlightMask} pointerEvents="none">
          <Defs>
            <Mask id="quizSettingsOnboardingMask" x="0" y="0" height="100%" width="100%">
              <Rect height="100%" width="100%" fill="white" />
              <Rect
                x={holeX - padding}
                y={holeY - padding}
                width={holeWidth + padding * 2}
                height={holeHeight + padding * 2}
                rx={(holeHeight + padding * 2) / 2}
                fill="black"
              />
            </Mask>
          </Defs>
          <Rect
            height="100%"
            width="100%"
            fill="rgba(0, 0, 0, 0.75)"
            mask="url(#quizSettingsOnboardingMask)"
          />
        </Svg>

        <Pressable
          style={styles.backdropPressable}
          onPress={onDismiss}
          testID="quiz-settings-onboarding-backdrop"
        />

        <TouchableOpacity
          style={[
            styles.spotlightHitArea,
            {
              left: holeX - padding,
              top: holeY - padding,
              width: holeWidth + padding * 2,
              height: holeHeight + padding * 2,
              borderRadius: (holeHeight + padding * 2) / 2,
            },
          ]}
          activeOpacity={0.8}
          onPress={onPressSpotlight || onDismiss}
          testID="quiz-settings-onboarding-spotlight-btn"
        />

        <View
          style={[styles.arrowContainer, { top: arrowTop, left: arrowLeft }]}
          pointerEvents="none"
        >
          <Svg width="100" height="90" viewBox="0 0 100 90">
            <Path
              d="M 14 80 Q 40 36 88 8"
              fill="none"
              stroke={colors.primary}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <Path
              d="M 70 11 L 88 8 L 77 23"
              fill="none"
              stroke={colors.primary}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>

        <View style={[styles.tooltipContainer, { top: tooltipTop }]}>
          <View style={styles.modalContent}>
            <Text style={styles.description}>
              {intl.formatMessage(
                { id: 'quizSettingsOnboarding.description' },
                {
                  keyboardIcon: (
                    <View style={styles.inlineIconWrapper} key="onboarding-keyboard-icon">
                      <FontAwesome5 name="keyboard" size={11} color={colors.textPrimary} />
                    </View>
                  ),
                  voiceIcon: (
                    <View style={styles.inlineIconWrapper} key="onboarding-voice-icon">
                      <FontAwesome5 name="venus-mars" size={11} color={colors.textPrimary} />
                    </View>
                  ),
                },
              )}
            </Text>

            <View style={styles.buttonRow}>
              <TouchableOpacity
                onPress={onDismiss}
                style={styles.dismissButton}
                activeOpacity={0.8}
                testID="quiz-settings-onboarding-dismiss-btn"
              >
                <Text style={styles.dismissButtonText}>
                  {intl.formatMessage({ id: 'quizSettingsOnboarding.gotIt' })}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}
