# Specification: Promotional Offerings, Live Countdown & Starburst Badges (`welcome` & `black_friday`)

## 1. Feature Overview & Value Proposition

### 1.1 Purpose & Conversion Psychology

Standard subscription paywalls with a 3-day free trial (`FirstOpenPaywallScreen`) convert high-intent users on first launch, but a large segment of users dismiss the initial paywall due to trial-cancellation anxiety or price sensitivity (`€24.99/year`). Furthermore, seasonal events (**Black Friday & Cyber Monday**) require remote activation, custom pricing, and higher priority over standard/welcome offers without submitting a new app binary to App Store Connect or Google Play Console.

The **Promotional Offerings System** solves both challenges through a two-tier promotional engine combined with high-visibility, non-intrusive native UI touchpoints:

1. **Welcome Promo ("Day 1" / 24-Hour Offer, Priority `2`)**:
   - Triggered automatically the moment a non-premium user dismisses `FirstOpenPaywallScreen` (`handleClose` or `handleProceedLimited`).
   - Replaces the standard trial offer with a **direct, deeply discounted annual subscription** (`€16.99/year` vs `€59.88/year` monthly equivalent = **-72%**) valid for exactly **24 hours**.
2. **Black Friday Promo (Seasonal Remote Offer, Priority `3`)**:
   - Controlled 100% remotely via **RevenueCat Offering Metadata** (hybrid manual `enabled` boolean + scheduled `startDate`/`endDate` ISO-8601 window).
   - Overrides both the default offering and the Welcome Promo (`€12.99/year` vs `€59.88/year` monthly equivalent = **-78%**).
3. **Multi-Touchpoint Visual Conversion System**:
   - **Practice Screen Countdown Strip (`PromoCountdownCard`)**: A sleek, single-line live countdown banner at the top of the main practice screen with a post-onboarding spring entrance animation and a per-second `1.40x` pulsing seconds indicator.
   - **Limitation Dialog Starburst Badges (`PromoStarburstBadge`)**: A 16-point vector retail starburst sticker (`SALE -72%` / `АКЦИЯ -72%`) anchored to the top-right corner of the primary CTA button across all 4 free-tier limitation modals.
   - **Promo-Adapted Paywall Sheet (`PremiumSubscribeSheet`)**: Dynamically swaps the yearly plan card's top badge to show the promo name + live ticking timer, updates the monthly equivalent price and discount badge (`-72%` / `-78%`), and switches the main CTA from a 2-line trial button to a 1-line direct purchase button while preserving clean card typography.

---

## 2. Architecture, RevenueCat Setup & Data Contract

### 2.1 Local Storage Layer (`MMKV`)

Fast, synchronous key-value storage (`id: 'app-promo-storage'` in `src/services/promoService.ts`) ensures zero-latency reads on mount and offline resilience.

| Key                             | Type      | Description                                                                                                |
| :------------------------------ | :-------- | :--------------------------------------------------------------------------------------------------------- |
| `welcome_promo_expires_at`      | `number`  | Unix epoch timestamp in milliseconds (`Date.now() + 24 * 3600 * 1000`) when the 24h Welcome Promo expires. |
| `debug_simulate_black_friday`   | `boolean` | Local QA override to force-enable Black Friday simulation regardless of RevenueCat metadata.               |
| `debug_black_friday_expires_at` | `number`  | Unix epoch timestamp in ms for the simulated Black Friday countdown timer.                                 |

> **Why MMKV instead of iOS Keychain ("Marketing Persistence" Decision):**
> Storing `welcome_promo_expires_at` in standard MMKV means the timer persists across app restarts, but resets if the user deletes and reinstalls the app. From a monetization standpoint, a user who reinstalls the app without an active subscription gets a fresh 24-hour Welcome Promo window—providing a second chance to convert rather than permanently locking them out of the introductory discount.

### 2.2 RevenueCat Offerings & Metadata Schema

In the RevenueCat Dashboard (**Product Catalog $\rightarrow$ Offerings**), three offerings are configured. The client supports both `premium_`-prefixed identifiers and short identifiers:

| Offering Role     | Supported Identifiers                          | Default Priority | Package Attached                      | Product Type                                     |
| :---------------- | :--------------------------------------------- | :--------------- | :------------------------------------ | :----------------------------------------------- |
| **Default**       | `premium_v1` / `default` (`offerings.current`) | `1`              | `$monthly`, `$three_month`, `$annual` | Standard (`€24.99/yr` with 3-day trial)          |
| **Welcome Promo** | `premium_welcome` / `welcome`                  | `2`              | `$annual`                             | Discounted Annual (`€16.99/yr`, **no trial**)    |
| **Black Friday**  | `premium_black_friday` / `black_friday`        | `3`              | `$annual`                             | Deep Discount Annual (`€12.99/yr`, **no trial**) |

#### RevenueCat Metadata JSON Contract (`premium_black_friday`)

Attached directly to the `premium_black_friday` offering in RevenueCat Dashboard:

**Mode A — Scheduled Campaign with Live Countdown Timer (Recommended):**

```json
{
  "enabled": true,
  "startDate": "2026-11-25T00:00:00Z",
  "endDate": "2026-12-01T23:59:59Z",
  "priority": 3
}
```

- Before `startDate`: Promo is inactive.
- Between `startDate` and `endDate`: Promo is active; `PromoCountdownCard` and `PremiumSubscribeSheet` count down live to `endDate`.
- After `endDate`: Promo automatically deactivates without manual intervention.

**Mode B — Instant Manual Toggle (No Countdown Timer):**

```json
{
  "enabled": true,
  "priority": 3
}
```

- When `enabled: false`, the promo is immediately deactivated even if `startDate`/`endDate` would otherwise be valid.

### 2.3 TypeScript Data Contracts (`src/services/revenueCatService.ts`)

```typescript
export type PromoType = 'welcome' | 'black_friday';

export interface ActivePromoInfo {
  type: PromoType;
  priority: number;
  pkg?: PurchasesPackage;
  priceString: string; // e.g. "€16.99"
  monthlyPriceString: string; // e.g. "€1.42"
  originalPriceString: string; // e.g. "€24.99"
  discountPercent: number; // e.g. 72 (Welcome) or 78 (Black Friday)
  expiresAt: number | null; // Epoch ms, or null if manual toggle without endDate
}

export type MappedPackages = {
  monthly: MappedPackage | null;
  threeMonth: MappedPackage | null;
  sixMonth: MappedPackage | null;
  yearly: MappedPackage | null;
  activePromo?: ActivePromoInfo | null;
};
```

### 2.4 Reactive Pub-Sub Observer (`src/services/promoService.ts`)

```typescript
type PromoListener = () => void;
export function subscribeToPromoChanges(listener: PromoListener): () => void;
```

Whenever `activateWelcomePromo`, `setDebugBlackFriday`, or `resetPromoState` is invoked, all mounted listeners (`PromoCountdownCard`, `PromoStarburstBadge`) are notified immediately to re-evaluate state and trigger layout/entrance animations.

---

## 3. Comprehensive Business Logic & Mathematical Rules

### 3.1 Uniform Discount Percentage Model (Why 72% & 78% Instead of 32% & 48%)

A critical UX/conversion trap occurs when mixing discount baselines:

- On the standard paywall (no promo), the annual plan (`€24.99/year`, or `€2.08/month`) is compared against 12 months of the monthly plan (`€4.99 × 12 = €59.88/year`), displaying a **`-58%`** discount badge.
- If the Welcome Promo (`€16.99/year`) were compared against the regular annual plan (`€24.99`), the badge would show **`-32%`**. Users would perceive `-32%` during a special promotion as _worse_ than the regular `-58%` badge.

**Solution — Uniform Monthly Baseline Formula:**
All annual plans (regular and promotional) calculate their discount percentage against the annualized monthly cost (`monthlyPrice × 12`):
$$\text{discountPercent} = \text{round}\left(\left(1 - \frac{\text{annualPlanPrice}}{\text{monthlyPlanPrice} \times 12}\right) \times 100\right)$$

| Plan Tier                   | Annual Price (Tier 1 EUR) | Monthly Equivalent | Baseline (`12 × €4.99`) | Displayed Badge             |
| :-------------------------- | :------------------------ | :----------------- | :---------------------- | :-------------------------- |
| **Regular Annual**          | `€24.99`                  | `€2.08 / mo`       | `€59.88`                | **`-58%`** (fallback `50%`) |
| **Welcome Promo ("Day 1")** | `€16.99`                  | `€1.42 / mo`       | `€59.88`                | **`-72%`**                  |
| **Black Friday Promo**      | `€12.99`                  | `€1.08 / mo`       | `€59.88`                | **`-78%`**                  |

### 3.2 Candidate Evaluation & Priority Sorting

Inside `getMappedPackages()`:

1. Fetch `offerings` from RevenueCat (`Purchases.getOfferings()`).
2. If `isWelcomePromoActive()` is `true`:
   - Lookup `offerings.all['premium_welcome'] ?? offerings.all['welcome']`.
   - Extract `priority = Number(welcomeOffering?.metadata?.priority) || 2`.
   - Push Welcome candidate (`expiresAt = getWelcomePromoExpiresAt()`).
3. Lookup `offerings.all['premium_black_friday'] ?? offerings.all['black_friday']`:
   - Run `evaluateBlackFridayOffering(bfOffering)`.
   - If active, extract `priority = Number(bfOffering?.metadata?.priority) || 3` and push Black Friday candidate.
4. Sort candidates descending by `priority`: `candidates.sort((a, b) => b.priority - a.priority)`.
5. Select `activePromo = candidates[0] ?? null`.

### 3.3 Offline & Pre-Load Fallback (`getActivePromoFallback()`)

Before RevenueCat finishes network initialization (or when the user is offline / in Simulator without StoreKit products):

- `getActivePromoFallback()` synchronously checks `isDebugBlackFridayEnabled()` and `isWelcomePromoActive()` from MMKV.
- Returns deterministic fallback metrics (`€16.99`, `€1.42`, `72%` for Welcome; `€12.99`, `€1.08`, `78%` for Black Friday) so UI components render instantaneously without waiting for network round-trips.

### 3.4 Timer Formatting (`formatCountdownHHMMSS`)

Converts remaining milliseconds into zero-padded `HH:MM:SS`:

```typescript
export function formatCountdownHHMMSS(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}
```

Supports durations $>24$ hours (e.g. `47:59:59` for multi-day Black Friday campaigns).

---

## 4. UI/UX Decisions & Design Token Matrix

### 4.1 Practice Screen Live Countdown Strip (`PromoCountdownCard`)

Located in `src/components/PromoCountdownCard.tsx` and `src/components/PromoCountdownCard.styles.ts`.

#### Layout & Placement

- Placed at the top of `ListHeader` in `PracticeModeSelectionScreen.tsx`, immediately below `ScreenHeader` and above `1. SETTINGS`.
- **Single-Line Compact Strip (`minHeight: 52`, `borderRadius: 12`, `borderWidth: 1`)**:
  - **Left Side (`leftContent`)**:
    - Promo Title Tag (`promoTagText`): `fontSize: 11`, `fontWeight: '800'`, `letterSpacing: 0.5`, `textTransform: 'uppercase'`. Promo name is enclosed in quotation marks (`АКЦИЯ "1-Й ДЕНЬ"` / `PROMO "DAY 1"`).
    - Discount Pill Badge (`discountBadge`): `backgroundColor: colors.ctaMain`, `borderRadius: Layout.borderRadius.sm`, `paddingHorizontal: 8`, `paddingVertical: 3`. Text (`discountBadgeText`): `color: colors.ctaText`, `fontSize: 10`, `fontWeight: '900'`.
  - **Right Side (`rightContent`)**:
    - Live Timer (`timerRow`): No clock icon (kept clean to reduce visual noise). Displays static `HH:MM:` (`prefix`) + pulsing `SS` (`secondsBox`). Uses `fontVariant: ['tabular-nums']`, `color: colors.ctaMain`, `fontSize: 14`, `fontWeight: '800'`.
    - Chevron Bracket (`chevron`): `FontAwesome5` `chevron-right` (`size: 13`, `color: colors.ctaMain`).

#### Theme-Adaptive Color Tokens

| Token / Element               | Dark Theme (`isDark = true`)             | Light Theme (`isDark = false`)      |
| :---------------------------- | :--------------------------------------- | :---------------------------------- |
| **Background Gradient**       | `['#1E1145', '#2D1B69', '#1A0B2E']`      | `['#FFFFFF', '#F4F8FF', '#EAF2FF']` |
| **Border (`borderWidth: 1`)** | `rgba(250, 204, 21, 0.45)`               | `rgba(41, 121, 255, 0.35)`          |
| **Promo Tag Text**            | `colors.white` (`#FFFFFF`)               | `colors.textPrimary` (`#1E293B`)    |
| **Discount Badge Fill**       | `colors.ctaMain` (`#FACC15` Gold)        | `colors.ctaMain` (`#2979FF` Blue)   |
| **Discount Badge Text**       | `colors.ctaText` (`#241641` Deep Purple) | `colors.ctaText` (`#FFFFFF` White)  |
| **Timer & Chevron Color**     | `colors.ctaMain` (`#FACC15` Gold)        | `colors.ctaMain` (`#2979FF` Blue)   |

#### Animation 1: Post-Onboarding Smooth Entrance

- **Onboarding Suppression**: While interactive spotlight onboarding is running (`onboardingStep !== 0 || !hasSeenPracticeOnboarding`), `hidden={true}` is passed to `PromoCountdownCard` so it does not shift spotlight coordinates.
- **Settle Delay + Spring Entrance**: When `shouldBeVisible` transitions to `true` (after dismissing the first paywall or finishing/skipping the interactive tutorial), the banner waits **350ms** for the screen to settle, then triggers:
  1. `LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)` to smoothly glide the `1. SETTINGS` list downward.
  2. Hardware-accelerated `Animated.spring` (`tension: 45, friction: 8, useNativeDriver: true`) interpolating:
     - `opacity`: `0 → 1`
     - `translateY`: `-16 → 0`
     - `scale`: `0.95 → 1.0`
- **Expiration Collapse**: When `remainingMs` hits `0`, `LayoutAnimation` smoothly collapses the banner height to `0` and unmounts it.

#### Animation 2: Zero-Shift Seconds Pulse (`1.40x`)

- **UX Requirement**: Every time the second ticks, the 2-digit seconds (`SS`) must pulse noticeably larger and smoothly return to normal size, **without moving `HH:MM:` or the right chevron by even half a pixel**, and remaining **vertically centered** on the text line.
- **Implementation**:
  - `countdownStr` (`"23:59:45"`) is sliced into `prefix = countdownStr.slice(0, 6)` (`"23:59:"`) and `secondsStr = countdownStr.slice(6)` (`"45"`).
  - `secondsStr` is rendered inside `<Animated.View style={[styles.secondsBox, { transform: [{ scale: secondsScaleAnim }] }]}>`.
  - Because `transform: [{ scale }]` in React Native scales around the geometric center of the view without altering flexbox layout bounds, `prefix` and `chevron` remain 100% stationary while `secondsStr` scales symmetrically around the vertical midline.
  - On each `secondsStr` change:
    ```typescript
    secondsScaleAnim.setValue(1.4);
    Animated.timing(secondsScaleAnim, {
      toValue: 1,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    ```

---

### 4.2 Paywall Sheet Promo Adaptation (`PremiumSubscribeSheet`)

Located in `src/components/PremiumSubscribeSheet.tsx`.

#### UX Decision: Clean Default Card Typography (No Strikethrough Clutter)

> **Why we removed `€24.99 → €16.99` from the yearly card:**
> Displaying a struck-through `€24.99 → €16.99` directly next to a **`-72%`** badge creates immediate cognitive dissonance: users mentally calculate $(25 - 17) / 25 \approx 32\%$ and feel the `-72%` badge is a math error. By keeping the clean default card layout (`1,42 € / мес` on top right, `"Лучшая выгода"` / `"Best value"` on bottom left, and `[-72%]` on bottom right), all three plan cards (1 Year, 3 Months, 1 Month) share a harmonious 2-row grid, and `-72%` naturally pairs with the `1,42 € / мес` vs `4,99 € / мес` comparison.

#### Promo State Overrides in `PremiumSubscribeSheet`

When `isPromoActive` is `true`:

1. **Top Card Badge (`topBadgeText`)**:
   - Replaces `"ВЫБОР ПОЛЬЗОВАТЕЛЕЙ • 3 ДНЯ БЕСПЛАТНО"` with:
     `АКЦИЯ "1-Й ДЕНЬ" • 23:59:45` (or `BLACK FRIDAY • 47:59:45`).
2. **Right Monthly Equivalent (`getPerMonthPrice`)**:
   - Displays `activePromo.monthlyPriceString` (`1,42 € / мес` or `1,08 € / мес`).
3. **Bottom Right Discount Badge (`getDiscountPercent`)**:
   - Displays `activePromo.discountPercent` (`-72%` or `-78%`).
4. **Bottom Left Subtitle**:
   - Retains the clean localized subtitle `premiumSheets.plans.yearlySubtitle` (`"Лучшая выгода"` / `"Best value"`).
5. **Primary CTA Button**:
   - Switches from the 2-line free trial button (`firstOpenPaywall.cta` + `0,00 € сегодня`) to the 1-line direct access button (`premiumSheets.getFullAccess` — `"Получить полный доступ"` / `"Get Full Access"` with right arrow).
6. **Apple Guideline 3.1.2 Auto-Renew Disclaimer**:
   - Directly below the CTA button, `getPriceForPlan` injects the full annual promo charge (`16,99 €` or `12,99 €`) into `premiumSheets.disclaimerAutoRenew`:
     _"Подписка продлевается автоматически за 16,99 € в год, пока не будет отменена..."_ — 100% compliant with App Store Review guidelines.

---

### 4.3 Retail Starburst Badge on Limitation Modals (`PromoStarburstBadge`)

Located in `src/components/PromoStarburstBadge.tsx` and `src/components/PromoStarburstBadge.styles.ts`.

#### Vector Geometry & Styling

- **16-Point Symmetrical Starburst SVG (`54×54` viewBox)**:
  - Center $(27, 27)$, 32 alternating vertices with outer radius $R = 25.5$ and inner radius $r = 21.0$:
    ```text
    M 27.0 1.5 L 31.1 6.4 L 36.8 3.4 L 38.7 9.5 L 45.0 9.0 L 44.5 15.3 L 50.6 17.2 L 47.6 22.9 L 52.5 27.0 L 47.6 31.1 L 50.6 36.8 L 44.5 38.7 L 45.0 45.0 L 38.7 44.5 L 36.8 50.6 L 31.1 47.6 L 27.0 52.5 L 22.9 47.6 L 17.2 50.6 L 15.3 44.5 L 9.0 45.0 L 9.5 38.7 L 3.4 36.8 L 6.4 31.1 L 1.5 27.0 L 6.4 22.9 L 3.4 17.2 L 9.5 15.3 L 9.0 9.0 L 15.3 9.5 L 17.2 3.4 L 22.9 6.4 Z
    ```
  - Filled with diagonal `LinearGradient`: `#FF3B30` (0%) $\rightarrow$ `#BE123C` (100%).
- **Corner Positioning**:
  - `position: 'absolute'`, `top: -14`, `right: -10`, `width: 54`, `height: 54`, `transform: [{ rotate: '12deg' }]`, `zIndex: 10`, `pointerEvents: 'none'`.
- **Two-Line Centered Typography**:
  - Line 1 (`saleText`): Localized `promoBanner.saleBadge` (`SALE` / `АКЦИЯ`), `fontSize: 8.5`, `fontWeight: '900'`, `color: '#FFFFFF'`, `letterSpacing: 0.5`.
  - Line 2 (`percentText`): `-${discount}%` (`-72%` / `-78%`), `fontSize: 12.5`, `fontWeight: '900'`, `color: '#FFFFFF'`, `letterSpacing: -0.3`.

#### All 4 Limitation Modals Integrated

1. **`DailyQuizLimitModal.tsx`** (`src/components/DailyQuizLimitModal.tsx`):
   - Trigger: User exhausts 10 free daily quizzes.
   - Placement: Top-right corner of `styles.premiumButton`.
2. **`PremiumLimitModal.tsx`** (`src/components/PremiumLimitModal.tsx`):
   - Trigger: Universal modal for Custom Lists limit (max 1 free list), Words per List limit (max 10 words), and Photo Scanner limit.
   - Placement: Top-right corner of `styles.ctaButton`.
   - **Theme Unification**: Updated from legacy hardcoded purple (`colors.featureBadges.purple`) to semantic theme tokens matching all other dialogs:
     - Icon: `colors.dialogIcon` (`#ffd700` Gold in Dark / `#2979FF` Blue in Light) inside `colors.dialogIconBackground`.
     - CTA Button: `backgroundColor: colors.ctaMain`, `color: colors.ctaText`.
3. **`SmartQuizLimitModal.tsx`** (`src/screens/SmartQuiz/components/SmartQuizLimitModal.tsx`):
   - Trigger: User exhausts 1 free daily Smart Quiz (Leitner spaced repetition) session.
   - Placement: Top-right corner of `styles.primaryButton`.
4. **`OfflineLimitModal.tsx`** (`src/components/OfflineLimitModal.tsx`):
   - Trigger: User attempts to start a quiz while offline without Premium.
   - Placement: Top-right corner of `styles.premiumButton`.

---

## 5. Monetization, Pricing Matrix & Store Setup

### 5.1 Multi-Tier Pricing Structure

Store price CSVs (`assets/prices_app_store_ios.csv` and `assets/prices_google_play.csv`) define localized prices across 175+ countries divided into Tier 1 (Western Europe, US, UK, Canada, Australia) and Tier 2 (Developing markets):

| Offering                                         | Tier 1 (EUR / USD)  | Tier 2 (USD Equivalent) | Free Trial | Billing Period |
| :----------------------------------------------- | :------------------ | :---------------------- | :--------- | :------------- |
| **Default Annual**                               | `€24.99` / `$24.99` | `$19.99`                | 3 Days     | 1 Year         |
| **Welcome Annual (`premium_welcome`)**           | `€16.99` / `$16.99` | `$12.99`                | None       | 1 Year         |
| **Black Friday Annual (`premium_black_friday`)** | `€12.99` / `$12.99` | `$9.99`                 | None       | 1 Year         |

### 5.2 Entitlement & Guard Rules

- If `isPremium` is `true`, `PromoCountdownCard` and `PromoStarburstBadge` immediately return `null`.
- `activateWelcomePromo` does not overwrite an existing `welcome_promo_expires_at` timestamp on subsequent dismissals unless `force = true` (from Debug Screen).

---

## 6. Notifications & Trial Suppression Pipeline

In `src/services/revenueCatService.ts` (`purchasePackage`):

```typescript
const hasFreeTrial = Boolean(
  pkg.product.introPrice &&
  pkg.product.introPrice.price === 0 &&
  pkg.product.introPrice.periodNumberOfUnits > 0,
);
if (hasFreeTrial) {
  setTrialStartDate();
  await scheduleTrialReminder();
}
```

Because `premium_welcome` and `premium_black_friday` packages have no introductory free trial (`introPrice` is null or price > 0), purchasing a promotional package **never** schedules the "Trial ending soon" local notification.

---

## 7. Analytics & Observability

All promotional touchpoints and funnel steps are tracked via `analyticsService.logEvent`:

| Event Name                     | Trigger                                              | Payload Parameters                                                                                                                                              |
| :----------------------------- | :--------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `promo_countdown_card_clicked` | User taps `PromoCountdownCard` on Practice screen    | `{ promo_type: 'welcome' \| 'black_friday', discount_percent: number }`                                                                                         |
| `premium_sheet_shown`          | `PremiumSubscribeSheet` opens                        | `{ source: 'promo_welcome' \| 'promo_black_friday' \| string, promo_type?: 'welcome' \| 'black_friday', is_promo_active: boolean, days_after_install: number }` |
| `premium_buy_button_clicked`   | User taps main CTA button in `PremiumSubscribeSheet` | `{ source: string, plan: 'yearly' \| 'threeMonth' \| 'monthly', promo_type?: 'welcome' \| 'black_friday', days_after_install: number }`                         |
| `premium_purchase_complete`    | Store transaction completes successfully             | `{ source: string, plan: 'yearly' \| 'threeMonth' \| 'monthly', promo_type?: 'welcome' \| 'black_friday', days_after_install: number }`                         |

> **Implementation Note (`wasVisibleRef` Guard):**
> In `PremiumSubscribeSheet.tsx`, `wasVisibleRef` ensures `premium_sheet_shown` and the sheet slide-up animation fire **strictly once** per sheet opening, preventing duplicate analytics events when asynchronous `loadPackages()` updates `activePromo`.

---

## 8. Localization Dictionary (All 21 Supported Locales)

Only 3 active keys are maintained under `promoBanner` in `src/translations/*.json` (unused title/subtitle keys were pruned):

| Locale | `promoBanner.welcomeTag` | `promoBanner.blackFridayTag` | `promoBanner.saleBadge` |
| :----- | :----------------------- | :--------------------------- | :---------------------- |
| `ar`   | `عرض "اليوم 1"`          | `BLACK FRIDAY`               | `عرض`                   |
| `cs`   | `AKCE "1. DEN"`          | `BLACK FRIDAY`               | `SLEVA`                 |
| `el`   | `ΠΡΟΣΦΟΡΑ "1Η ΗΜΕΡΑ"`    | `BLACK FRIDAY`               | `SALE`                  |
| `en`   | `PROMO "DAY 1"`          | `BLACK FRIDAY`               | `SALE`                  |
| `es`   | `OFERTA "DÍA 1"`         | `BLACK FRIDAY`               | `OFERTA`                |
| `fa`   | `تخفیف "روز ۱"`          | `BLACK FRIDAY`               | `تخفیف`                 |
| `fr`   | `PROMO "JOUR 1"`         | `BLACK FRIDAY`               | `PROMO`                 |
| `hr`   | `AKCIJA "1. DAN"`        | `BLACK FRIDAY`               | `POPUST`                |
| `hu`   | `AKCIÓ "1. NAP"`         | `BLACK FRIDAY`               | `AKCIÓ`                 |
| `id`   | `PROMO "HARI 1"`         | `BLACK FRIDAY`               | `PROMO`                 |
| `it`   | `OFFERTA "GIORNO 1"`     | `BLACK FRIDAY`               | `OFFERTA`               |
| `nl`   | `ACTIE "DAG 1"`          | `BLACK FRIDAY`               | `SALE`                  |
| `pl`   | `PROMOCJA "DZIEŃ 1"`     | `BLACK FRIDAY`               | `SALE`                  |
| `pt`   | `OFERTA "DIA 1"`         | `BLACK FRIDAY`               | `OFERTA`                |
| `ro`   | `OFERTĂ "ZIUA 1"`        | `BLACK FRIDAY`               | `OFERTĂ`                |
| `ru`   | `АКЦИЯ "1-Й ДЕНЬ"`       | `BLACK FRIDAY`               | `АКЦИЯ`                 |
| `sk`   | `AKCIA "1. DEŇ"`         | `BLACK FRIDAY`               | `ZĽAVA`                 |
| `sl`   | `AKCIJA "1. DAN"`        | `BLACK FRIDAY`               | `POPUST`                |
| `tr`   | `FIRSAT "1. GÜN"`        | `BLACK FRIDAY`               | `İNDİRİM`               |
| `uk`   | `АКЦІЯ "1-Й ДЕНЬ"`       | `BLACK FRIDAY`               | `АКЦІЯ`                 |
| `vi`   | `ƯU ĐÃI "NGÀY 1"`        | `BLACK FRIDAY`               | `SALE`                  |

---

## 9. QA & Debug Verification Checklist

### 9.1 Debug Screen Controls (`src/screens/DebugScreen.tsx` $\rightarrow$ `Paywalls & Promos`)

1. **`Trigger Welcome Promo (24h)`**:
   - Disables Premium, clears Black Friday override, and activates a fresh 24-hour Welcome Promo (`-72%`).
2. **`Trigger Welcome Promo (15s Timer Test)`**:
   - Activates a 15-second Welcome Promo to test real-time seconds pulsing and verify automatic `LayoutAnimation` collapse when reaching `00:00:00`.
3. **`Toggle Black Friday Promo (-48%)`**:
   - Toggles 48-hour Black Friday simulation (`priority: 3`, `-78%` vs monthly) and verifies that Black Friday overrides an active Welcome Promo.
4. **`Reset All Promo Timers`**:
   - Deletes all promo keys from MMKV and notifies listeners to immediately unmount promo UI.

### 9.2 Step-by-Step Verification Checklist

- [ ] **First-Open Dismissal Flow**: Launch `FirstOpenPaywallScreen` as a non-premium user $\rightarrow$ tap Close (`X`) or "Continue with limited version" $\rightarrow$ verify 24h Welcome Promo activates.
- [ ] **Onboarding Suppression & Entrance**: While the 8-step Practice Screen spotlight tutorial is active, verify `PromoCountdownCard` is hidden. Upon completing or skipping step 8, verify the 350ms pause followed by smooth `LayoutAnimation` expansion and spring slide-in.
- [ ] **Seconds Pulse Stability**: Observe the `HH:MM:SS` timer on `PromoCountdownCard` $\rightarrow$ verify `SS` pulses to `1.40x` every second around its vertical center while `HH:MM:` and the right chevron `›` remain completely still.
- [ ] **Theme Switching**: Toggle Dark and Light themes $\rightarrow$ verify `PromoCountdownCard` switches between deep purple gradient with gold accents (Dark) and soft ice-blue gradient with electric blue accents (Light) with `borderWidth: 1`.
- [ ] **Limitation Modals Starburst Badge**: Trigger `DailyQuizLimitModal`, `PremiumLimitModal`, `SmartQuizLimitModal`, and `OfflineLimitModal` while a promo is active $\rightarrow$ verify the 16-point `SALE -72%` / `АКЦИЯ -72%` starburst badge appears at the top-right corner of the primary CTA button.
- [ ] **Paywall Sheet Promo State**: Tap `PromoCountdownCard` $\rightarrow$ verify `PremiumSubscribeSheet` opens with `source: 'promo_welcome'` (or `'promo_black_friday'`), top badge shows live countdown, subtitle shows `"Best value"`, discount badge shows `-72%` (or `-78%`), and CTA button triggers direct purchase without trial.
