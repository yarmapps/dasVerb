jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const MockIcon = (props) => React.createElement('Text', props, props.name);
  return {
    FontAwesome5: MockIcon,
    Ionicons: MockIcon,
    MaterialIcons: MockIcon,
    AntDesign: MockIcon,
    Feather: MockIcon,
  };
});

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const insets = { top: 0, left: 0, right: 0, bottom: 0 };
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaConsumer: ({ children }) => children(insets),
    SafeAreaView: ({ children, style }) => React.createElement('View', { style }, children),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
  };
});

jest.mock('react-native-mmkv', () => {
  const store = new Map();
  return {
    MMKV: jest.fn().mockImplementation(() => ({
      set: jest.fn((key, value) => {
        store.set(key, String(value));
      }),
      getString: jest.fn(key => store.get(key)),
      getNumber: jest.fn(key => Number(store.get(key))),
      getBoolean: jest.fn(key => store.get(key) === 'true'),
      delete: jest.fn(key => {
        store.delete(key);
      }),
      clearAll: jest.fn(() => {
        store.clear();
      }),
      getAllKeys: jest.fn(() => Array.from(store.keys())),
    })),
  };
});

jest.mock('expo-asset', () => ({
  Asset: {
    fromModule: jest.fn().mockReturnValue({
      downloadAsync: jest.fn().mockResolvedValue(undefined),
      localUri: 'file:///mock/asset/main.db',
    }),
  },
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock/documents/',
  getInfoAsync: jest.fn().mockResolvedValue({ exists: true }),
  makeDirectoryAsync: jest.fn().mockResolvedValue(undefined),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
  copyAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-file-system', () => {
  class MockFile {
    constructor(dir, name) {
      this.uri = `${dir?.uri || 'file:///mock/cache/audio/'}${name}`;
      this.exists = false;
      this.size = 15000;
    }
    static downloadFileAsync = jest.fn().mockImplementation((url, file) => {
      file.exists = true;
      return Promise.resolve(file);
    });
    delete = jest.fn();
  }

  class MockDirectory {
    constructor(parent, name) {
      this.uri = `file:///mock/cache/${name}/`;
      this.exists = true;
    }
    create = jest.fn();
    delete = jest.fn();
    list = jest.fn().mockReturnValue([]);
  }

  return {
    File: MockFile,
    Directory: MockDirectory,
    Paths: {
      cache: { uri: 'file:///mock/cache/' },
      document: { uri: 'file:///mock/documents/' },
    },
  };
});

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({
    getAllAsync: jest.fn().mockResolvedValue([]),
    getFirstAsync: jest.fn().mockResolvedValue(null),
    execAsync: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
    remove: jest.fn(),
    addListener: jest.fn(),
  })),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  setIsAudioActiveAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  isSpeakingAsync: jest.fn().mockResolvedValue(false),
  getAvailableVoicesAsync: jest.fn().mockResolvedValue([
    {
      identifier: 'com.apple.voice.compact.de-DE.Anna',
      name: 'Anna',
      language: 'de-DE',
      gender: 'female',
    },
    {
      identifier: 'com.apple.voice.compact.de-DE.Martin',
      name: 'Martin',
      language: 'de-DE',
      gender: 'male',
    },
  ]),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}));

jest.mock('react-intl', () => {
  const React = require('react');
  const { getMessages } = require('./src/services/intlService');
  return {
    IntlProvider: ({ children }) => children,
    useIntl: () => {
      const messages = getMessages('ru');
      return {
        formatMessage: ({ id }, values) => {
          const rawMessage = messages[id] || id;
          if (!values) {
            return rawMessage;
          }
          const hasReactNode = Object.values(values).some(
            val => React.isValidElement(val) || typeof val === 'function',
          );
          if (!hasReactNode) {
            let message = rawMessage;
            Object.keys(values).forEach(key => {
              message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), String(values[key]));
            });
            return message;
          }
          const regex = /\{(\w+)\}/g;
          const parts = [];
          let lastIndex = 0;
          let match;
          while ((match = regex.exec(rawMessage)) !== null) {
            if (match.index > lastIndex) {
              parts.push(rawMessage.substring(lastIndex, match.index));
            }
            const key = match[1];
            if (key in values) {
              const val = values[key];
              parts.push(typeof val === 'function' ? val() : val);
            }
            lastIndex = regex.lastIndex;
          }
          if (lastIndex < rawMessage.length) {
            parts.push(rawMessage.substring(lastIndex));
          }
          return parts;
        },
        locale: 'ru',
      };
    },
  };
});

jest.mock('react-native-google-mobile-ads', () => {
  const createMockAd = () => {
    const instanceListeners = new Map();
    let isLoaded = false;
    return {
      load: jest.fn(() => {
        isLoaded = true;
        const loadHandlers = instanceListeners.get('loaded') || [];
        loadHandlers.forEach(h => h());
      }),
      show: jest.fn(() => {
        const rewardHandlers = instanceListeners.get('rewarded_earned_reward') || [];
        rewardHandlers.forEach(h => h({ type: 'reward', amount: 1 }));
        const closeHandlers = instanceListeners.get('closed') || [];
        closeHandlers.forEach(h => h());
      }),
      addAdEventListener: jest.fn((event, handler) => {
        if (!instanceListeners.has(event)) {
          instanceListeners.set(event, []);
        }
        instanceListeners.get(event).push(handler);
        if (event === 'loaded' && isLoaded) {
          handler();
        }
        return jest.fn(() => {
          const handlers = instanceListeners.get(event) || [];
          instanceListeners.set(
            event,
            handlers.filter(h => h !== handler),
          );
        });
      }),
    };
  };

  return {
    TestIds: {
      INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
      REWARDED: 'ca-app-pub-3940256099942544/5224354917',
      BANNER: 'ca-app-pub-3940256099942544/6300978111',
      NATIVE: 'ca-app-pub-3940256099942544/2247696110',
    },
    AdEventType: {
      LOADED: 'loaded',
      CLOSED: 'closed',
      ERROR: 'error',
    },
    RewardedAdEventType: {
      LOADED: 'loaded',
      EARNED_REWARD: 'rewarded_earned_reward',
    },
    InterstitialAd: {
      createForAdRequest: jest.fn(() => createMockAd()),
    },
    RewardedAd: {
      createForAdRequest: jest.fn(() => createMockAd()),
    },
    NativeAd: {
      createForAdRequest: jest.fn(() =>
        Promise.resolve({
          destroy: jest.fn(),
          headline: 'Mock Headline',
          body: 'Mock Body',
          advertiser: 'Mock Advertiser',
          callToAction: 'Install',
          icon: { url: 'https://example.com/icon.png' },
        }),
      ),
    },
    NativeAdView: ({ children, style }: any) => {
      const { View } = require('react-native');
      return <View style={style}>{children}</View>;
    },
    NativeAsset: ({ children }: any) => <>{children}</>,
    NativeAssetType: {
      HEADLINE: 'headline',
      BODY: 'body',
      CALL_TO_ACTION: 'callToAction',
      ADVERTISER: 'advertiser',
      ICON: 'icon',
      IMAGE: 'image',
    },
    NativeAdChoicesPlacement: {
      TOP_RIGHT: 'topRight',
      TOP_LEFT: 'topLeft',
      BOTTOM_RIGHT: 'bottomRight',
      BOTTOM_LEFT: 'bottomLeft',
    },
    AdsConsentStatus: {
      UNKNOWN: 'UNKNOWN',
      REQUIRED: 'REQUIRED',
      NOT_REQUIRED: 'NOT_REQUIRED',
      OBTAINED: 'OBTAINED',
    },
    AdsConsentDebugGeography: {
      DISABLED: 0,
      EEA: 1,
      NOT_EEA: 2,
    },
    AdsConsent: {
      requestInfoUpdate: jest.fn().mockResolvedValue({
        status: 'NOT_REQUIRED',
        isConsentFormAvailable: true,
      }),
      loadAndShowConsentFormIfRequired: jest.fn().mockResolvedValue({
        status: 'OBTAINED',
      }),
      showPrivacyOptionsForm: jest.fn().mockResolvedValue({
        status: 'OBTAINED',
      }),
      reset: jest.fn().mockResolvedValue(undefined),
    },
    default: () => ({
      initialize: jest.fn().mockResolvedValue({}),
      setRequestConfiguration: jest.fn().mockResolvedValue(undefined),
    }),
  };
});

const mockFirebaseAnalyticsInstance = {
  app: { name: '[DEFAULT]' },
};

jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(() => mockFirebaseAnalyticsInstance),
  logEvent: jest.fn().mockResolvedValue(undefined),
  logScreenView: jest.fn().mockResolvedValue(undefined),
  setUserId: jest.fn().mockResolvedValue(undefined),
  setUserProperty: jest.fn().mockResolvedValue(undefined),
  setUserProperties: jest.fn().mockResolvedValue(undefined),
  setAnalyticsCollectionEnabled: jest.fn().mockResolvedValue(undefined),
  resetAnalyticsData: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
  initializeApp: jest.fn(() => ({ name: '[DEFAULT]' })),
}));

const mockAuthInstance = {
  currentUser: { uid: 'mock-user-123' },
};

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => mockAuthInstance),
  signInAnonymously: jest.fn().mockResolvedValue({ user: { uid: 'mock-user-123' } }),
}));

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({})),
  doc: jest.fn((...args) => ({ path: args.join('/') })),
  getDoc: jest.fn().mockResolvedValue({
    exists: () => false,
    data: () => ({}),
  }),
  getDocs: jest.fn().mockResolvedValue({
    size: 0,
    docs: [],
  }),
  collection: jest.fn((...args) => ({ path: args.join('/') })),
  query: jest.fn((...args) => args[0]),
  orderBy: jest.fn(),
  limit: jest.fn(),
  writeBatch: jest.fn(() => ({
    set: jest.fn(),
    commit: jest.fn().mockResolvedValue(undefined),
  })),
  increment: jest.fn(val => val),
  arrayUnion: jest.fn((...args) => args),
  serverTimestamp: jest.fn(() => new Date()),
  where: jest.fn(),
  getCountFromServer: jest.fn().mockResolvedValue({
    data: () => ({ count: 0 }),
  }),
  setDoc: jest.fn().mockResolvedValue(undefined),
  runTransaction: jest.fn(async (_db, updateFunction) =>
    updateFunction({
      get: jest.fn().mockResolvedValue({
        exists: () => false,
        data: () => ({}),
      }),
      set: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    }),
  ),
}));

jest.mock('react-native-purchases', () => {
  const mockPurchases = {
    configure: jest.fn(),
    setLogLevel: jest.fn(),
    getOfferings: jest.fn().mockResolvedValue({ current: null, all: {} }),
    getCustomerInfo: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    getAppUserID: jest.fn().mockResolvedValue('mock-rc-app-user-id'),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn().mockResolvedValue({ entitlements: { active: {} } }),
    addCustomerInfoUpdateListener: jest.fn(() => jest.fn()),
  };
  return {
    __esModule: true,
    default: mockPurchases,
    LOG_LEVEL: {
      VERBOSE: 'VERBOSE',
      DEBUG: 'DEBUG',
      INFO: 'INFO',
      WARN: 'WARN',
      ERROR: 'ERROR',
    },
    PACKAGE_TYPE: {
      UNKNOWN: 'UNKNOWN',
      CUSTOM: 'CUSTOM',
      LIFETIME: 'LIFETIME',
      ANNUAL: 'ANNUAL',
      SIX_MONTH: 'SIX_MONTH',
      THREE_MONTH: 'THREE_MONTH',
      TWO_MONTH: 'TWO_MONTH',
      MONTHLY: 'MONTHLY',
      WEEKLY: 'WEEKLY',
    },
  };
});

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('mock-notification-id'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    DATE: 'date',
  },
}));

jest.mock('expo-tracking-transparency', () => ({
  getTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
}));

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

jest.mock('posthog-react-native', () => {
  const React = require('react');
  const mockPostHog = {
    identify: jest.fn(),
    capture: jest.fn(),
    screen: jest.fn(),
    reset: jest.fn(),
    optIn: jest.fn(),
    optOut: jest.fn(),
  };
  return {
    PostHogProvider: ({ children }) => React.createElement(React.Fragment, null, children),
    usePostHog: () => mockPostHog,
    PostHog: jest.fn(() => mockPostHog),
    default: mockPostHog,
  };
});

jest.mock('react-native-appsflyer', () => ({
  init: jest.fn().mockResolvedValue(undefined),
  start: jest.fn().mockResolvedValue(undefined),
  enableDebug: jest.fn().mockResolvedValue(undefined),
  registerSessionReadyListener: jest.fn().mockResolvedValue(undefined),
  getAppsFlyerUID: jest.fn().mockResolvedValue('mock_appsflyer_uid'),
  logEvent: jest.fn().mockResolvedValue(undefined),
  default: {
    init: jest.fn().mockResolvedValue(undefined),
    start: jest.fn().mockResolvedValue(undefined),
    enableDebug: jest.fn().mockResolvedValue(undefined),
    registerSessionReadyListener: jest.fn().mockResolvedValue(undefined),
    getAppsFlyerUID: jest.fn().mockResolvedValue('mock_appsflyer_uid'),
    logEvent: jest.fn().mockResolvedValue(undefined),
  },
}));

