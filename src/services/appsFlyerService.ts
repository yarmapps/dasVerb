import { Platform } from 'react-native';
import appsFlyer from 'react-native-appsflyer';
import Purchases from 'react-native-purchases';

const APPLE_APP_ID = '6807915857';
const IS_APPSFLYER_ENABLED = !__DEV__ || process.env.EXPO_PUBLIC_ENABLE_DEV_ANALYTICS === 'true';

let isAppsFlyerInitialized = false;

/**
 * Initializes the AppsFlyer SDK and passes the AppsFlyer UID to RevenueCat
 * so that Google Ads (and other external campaign) attributions flow into RevenueCat.
 */
export async function initAppsFlyer(): Promise<void> {
  if (isAppsFlyerInitialized || !IS_APPSFLYER_ENABLED) {
    return;
  }

  const devKey = process.env.EXPO_PUBLIC_APPSFLYER_DEV_KEY;

  if (!devKey) {
    if (__DEV__) {
      console.log('[AppsFlyer] EXPO_PUBLIC_APPSFLYER_DEV_KEY is not defined, skipping init');
    }
    return;
  }

  try {
    if (__DEV__) {
      await appsFlyer.enableDebug({ enabled: true }).catch(() => {});
    }

    await appsFlyer.init({
      devKey,
      appId: Platform.OS === 'ios' ? APPLE_APP_ID : undefined,
    });

    await appsFlyer.registerSessionReadyListener(async () => {
      await appsFlyer.start().catch(error => {
        if (__DEV__) {
          console.warn('[AppsFlyer] Session ready start error:', error);
        }
      });
    });

    await appsFlyer.start().catch(() => {});

    isAppsFlyerInitialized = true;

    const appsFlyerUID = await appsFlyer.getAppsFlyerUID().catch(() => null);

    if (appsFlyerUID) {
      if (__DEV__) {
        console.log('[AppsFlyer] Retrieved AppsFlyerUID, linking with RevenueCat:', appsFlyerUID);
      }
      await Purchases.setAppsflyerID(appsFlyerUID);
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('[AppsFlyer] Initialization error:', error);
    }
  }
}
