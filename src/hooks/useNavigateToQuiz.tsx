import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  canStartQuiz,
  canWatchAdToday,
  getDailyCompletedQuizzesCount,
  getFreeDailyQuizzes,
} from '../services/usageService';
import { isPremiumEnabled } from '../services/premiumAccessService';
import { isNetworkConnected } from '../services/networkService';
import { trackEvent } from '../services/analyticsService';
import { DailyQuizLimitModal } from '../components/DailyQuizLimitModal/DailyQuizLimitModal';
import { OfflineLimitModal } from '../components/OfflineLimitModal/OfflineLimitModal';
import { PremiumSubscribeSheet } from '../components/PremiumSubscribeSheet/PremiumSubscribeSheet';
import { RootStackParamList } from '../types/navigation';
import { useFeatureFlag } from '../services/featuresService';

export type VerbQuizParams = RootStackParamList['VerbQuiz'];

export interface NavigationHandler {
  navigate: (screen: 'VerbQuiz', params: VerbQuizParams) => void;
  replace?: (screen: 'VerbQuiz', params: VerbQuizParams) => void;
}

export interface UseNavigateToQuizResult {
  navigateToQuiz: (params: VerbQuizParams, mode?: 'navigate' | 'replace') => void;
  openPaywall: (source?: 'daily_quiz_limit' | 'offline_limit' | 'level_lock') => void;
  dailyQuizLimitModalUI: React.ReactNode;
}

export function useNavigateToQuiz(navigation: NavigationHandler): UseNavigateToQuizResult {
  const isPremiumFeature = useFeatureFlag('ENABLE_PREMIUM');
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [paywallSource, setPaywallSource] = useState<
    'daily_quiz_limit' | 'offline_limit' | 'level_lock'
  >('daily_quiz_limit');
  const [pendingParams, setPendingParams] = useState<{
    params: VerbQuizParams;
    mode: 'navigate' | 'replace';
  } | null>(null);
  const openPaywallTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (openPaywallTimerRef.current) {
        clearTimeout(openPaywallTimerRef.current);
      }
    };
  }, []);

  const startActualQuiz = useCallback(
    (params: VerbQuizParams, mode: 'navigate' | 'replace' = 'navigate') => {
      if (mode === 'replace' && typeof navigation.replace === 'function') {
        navigation.replace('VerbQuiz', params);
      } else {
        navigation.navigate('VerbQuiz', params);
      }
    },
    [navigation],
  );

  const openPaywall = useCallback(
    (source: 'daily_quiz_limit' | 'offline_limit' | 'level_lock' = 'level_lock') => {
      setPaywallSource(source);
      setShowPaywall(true);
    },
    [],
  );

  const navigateToQuiz = useCallback(
    async (params: VerbQuizParams, mode: 'navigate' | 'replace' = 'navigate') => {
      // 1. Premium users bypass all limits, level locks, and offline checks
      if (isPremiumEnabled()) {
        startActualQuiz(params, mode);
        return;
      }

      // 2. Free users: A1 is fully open. For A2, B1, B2 and Categories, only the first 10 levels/items are open.
      if (params.categoryId) {
        if (params.isCheckpoint || (params.fromIndex !== undefined && params.fromIndex > 10)) {
          openPaywall('level_lock');
          return;
        }
      } else {
        const targetLevel = params.level || params.prefixCefrLevel;
        if (targetLevel && targetLevel !== 'A1') {
          if (params.isPrefixCheckpoint) {
            openPaywall('level_lock');
            return;
          }
          if (
            params.isCheckpoint &&
            (params.fromIndex === undefined ||
              params.fromIndex > 10 ||
              (params.toIndex !== undefined && params.toIndex > 10))
          ) {
            openPaywall('level_lock');
            return;
          }
          if (params.fromIndex !== undefined && params.fromIndex > 10) {
            openPaywall('level_lock');
            return;
          }
          if (params.levelNumber !== undefined && params.levelNumber > 10) {
            openPaywall('level_lock');
            return;
          }
          if (params.prefixLevelId) {
            const match = params.prefixLevelId.match(/\d+$/);
            if (match && parseInt(match[0], 10) > 10) {
              openPaywall('level_lock');
              return;
            }
          }
          const levelId =
            params.conjugationLevelId || params.verbFormsLevelId || params.prepositionLevelId;
          if (levelId) {
            if (levelId.includes('_checkpoint_') || levelId.includes('_final')) {
              openPaywall('level_lock');
              return;
            }
            const match = levelId.match(/_level_(\d+)$/);
            if (match && parseInt(match[1], 10) > 10) {
              openPaywall('level_lock');
              return;
            }
          }
        }
      }

      // 3. Free users require an active internet connection
      const online = await isNetworkConnected();
      if (!online) {
        setPendingParams({ params, mode });
        setShowOfflineModal(true);
        return;
      }

      // 4. Check daily quiz quota
      if (canStartQuiz()) {
        startActualQuiz(params, mode);
      } else {
        setPendingParams({ params, mode });
        trackEvent('daily_limit_shown', {
          completed_today: getDailyCompletedQuizzesCount(),
          free_limit: getFreeDailyQuizzes(),
        });
        setShowLimitModal(true);
      }
    },
    [openPaywall, startActualQuiz],
  );

  const handleDismiss = useCallback(() => {
    setShowLimitModal(false);
    setPendingParams(null);
  }, []);

  const handleOfflineDismiss = useCallback(() => {
    setShowOfflineModal(false);
    setPendingParams(null);
  }, []);

  const handleOfflineRetry = useCallback(async () => {
    const online = await isNetworkConnected();
    if (online) {
      setShowOfflineModal(false);
      if (pendingParams) {
        const { params, mode } = pendingParams;
        setPendingParams(null);
        startActualQuiz(params, mode);
      }
    }
  }, [pendingParams, startActualQuiz]);

  const handlePremiumCTA = useCallback(() => {
    setShowLimitModal(false);
    setPaywallSource('daily_quiz_limit');
    if (openPaywallTimerRef.current) {
      clearTimeout(openPaywallTimerRef.current);
    }
    // Delay to let the daily limit modal close animation finish first
    openPaywallTimerRef.current = setTimeout(() => {
      setShowPaywall(true);
    }, 280);
  }, []);

  const handleOfflinePremiumCTA = useCallback(() => {
    setShowOfflineModal(false);
    setPaywallSource('offline_limit');
    if (openPaywallTimerRef.current) {
      clearTimeout(openPaywallTimerRef.current);
    }
    // Delay to let the offline limit modal close animation finish first
    openPaywallTimerRef.current = setTimeout(() => {
      setShowPaywall(true);
    }, 280);
  }, []);

  const handlePaywallClose = useCallback(() => {
    if (openPaywallTimerRef.current) {
      clearTimeout(openPaywallTimerRef.current);
    }
    setShowPaywall(false);
    setPendingParams(null);
  }, []);

  const handlePurchaseSuccess = useCallback(() => {
    setShowPaywall(false);
    if (pendingParams) {
      startActualQuiz(pendingParams.params, pendingParams.mode);
      setPendingParams(null);
    }
  }, [pendingParams, startActualQuiz]);

  const handleVideoSuccess = useCallback(() => {
    setShowLimitModal(false);
    if (pendingParams) {
      startActualQuiz(pendingParams.params, pendingParams.mode);
      setPendingParams(null);
    }
  }, [pendingParams, startActualQuiz]);

  const dailyQuizLimitModalUI = (
    <>
      <DailyQuizLimitModal
        visible={showLimitModal}
        onDismiss={handleDismiss}
        onPremiumCTA={isPremiumFeature ? handlePremiumCTA : undefined}
        onVideoSuccess={handleVideoSuccess}
        canWatchAd={canWatchAdToday()}
      />
      <OfflineLimitModal
        visible={showOfflineModal}
        onDismiss={handleOfflineDismiss}
        onPremiumCTA={isPremiumFeature ? handleOfflinePremiumCTA : undefined}
        onRetry={handleOfflineRetry}
        onPurchaseSuccess={() => {
          setShowOfflineModal(false);
          if (pendingParams) {
            startActualQuiz(pendingParams.params, pendingParams.mode);
            setPendingParams(null);
          }
        }}
      />
      {isPremiumFeature && (
        <PremiumSubscribeSheet
          visible={showPaywall}
          onClose={handlePaywallClose}
          onPurchaseSuccess={handlePurchaseSuccess}
          source={paywallSource}
        />
      )}
    </>
  );

  return { navigateToQuiz, dailyQuizLimitModalUI, openPaywall };
}
