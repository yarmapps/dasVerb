export type SupportedLocales =
  | 'en'
  | 'de'
  | 'es'
  | 'fr'
  | 'it'
  | 'pt'
  | 'nl'
  | 'pl'
  | 'cs'
  | 'sk'
  | 'sl'
  | 'hr'
  | 'hu'
  | 'ro'
  | 'el'
  | 'ru'
  | 'uk'
  | 'tr'
  | 'vi'
  | 'id'
  | 'ar'
  | 'fa';

export interface Translation {
  navigation: {
    practice: string;
    dictionary: string;
  };
  languageSelectorScreen: {
    title: string;
    continue: string;
  };
  practiceScreen: {
    title?: string;
    subtitle: string;
    featuredBadge: string;
    levelsButtonTitle: string;
    levelsButtonSubtitle: string;
    startNow: string;
    smartQuizBadge?: string;
    smartQuizTitle?: string;
    smartQuizSubtitle?: string;
    prefixBannerBadge?: string;
    prefixBannerTitle?: string;
    prefixBannerSubtitle?: string;
    conjugationBannerTitle?: string;
    conjugationBannerSubtitle?: string;
    verbFormsBannerTitle?: string;
    verbFormsBannerSubtitle?: string;
    prepositionsBannerTitle?: string;
    prepositionsBannerSubtitle?: string;
    adBadge?: string;
    sectionModes?: string;
    sectionTopics?: string;
  };
  categories?: {
    sectionTitle: string;
    sectionSubtitle: string;
    verbsCount: string;
    movement: {
      title: string;
      subtitle: string;
    };
    communication: {
      title: string;
      subtitle: string;
    };
    homeDaily: {
      title: string;
      subtitle: string;
    };
    foodDrink: {
      title: string;
      subtitle: string;
    };
    workStudy: {
      title: string;
      subtitle: string;
    };
    shoppingMoney: {
      title: string;
      subtitle: string;
    };
    thoughtsFeelings: {
      title: string;
      subtitle: string;
    };
    leisureHobbies: {
      title: string;
      subtitle: string;
    };
    health: {
      title: string;
      subtitle: string;
    };
    natureEnvironment?: {
      title: string;
      subtitle: string;
    };
    lawSociety?: {
      title: string;
      subtitle: string;
    };
    relationsSocial?: {
      title: string;
      subtitle: string;
    };
    creationChange?: {
      title: string;
      subtitle: string;
    };
    travelTransport?: {
      title: string;
      subtitle: string;
    };
    perceptionSenses?: {
      title: string;
      subtitle: string;
    };
    digitalMedia?: {
      title: string;
      subtitle: string;
    };
  };
  verbsPracticeListScreen: {
    title: string;
    levelHeader: string;
    verbCount: string;
    uncompleted: string;
    bronze: string;
    silver: string;
    trophy: string;
    empty: string;
    checkpointTitle?: string;
    finalTestTitle?: string;
    finalTestTitleWithLevel?: string;
    finalTestSubtitle?: string;
    categoryFinalTestSubtitle?: string;
    checkpointSubtitle?: string;
  };
  prefixPracticeListScreen?: {
    title: string;
    levelNumber: string;
    checkpointTitle: string;
    checkpointSubtitle: string;
    subgroupSeparable: string;
    subgroupInseparable: string;
    subgroupOpposites: string;
    subgroupDual: string;
  };
  prefixPractice?: {
    title: string;
    levelTitle: string;
    checkpointTitle: string;
  };
  prefixGrammarHint?: {
    separableTitle: string;
    inseparableTitle: string;
    dualTitle: string;
    separableRule: string;
    inseparableRule: string;
    dualRule: string;
  };
  conjugationPracticeListScreen?: {
    title: string;
    levelNumber: string;
    checkpointTitle: string;
    checkpointSubtitle: string;
    finalTestTitle: string;
    finalTestSubtitle: string;
  };
  conjugationPractice?: {
    title: string;
    levelTitle: string;
    checkpointNumberTitle: string;
    finalTestTitle: string;
  };
  conjugationGrammarHint?: {
    ruleTag: string;
    eToIRule: string;
    eToIeRule: string;
    aToAeRule: string;
    auToAeuRule: string;
  };
  verbFormsPracticeListScreen?: {
    title: string;
    levelNumber: string;
    checkpointTitle: string;
    checkpointSubtitle: string;
    finalTestTitle: string;
    finalTestSubtitle: string;
  };
  verbFormsPractice?: {
    title: string;
    levelTitle: string;
    checkpointNumberTitle: string;
    finalTestTitle: string;
  };
  verbFormsGrammarHint?: {
    ruleTag: string;
    strongVerbTag: string;
    weakVerbTag: string;
    mixedVerbTag: string;
    irregularVerbTag: string;
    modalVerbTag: string;
    seinRule: string;
    habenRule: string;
    strongVerbRule: string;
    weakVerbRule: string;
    mixedVerbRule: string;
  };
  verbFormsExercise?: {
    infinitive: string;
    praeteritum: string;
    perfekt: string;
  };
  prepositionsPracticeListScreen?: {
    title: string;
    levelNumber: string;
    checkpointTitle: string;
    checkpointSubtitle: string;
    finalTestTitle: string;
    finalTestSubtitle: string;
  };
  prepositionsPractice?: {
    title: string;
    levelTitle: string;
    checkpointNumberTitle: string;
    finalTestTitle: string;
  };
  prepositionGrammarHint?: {
    ruleTag: string;
    questionLabel: string;
  };
  verbQuizScreen: {
    title: string;
    checkpointQuizTitle?: string;
    smartQuizTitle?: string;
    conjugateVerbTitle?: string;
    prepositionTaskTitle?: string;
    level: string;
    fillCard: string;
    check: string;
    continue: string;
    exercise: string;
    correct: string;
    tryAgain: string;
    tapToContinue: string;
  };
  quizSettingsOnboarding?: {
    description: string;
    gotIt: string;
  };
  quizResultsScreen?: {
    checkpointResultsTitle?: string;
    smartQuizResultsTitle?: string;
    canDoBetter?: string;
    almostThere?: string;
    closeToPerfection?: string;
    youDidIt?: string;
    nextLevel?: string;
    tryAgain?: string;
    verbsList?: string;
    backToPractice?: string;
    scoreSummary?: string;
    showCorrectAnswers?: string;
    showAllAnswers?: string;
    showErrorsOnly?: string;
  };
  dailyQuizLimitModal?: {
    title: string;
    message: string;
    instructions: string;
    videoButton: string;
    or: string;
    premiumButtonWithTrial: string;
    premiumButtonNoTrial: string;
    premiumButtonSubtitleWithTrial: string;
    premiumButtonSubtitleNoTrial: string;
    waitUntilTomorrow: string;
    cancelAnytime: string;
  };
  offlineModal?: {
    title: string;
    message: string;
    getPremium: string;
    retry: string;
    enableOffline: string;
    premiumButtonWithTrial: string;
    premiumButtonNoTrial: string;
  };
  dictionaryScreen: {
    title: string;
    searchPlaceholder: string;
    emptySearch: string;
    stammformen: string;
    infinitive: string;
    present3sg: string;
    praeteritum3sg: string;
    perfekt: string;
    conjugation: string;
    person: string;
    present: string;
    praeteritum: string;
    rektion: string;
    imperative: string;
    examples: string;
  };
  settingsScreen: {
    title: string;
    generalSection: string;
    audioSection: string;
    supportSection: string;
    appLanguage: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    themeSystem: string;
    notifications: string;
    soundEffects: string;
    haptics?: string;
    speakOnCorrectAnswer: string;
    speakTranslationOnQuestion?: string;
    voiceGender: string;
    voiceFemale: string;
    voiceMale: string;
    maleVoiceHint: string;
    contactUs: string;
    version: string;
    subscriptionSection?: string;
    manageSubscription?: string;
    rateApp?: string;
    privacyPolicy?: string;
    privacySettings?: string;
    privacyOptionsError?: string;
    error?: string;
    termsOfService?: string;
    notificationsPermissionRequiredTitle?: string;
    notificationsPermissionRequiredMessage?: string;
    openSettings?: string;
    cancel?: string;
    dataSection?: string;
    resetProgress?: string;
    resetProgressTitle?: string;
    resetProgressMessage?: string;
    resetProgressConfirm?: string;
    resetProgressSuccess?: string;
    resetSettings?: string;
    resetSettingsTitle?: string;
    resetSettingsMessage?: string;
    resetSettingsConfirm?: string;
    resetSettingsSuccess?: string;
    resetSuccessTitle?: string;
    practiceSection?: string;
    quizInputMode?: string;
    quizInputModeChoice?: string;
    quizInputModeChoiceDesc?: string;
    quizInputModeTypeIn?: string;
    quizInputModeTypeInDesc?: string;
    quizInputModeDesc?: string;
  };
  notifications?: {
    reminderTitle: string;
    reminderBody: string;
    trialReminderTitle: string;
    trialReminderBody: string;
    streakReminderTitle: string;
    streakReminderBody: string;
  };
  firstOpenPaywall?: {
    trialBadge: string;
    title: string;
    subtitle: string;
    cta: string;
    ctaSubline?: string;
    restore: string;
    proceedLimited: string;
    priceYearlyWithCoffee?: string;
    price3MonthsWithCoffee?: string;
    disclaimer?: string;
    disclaimerFallback?: string;
    priceWithTrial?: string;
    priceYearly?: string;
    timeline: {
      today: {
        day: string;
        headline: string;
        benefits: {
          noAds: {
            title: string;
            text: string;
          };
          unlimitedQuizzes: {
            title: string;
            text: string;
          };
          allLevels: {
            title: string;
            text: string;
          };
          smartQuizMode: {
            title: string;
            text: string;
          };
          offlineMode?: {
            title: string;
            text: string;
          };
        };
      };
      day2: {
        day: string;
        headline: string;
        description: string;
      };
      day3: {
        day: string;
        headline: string;
        description: string;
      };
    };
  };
  promoBanner?: {
    welcomeTag: string;
    blackFridayTag: string;
    saleBadge: string;
    daysShort: string;
  };
  quizSettingsModal: {
    title: string;
    quizInputMode?: string;
  };
  premiumSheets?: {
    subscribeTitle: string;
    subscribeSubtitle: string;
    subscribeNow: string;
    buyNow: string;
    viewPlans: string;
    premiumFeaturesLabel: string;
    disclaimerAutoRenew: string;
    disclaimerAutoRenewTrial: string;
    disclaimerOneTime: string;
    freeTrialDays: string;
    freeTrialWeeks: string;
    freeTrialMonths: string;
    freeTrialYears: string;
    trialUnit: {
      day: string;
      week: string;
      month: string;
      year: string;
    };
    periodMonth: string;
    periodYear: string;
    period3Months?: string;
    period6Months?: string;
    getFullAccess?: string;
    restorePurchases: string;
    errorTitle: string;
    errorUnavailable: string;
    errorPurchase: string;
    errorRestore: string;
    restoreSuccessTitle: string;
    restoreSuccessMessage: string;
    restoreNothingTitle: string;
    restoreNothingMessage: string;
    termsOfService: string;
    privacyPolicy: string;
    plans: {
      monthlyLabel: string;
      monthlyPer: string;
      yearlyLabel: string;
      yearlyBadge: string;
      perMonth: string;
      lifetimeLabel: string;
      lifetimePer: string;
      lifetimeBadge: string;
      threeMonthLabel?: string;
      sixMonthLabel?: string;
      popularBadge?: string;
      bestValueBadge?: string;
      oneYearLabel?: string;
      usersChoiceBadge?: string;
      yearlySubtitle?: string;
      threeMonthSubtitle?: string;
      monthlySubtitle?: string;
      discountBadge?: string;
    };
    features: {
      noAdsTitle: string;
      noAdsShort: string;
      noAdsDescription: string;
      unlimitedQuizzesTitle: string;
      unlimitedQuizzesShort: string;
      unlimitedQuizzesDescription: string;
      allLevelsTitle: string;
      allLevelsShort: string;
      allLevelsDescription: string;
      smartQuizModeTitle: string;
      smartQuizModeShort: string;
      smartQuizModeDescription: string;
      offlineModeTitle?: string;
      offlineModeShort?: string;
      offlineModeDescription?: string;
      naturalVoiceTitle: string;
      naturalVoiceShort: string;
      naturalVoiceDescription: string;
    };
  };
  appUpdate?: {
    title: string;
    softMessage: string;
    forceMessage: string;
    button: string;
    close: string;
  };
  debugScreen?: {
    title: string;
    sectionState: string;
    sectionDailyLimit: string;
    sectionStreak: string;
    sectionSettings: string;
    sectionAppUpdate: string;
    sectionReview: string;
    dailyQuizzes: string;
    totalQuizzes: string;
    extraQuizzes: string;
    adGrants: string;
    streakSummary: string;
    resetDailyLimit: string;
    grantExtraQuiz: string;
    consumeQuiz: string;
    resetStreak: string;
    incrementStreak: string;
    resetAllSettings: string;
    triggerSoftUpdate: string;
    triggerForceUpdate: string;
    resetUpdateState: string;
    triggerReview: string;
    resetReviewCooldown: string;
    addCompletedQuizzes: string;
    alertSuccess: string;
    dailyLimitResetSuccess: string;
    streakResetSuccess: string;
    settingsResetSuccess: string;
    reviewTriggerSuccess: string;
    reviewCooldownResetSuccess: string;
  };
  crossPromo?: {
    derArtikel: {
      title: string;
      subtitle: string;
    };
  };
  dailyStreak?: {
    title: string;
    currentStreak: string;
    bestStreak: string;
    totalActiveDays: string;
    daysSuffix: string;
    daySuffix: string;
    freezeCardTitle: string;
    freezeCardDesc: string;
    freezeButtonFree: string;
    freezeButtonPremium: string;
    adBadge: string;
    premiumBadge: string;
    frozenActive: string;
    practicedToday: string;
    buttonAlreadySafe: string;
    buttonAlreadyFrozen: string;
    buttonNoStreak: string;
    notPracticedWarning: string;
    milestonesTitle: string;
    milestonesSubtitle: string;
    milestoneSpark: string;
    milestoneSparkDesc: string;
    milestoneFlame: string;
    milestoneFlameDesc: string;
    milestoneTorch: string;
    milestoneTorchDesc: string;
    milestoneInferno: string;
    milestoneInfernoDesc: string;
    milestoneBlaze: string;
    milestoneBlazeDesc: string;
    milestoneLegend: string;
    milestoneLegendDesc: string;
    milestoneMaster: string;
    milestoneMasterDesc: string;
    daysRemaining: string;
    dayRemaining: string;
    unlocked: string;
  };
  debugAccessModal?: {
    title: string;
    message: string;
    placeholder: string;
    confirm: string;
    cancel: string;
    invalidCode: string;
  };
}

export interface LanguageOption {
  code: SupportedLocales;
  name: string;
  flag: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'pt', name: 'Português', flag: '🇧🇷' },
  { code: 'nl', name: 'Nederlands', flag: '🇳🇱' },
  { code: 'pl', name: 'Polski', flag: '🇵🇱' },
  { code: 'cs', name: 'Čeština', flag: '🇨🇿' },
  { code: 'sk', name: 'Slovenčina', flag: '🇸🇰' },
  { code: 'sl', name: 'Slovenščina', flag: '🇸🇮' },
  { code: 'hr', name: 'Hrvatski', flag: '🇭🇷' },
  { code: 'hu', name: 'Magyar', flag: '🇭🇺' },
  { code: 'ro', name: 'Română', flag: '🇷🇴' },
  { code: 'el', name: 'Ελληνικά', flag: '🇬🇷' },
  { code: 'ru', name: 'Русский', flag: '🇷🇺' },
  { code: 'uk', name: 'Українська', flag: '🇺🇦' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷' },
  { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'id', name: 'Bahasa Indonesia', flag: '🇮🇩' },
  { code: 'ar', name: 'العربية', flag: '🇸🇦' },
  { code: 'fa', name: 'فارسی', flag: '🇮🇷' },
];
