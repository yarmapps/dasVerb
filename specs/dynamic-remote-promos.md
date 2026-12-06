# Specification: Dynamic Remote Promos via RevenueCat Offering Metadata (Zero-Release Campaigns)

> **Parent Specification:** Extends [`specs/promotional-offerings.md`](file:///Users/alexander.yarmosh/yapps/dasVerb/specs/promotional-offerings.md) (v1 fixed-ID `welcome` & `black_friday` system) into a generalized, zero-release remote promotional campaign engine adapted to **dasVerb** (`com.yarm.apps.dasverb`), its Google Play Console / App Store Connect subscription architecture, and its modular component layout.

---

## 1. Feature Overview & Value Proposition

### 1.1 User & Business Problem Solved

Hardcoding seasonal campaign identifiers (`black_friday`, `christmas`, `easter`) inside client binaries creates three operational bottlenecks:

1. **Store Review Bottlenecks:** Launching a new seasonal promotion (New Year, Back to School, Spring Sale) requires submitting a new app binary to App Store Connect / Google Play Console and waiting for review.
2. **Annual Maintenance Burden:** Recurring annual campaigns (e.g., Black Friday) configured with fixed-year ISO timestamps (`2026-11-20`) silently fail to activate the following year unless manually edited in RevenueCat every autumn.
3. **Missing Remote Localization:** Hardcoded client translation keys cannot label newly created remote campaigns in the user's native language without shipping a client update.

### 1.2 Key Mechanics & Goals

The **Dynamic Remote Promos System** eliminates binary releases for promotional campaigns using **RevenueCat Offerings + JSON Metadata**:

- **Zero-Release Campaign Discovery:** The client dynamically scans all offerings returned by `Purchases.getOfferings()` (`offerings.all`) for `metadata.isPromo === true` (plus legacy aliases `premium_black_friday` / `black_friday`).
- **Automated Annual Recurrence:** Supports both **yearless recurring dates** (`"11-20T00:00:00Z"` / `"11-20"`) and **backward-compatible recurring flags** (`"recurringYearly": true` paired with full ISO dates `"2026-11-20T00:00:00Z"`), including cross-year wrap-around windows (e.g., `12-26` $\rightarrow$ `01-07`).
- **Server-Driven Localization:** Campaign display tags (`metadata.tag`) and optional starburst badges (`metadata.saleBadge`) are localized directly inside RevenueCat metadata JSON across all 22 `dasVerb` locales with deterministic fallback resolution.
- **Deterministic Competition & Safety:** Active remote campaigns compete with the local 24h Welcome Promo via numeric `priority`, fail closed on malformed dates, and preserve 100% compatibility with older `dasVerb` client binaries.

---

## 2. Architecture & Data Contract

### 2.1 High-Level Data Flow

```text
RevenueCat Dashboard (Offerings + Metadata JSON)
  ├── default / premium                 (Base SKU catalog, Current offering, priority 1)
  ├── premium_welcome / welcome         (Optional package override for local 24h Day-1 timer, priority 2)
  ├── premium_black_friday              (Legacy alias + recurringYearly: true + tag map, priority 3)
  └── promo_<campaign_slug>             (Arbitrary new offerings with isPromo: true, priority N)
          │
          ▼  Purchases.getOfferings()
Client Parser (`src/utils/promoMetadataParser.ts`)
  ├── 1. Discover candidates (all offerings where isPromo === true || legacy BF)
  ├── 2. Evaluate kill switch (`enabled === false`) & schedule (Fixed / Recurring / Manual)
  ├── 3. Resolve priority, price/monthly equivalent, uniform discount %, and localized strings
  └── 4. Compete with local Welcome Promo + Debug simulators -> Pick highest priority winner
          │
          ▼  Reactive UI State (`ActivePromoInfo`)
Touchpoints
  ├── Practice Screen (`src/screens/PracticeScreen/PracticeScreen.tsx` -> `PromoCountdownCard`)
  ├── Limit Modals (`DailyQuizLimitModal`, `OfflineLimitModal` -> `BaseDialog` `badge` -> `PromoStarburstBadge`)
  └── Paywall Sheet (`src/components/PremiumSubscribeSheet/PremiumSubscribeSheet.tsx`) -> Dynamic yearly badge + direct no-trial CTA
```

### 2.2 RevenueCat Offering Metadata JSON Contract

Attached directly to any promotional RevenueCat Offering (**Product Catalog $\rightarrow$ Offerings $\rightarrow$ `<offering_id>` $\rightarrow$ Metadata**):

| Field             | Type                     | Required | Default     | Description                                                                                                                                     |
| :---------------- | :----------------------- | :------- | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `isPromo`         | `boolean`                | Yes\*    | `false`     | Marks the offering as a remote promotional campaign. (\*Optional for legacy `premium_black_friday` / `black_friday` identifiers.)               |
| `enabled`         | `boolean`                | Yes      | `false`     | Master kill switch. If `false`, campaign is **always** inactive even inside active dates. If `true` with no dates, campaign runs indefinitely.  |
| `recurringYearly` | `boolean`                | No       | `false`     | When `true`, any `YYYY` in `startDate`/`endDate` is ignored and the month/day/time repeats every year automatically.                            |
| `startDate`       | `string`                 | No       | `null`      | UTC schedule start: `YYYY-MM-DD[THH:mm:ssZ]` or yearless `MM-DD[THH:mm:ssZ]`. Date-only defaults to `T00:00:00.000Z`.                           |
| `endDate`         | `string`                 | No       | `null`      | UTC schedule end (and live countdown target): `YYYY-MM-DD[THH:mm:ssZ]` or `MM-DD[THH:mm:ssZ]`. Date-only defaults to `T23:59:59.999Z`.         |
| `priority`        | `number`                 | No       | `3`         | Positive finite integer/float (`> 0`). Higher value wins when multiple promos (including `welcome` = `2`) are active simultaneously.            |
| `promoId`         | `string`                 | No       | Offering ID | Optional canonical analytics `promo_type` override (defaults to offering identifier, or `'black_friday'` for legacy Black Friday IDs).          |
| `tag`             | `Record<string, string>` | Yes\*\*  | `null`      | Locale-keyed display label for banner & paywall badge (recommended 10–25 chars). (\*\*Falls back to client keys for legacy IDs.)                |
| `saleBadge`       | `Record<string, string>` | No       | `null`      | Optional locale-keyed short word for starburst sticker (defaults to client's `promoBanner.saleBadge`, e.g. `SALE` / `АКЦИЯ`).                   |

### 2.3 TypeScript Data Contracts

#### Metadata Parser (`src/utils/promoMetadataParser.ts`)

```typescript
export interface PromoScheduleResult {
  active: boolean;
  expiresAt: number | null;
}

export function extractLocalizedStrings(raw: unknown): Record<string, string> | undefined;
export function resolveLocalizedPromoText(
  map: Record<string, string> | undefined,
  locale: string,
): string | null;
export function parsePromoPriority(raw: unknown, fallback: number): number;
export function isRemotePromoOffering(
  identifier: string,
  metadata?: Record<string, unknown> | null,
): boolean;
export function getCanonicalPromoType(
  identifier: string,
  metadata?: Record<string, unknown> | null,
): string;
export function evaluatePromoSchedule(
  metadata?: Record<string, unknown> | null,
  nowMs?: number,
): PromoScheduleResult;
```

#### RevenueCat Service (`src/services/revenueCatService.ts`)

```typescript
export type PromoType = string;

export interface ActivePromoInfo {
  type: PromoType;
  offeringId?: string;
  priority: number;
  pkg?: PurchasesPackage;
  priceString: string;
  monthlyPriceString: string;
  originalPriceString: string;
  discountPercent: number;
  expiresAt: number | null;
  localizedTags?: Record<string, string>;
  localizedSaleBadges?: Record<string, string>;
}

export type MappedPackages = {
  monthly: MappedPackage | null;
  threeMonth: MappedPackage | null;
  sixMonth?: MappedPackage | null;
  yearly: MappedPackage | null;
  activePromo?: ActivePromoInfo | null;
};
```

> **dasVerb Module Layout:** All components and utilities follow [`specs/project-architecture.md`](file:///Users/alexander.yarmosh/yapps/dasVerb/specs/project-architecture.md) rules — named exports only (no `export default`, no `index.ts`), folder-per-component (`src/components/Name/Name.tsx` + `Name.styles.ts`), and pure helpers under `src/utils/`.

### 2.4 Local Storage (`MMKV`) & Pub-Sub (`src/services/promoService.ts`)

Storage instance `createStorage('app-promo-storage')` via `src/services/storageService.ts` (string-encoded MMKV values read via `storage.getString` and written via `storage.set`):

| Key                             | Stored Format      | Description                                                                  |
| :------------------------------ | :----------------- | :--------------------------------------------------------------------------- |
| `welcome_promo_expires_at`      | `string` (epoch ms)| Epoch ms expiration for local 24h Day-1 Welcome Promo.                       |
| `debug_simulate_black_friday`   | `'true' \| 'false'`| Local QA override for Black Friday promo simulation.                         |
| `debug_black_friday_expires_at` | `string` (epoch ms)| Epoch ms expiration for simulated Black Friday countdown.                    |
| `debug_simulate_custom_promo`   | `'true' \| 'false'`| Local QA override for localized custom remote promo (`promo_new_year`, p=4). |
| `debug_custom_promo_expires_at` | `string` (epoch ms)| Epoch ms expiration for simulated custom remote promo countdown.             |

Reactive pub-sub (`subscribeToPromoChanges`) triggers immediate UI re-evaluation whenever any local or debug promo state changes.

### 2.5 Annual Campaign Calendar & Ready-to-Use Metadata Templates

#### Recommended 5-Wave Annual Calendar (Anti-Fatigue Cadence)

To avoid banner blindness and preserve baseline price integrity (`€24.99/yr`), schedule **5 fixed-date campaigns per year** (~45–50 promotional days total, ~13% of the year) separated by 6–13 week pauses where the 24h Day-1 Welcome Promo (`priority: 2`) operates cleanly. Using neutral seasonal names rather than school/exam-specific names maximizes relevance across expats, working adults, and casual learners, while reserving one cultural anchor (`German Unity Day`) specifically for the German-learning niche:

| Wave | Offering ID | Annual Window (UTC) | Priority | SKU Tier | Rest Gap After |
| :-: | :--- | :--- | :-: | :--- | :--- |
| **1** | `promo_new_year` | `12-26T00:00:00Z` $\rightarrow$ `01-07T23:59:59Z` *(cross-year)* | `4` | Max (`-78%` / `€12.99`) | ~10 weeks |
| **2** | `promo_spring_sale` | `03-20T00:00:00Z` $\rightarrow$ `03-27T23:59:59Z` | `3` | Standard (`-72%` / `€16.99`) | ~12 weeks |
| **3** | `promo_summer_sale` | `06-21T00:00:00Z` $\rightarrow$ `06-28T23:59:59Z` | `3` | Standard (`-72%` / `€16.99`) | ~13 weeks |
| **4** | `promo_german_unity` | `10-01T00:00:00Z` $\rightarrow$ `10-05T23:59:59Z` | `3` | Standard (`-72%` / `€16.99`) | ~6.5 weeks |
| **5** | `premium_black_friday` | `2026-11-20T00:00:00Z` $\rightarrow$ `2026-12-02T23:59:59Z` (`recurringYearly: true`) | `3` *(or `4`)* | Max (`-78%` / `€12.99`) | ~3.5 weeks |

> **Anti-Cannibalization Note:** Avoid stacking adjacent seasonal holidays (e.g., Halloween between German Unity Day and Black Friday) so deep-discount peaks retain urgency and global locales stay culturally relevant.

#### Template A: Black Friday — Backward-Compatible Yearly Recurrence (`premium_black_friday`)

Uses full ISO-8601 years so **legacy app versions** parse the dates cleanly without permanently enabling the promo, while **`"recurringYearly": true`** tells updated apps to ignore the year and re-activate automatically every November 20 – December 2. Covers all **22** `dasVerb` locales (including `"de"`):

```json
{
  "isPromo": true,
  "enabled": true,
  "recurringYearly": true,
  "startDate": "2026-11-20T00:00:00Z",
  "endDate": "2026-12-02T23:59:59Z",
  "priority": 3,
  "tag": {
    "de": "BLACK FRIDAY",
    "en": "BLACK FRIDAY",
    "ru": "ЧЁРНАЯ ПЯТНИЦА",
    "uk": "ЧОРНА П'ЯТНИЦЯ",
    "es": "BLACK FRIDAY",
    "fr": "BLACK FRIDAY",
    "it": "BLACK FRIDAY",
    "pt": "BLACK FRIDAY",
    "pl": "BLACK FRIDAY",
    "nl": "BLACK FRIDAY",
    "cs": "BLACK FRIDAY",
    "sk": "BLACK FRIDAY",
    "hu": "BLACK FRIDAY",
    "ro": "BLACK FRIDAY",
    "hr": "CRNI PETAK",
    "sl": "ČRNI PETEK",
    "el": "BLACK FRIDAY",
    "tr": "EFSANE CUMA",
    "ar": "الجمعة السوداء",
    "fa": "بلک فرایدی",
    "id": "BLACK FRIDAY",
    "vi": "BLACK FRIDAY"
  }
}
```

#### Template B: Black Friday — Yearless `MM-DD` Format (For new offering IDs like `promo_black_friday`)

```json
{
  "isPromo": true,
  "enabled": true,
  "startDate": "11-20T00:00:00Z",
  "endDate": "12-02T23:59:59Z",
  "priority": 3,
  "tag": {
    "de": "BLACK FRIDAY",
    "en": "BLACK FRIDAY",
    "ru": "ЧЁРНАЯ ПЯТНИЦА",
    "uk": "ЧОРНА П'ЯТНИЦЯ",
    "es": "BLACK FRIDAY",
    "fr": "BLACK FRIDAY",
    "it": "BLACK FRIDAY",
    "pt": "BLACK FRIDAY",
    "pl": "BLACK FRIDAY",
    "nl": "BLACK FRIDAY",
    "cs": "BLACK FRIDAY",
    "sk": "BLACK FRIDAY",
    "hu": "BLACK FRIDAY",
    "ro": "BLACK FRIDAY",
    "hr": "CRNI PETAK",
    "sl": "ČRNI PETEK",
    "el": "BLACK FRIDAY",
    "tr": "EFSANE CUMA",
    "ar": "الجمعة السوداء",
    "fa": "بلک فرایدی",
    "id": "BLACK FRIDAY",
    "vi": "BLACK FRIDAY"
  }
}
```

#### Template C: Cross-Year Wrap-Around Campaign (`promo_new_year`)

Recurring schedule spanning December 26 of year $Y$ through January 7 of year $Y+1$:

```json
{
  "isPromo": true,
  "enabled": true,
  "startDate": "12-26T00:00:00Z",
  "endDate": "01-07T23:59:59Z",
  "priority": 4,
  "tag": {
    "de": "NEUJAHRS-AKTION",
    "en": "NEW YEAR SALE",
    "ru": "НОВОГОДНЯЯ АКЦИЯ",
    "uk": "НОВОРІЧНА АКЦІЯ",
    "es": "OFERTA AÑO NUEVO",
    "fr": "PROMO NOUVEL AN",
    "it": "OFFERTA CAPODANNO",
    "pt": "OFERTA ANO NOVO",
    "pl": "PROMOCJA NOWOROCZNA",
    "nl": "NIEUWJAARSACTIE",
    "cs": "NOVOROČNÍ AKCE",
    "sk": "NOVOROČNÁ AKCIA",
    "hu": "ÚJÉVI AKCIÓ",
    "ro": "OFERTĂ ANUL NOU",
    "hr": "NOVOGODIŠNJA AKCIJA",
    "sl": "NOVOLETNA AKCIJA",
    "el": "ΠΡΟΣΦΟΡΑ ΝΕΟΥ ΕΤΟΥΣ",
    "tr": "YILBAŞI FIRSATI",
    "ar": "عرض العام الجديد",
    "fa": "تخفیف سال نو",
    "id": "PROMO TAHUN BARU",
    "vi": "ƯU ĐÃI NĂM MỚI"
  }
}
```

#### Template D: Spring Sale (`promo_spring_sale`)

```json
{
  "isPromo": true,
  "enabled": true,
  "startDate": "03-20T00:00:00Z",
  "endDate": "03-27T23:59:59Z",
  "priority": 3,
  "tag": {
    "de": "FRÜHLINGS-AKTION",
    "en": "SPRING SALE",
    "ru": "ВЕСЕННЯЯ АКЦИЯ",
    "uk": "ВЕСНЯНА АКЦІЯ",
    "es": "OFERTA DE PRIMAVERA",
    "fr": "PROMO DE PRINTEMPS",
    "it": "OFFERTA PRIMAVERA",
    "pt": "OFERTA DE PRIMAVERA",
    "pl": "WIOSENNA PROMOCJA",
    "nl": "LENTEACTIE",
    "cs": "JARNÍ AKCE",
    "sk": "JARNÁ AKCIA",
    "hu": "TAVASZI AKCIÓ",
    "ro": "OFERTĂ DE PRIMĂVARĂ",
    "hr": "PROLJETNA AKCIJA",
    "sl": "POMLADNA AKCIJA",
    "el": "ΑΝΟΙΞΙΑΤΙΚΗ ΠΡΟΣΦΟΡΑ",
    "tr": "BAHAR FIRSATI",
    "ar": "عرض الربيع",
    "fa": "تخفیف بهاره",
    "id": "PROMO MUSIM SEMI",
    "vi": "ƯU ĐÃI MÙA XUÂN"
  }
}
```

#### Template E: Summer Sale (`promo_summer_sale`)

```json
{
  "isPromo": true,
  "enabled": true,
  "startDate": "06-21T00:00:00Z",
  "endDate": "06-28T23:59:59Z",
  "priority": 3,
  "tag": {
    "de": "SOMMER-AKTION",
    "en": "SUMMER SALE",
    "ru": "ЛЕТНЯЯ АКЦИЯ",
    "uk": "ЛІТНЯ АКЦІЯ",
    "es": "OFERTA DE VERANO",
    "fr": "PROMO D'ÉTÉ",
    "it": "OFFERTA ESTATE",
    "pt": "OFERTA DE VERÃO",
    "pl": "LETNIA PROMOCJA",
    "nl": "ZOMERACTIE",
    "cs": "LETNÍ AKCE",
    "sk": "LETNÁ AKCIA",
    "hu": "NYÁRI AKCIÓ",
    "ro": "OFERTĂ DE VARĂ",
    "hr": "LJETNA AKCIJA",
    "sl": "POLETNA AKCIJA",
    "el": "ΚΑΛΟΚΑΙΡΙΝΗ ΠΡΟΣΦΟΡΑ",
    "tr": "YAZ FIRSATI",
    "ar": "عرض الصيف",
    "fa": "تخفیف تابستانه",
    "id": "PROMO MUSIM PANAS",
    "vi": "ƯU ĐÃI MÙA HÈ"
  }
}
```

#### Template F: German Unity Day (`promo_german_unity` — Domain-Specific Anchor)

```json
{
  "isPromo": true,
  "enabled": true,
  "startDate": "10-01T00:00:00Z",
  "endDate": "10-05T23:59:59Z",
  "priority": 3,
  "tag": {
    "de": "3. OKTOBER • AKTION",
    "en": "GERMAN UNITY SALE",
    "ru": "3 ОКТЯБРЯ • АКЦИЯ",
    "uk": "3 ЖОВТНЯ • АКЦІЯ",
    "es": "OFERTA 3 DE OCTUBRE",
    "fr": "PROMO 3 OCTOBRE",
    "it": "OFFERTA 3 OTTOBRE",
    "pt": "OFERTA 3 DE OUTUBRO",
    "pl": "PROMOCJA 3.10",
    "nl": "3 OKTOBER ACTIE",
    "cs": "AKCE 3. ŘÍJNA",
    "sk": "AKCIA 3. OKTÓBRA",
    "hu": "OKTÓBER 3. AKCIÓ",
    "ro": "OFERTĂ 3 OCTOMBRIE",
    "hr": "AKCIJA 3. LISTOPADA",
    "sl": "AKCIJA 3. OKTOBRA",
    "el": "ΠΡΟΣΦΟΡΑ 3 ΟΚΤΩΒΡΙΟΥ",
    "tr": "3 EKİM FIRSATI",
    "ar": "عرض يوم الوحدة",
    "fa": "تخفیف روز اتحاد",
    "id": "PROMO 3 OKTOBER",
    "vi": "ƯU ĐÃI 3/10"
  }
}
```

#### Template G: Instant Manual Flash Sale (No Timer)

```json
{
  "isPromo": true,
  "enabled": true,
  "priority": 5,
  "tag": {
    "de": "BLITZ-AKTION",
    "en": "FLASH SALE",
    "ru": "МОЛНИЯ-СКИДКА"
  }
}
```

---

## 3. Comprehensive Business Logic & Calculation Rules

### 3.1 Supported Date Formats & UTC Parsing Rules

`parseDateSpec(raw, bound, forceRecurringYearly)` accepts three formats in strict precedence:

1. **Yearless `MM-DD` / `MM-DDTHH:mm(:ss(.sss)?)?(Z|[+-]HH:MM)?`:**
   - Always produces a `'recurring'` spec (`{ kind: 'recurring', month, day, timeSuffix }`).
   - Day range validated against leap year `2024` so `"02-29"` is accepted while `"02-30"` or `"04-31"` are rejected.
2. **Full ISO-8601 `YYYY-MM-DD` / `YYYY-MM-DDTHH:mm(:ss(.sss)?)?(Z|[+-]HH:MM)?`:**
   - Calendar validity strictly checked against `daysInMonthUtc(year, month)` so non-existent dates (e.g., `2026-02-29`) are rejected instead of overflowing into March.
   - If `recurringYearly === true`, converted into a `'recurring'` spec ignoring `YYYY`; otherwise `'fixed'`.
3. **General Date Strings (Fallback `Date.parse`):**
   - Parsed to UTC epoch ms; if `recurringYearly === true`, UTC month/day/time components are extracted into `'recurring'`.

**Default Time Normalization (Date-Only Strings):**

- `bound === 'start'` without time $\rightarrow$ `T00:00:00.000Z`
- `bound === 'end'` without time $\rightarrow$ `T23:59:59.999Z`
- Date + time without timezone suffix defaults to UTC (`Z`).

### 3.2 Fail-Closed Safety & Kill-Switch Precedence

1. **Missing Metadata:** `metadata == null` $\rightarrow$ `{ active: false, expiresAt: null }`.
2. **Kill Switch:** `metadata.enabled === false` $\rightarrow$ immediately `{ active: false, expiresAt: null }`, overriding any active schedule window.
3. **Malformed Date Protection (Fail-Closed):** If `startDate` or `endDate` is provided as a non-empty value but fails strict parsing, `evaluatePromoSchedule` MUST return `{ active: false, expiresAt: null }`. A typo in a RevenueCat JSON string can never accidentally activate a permanent sale.
4. **No Dates Provided:** Active **only if** `metadata.enabled === true`, with `expiresAt: null`.

### 3.3 Yearly Projection, Leap-Year Clamping & Cross-Year Wrap-Around

Given evaluation timestamp `nowMs` and `currentYear = new Date(nowMs).getUTCFullYear()`:

- **Leap-Year Day Clamping:**
  $$d_{\text{clamped}} = \min(\text{day}, \text{daysInMonthUtc}(Y, \text{month}))$$
  `"02-29"` projects to `Feb 29` in leap years (`2028`) and safely clamps to `Feb 28` in non-leap years (`2027`).
- **Dual Recurring Bounds (`startSpec.kind === 'recurring' && endSpec.kind === 'recurring'`):**
  Compute `sameYearStart` and `sameYearEnd` for `currentYear`:
  - **Same-Year Window (`sameYearStart <= sameYearEnd`, e.g., `11-20` $\rightarrow$ `12-02`):**
    - Active iff `sameYearStart <= nowMs <= sameYearEnd`; `expiresAt = sameYearEnd`.
  - **Cross-Year Wrap-Around (`sameYearStart > sameYearEnd`, e.g., `12-26` $\rightarrow$ `01-07`):**
    Check two candidate spans relative to `currentYear`:
    1. `[project(currentYear - 1, start), project(currentYear, end)]` (covers Jan 1–Jan 7 of the new year)
    2. `[project(currentYear, start), project(currentYear + 1, end)]` (covers Dec 26–Dec 31 of the current year)
    If `nowMs` falls inside either span, return `{ active: true, expiresAt: spanEnd }`. Otherwise `{ active: false, expiresAt: null }`.

### 3.4 Candidate Discovery, Priority Sorting & Competition

1. **Offering Filtering (`isRemotePromoOffering`):**
   - Explicitly excludes base/welcome offerings in `dasVerb`: `'default'`, `'premium'`, `'premium_v1'`, `'premium_welcome'`, `'welcome'`.
   - Includes any offering where `metadata.isPromo === true` OR legacy Black Friday IDs (`'premium_black_friday'`, `'black_friday'`).
2. **Candidate Aggregation (`getMappedPackages` in `src/services/revenueCatService.ts`):**
   - Local Welcome Promo (`isWelcomePromoActive()`, default priority `2`).
   - Local Debug Overrides (`isDebugCustomPromoEnabled()` priority `4`, `isDebugBlackFridayEnabled()` priority `3`).
   - Every active remote promo offering discovered in `Object.values(offerings.all)` (skipping duplicates if a debug override for that offering ID is active).
3. **Sorting & Winner Selection:**
   ```typescript
   candidates.sort((a, b) => b.priority - a.priority || b.discountPercent - a.discountPercent);
   const activePromo = candidates[0] ?? null;
   ```

### 3.5 Uniform Monthly Discount Baseline

Every promotional annual package computes its discount percentage against 12 months of the base offering's monthly package (`monthlyPrice * 12`) to stay consistent with regular annual badges:
$$\text{discountPercent} = \text{round}\left(\left(1 - \frac{\text{promoAnnualPrice}}{\text{regularMonthlyPrice} \times 12}\right) \times 100\right)$$

### 3.6 Locale Resolution Chain

`resolveLocalizedPromoText(map, locale)` normalizes `locale.trim().toLowerCase()` and resolves strictly in order:

1. Exact normalized locale (`map["pt-br"]` or `map["ru"]`)
2. Base language subtag (`map["pt"]`)
3. English canonical fallback (`map["en"]`)
4. First non-empty entry in `Object.values(map)`
5. `null` (triggers client fallback)

Client fallback in `resolvePromoTag(promo, intl)`:

- `promo.type === 'welcome'` $\rightarrow$ `promoBanner.welcomeTag`
- `promo.type === 'black_friday'` $\rightarrow$ `promoBanner.blackFridayTag`
- Any other type $\rightarrow$ `promoBanner.saleBadge`

### 3.7 Backward-Compatibility Migration Playbook

| Scenario | Client Version | Legacy Client Behavior | New Client Behavior |
| :--- | :--- | :--- | :--- |
| Edit `premium_black_friday` with full ISO + `recurringYearly: true` | Old & New | Parses `2026-...` safely (`active: false` after `endDate`) | Ignores `2026` year, repeats every year automatically |
| Edit `premium_black_friday` with yearless `"11-20"` (**Avoid unless minVersion enforced**) | Old & New | `Date.parse("11-20")` returns `NaN` + `enabled: true` $\rightarrow$ **runs permanently!** | Parses recurring `MM-DD` normally |
| Create new offering ID (`promo_new_year`, `promo_black_friday`) with yearless `"11-20"` | Old & New | Completely ignored by old client (shows default or Welcome) | Discovered via `isPromo: true`, localized & scheduled yearly |

---

## 4. UI/UX & Design Token Matrix

### 4.1 Practice Screen Countdown Banner (`PromoCountdownCard`)

- **Files:** `src/components/PromoCountdownCard/PromoCountdownCard.tsx`, `src/components/PromoCountdownCard/PromoCountdownCard.styles.ts` (mounted in `src/screens/PracticeScreen/PracticeScreen.tsx`).
- **Single-Line Layout Constraint:** `promoTagText` renders with `numberOfLines={1}`, `adjustsFontSizeToFit`, `minimumFontScale={0.8}`, `textTransform: 'uppercase'`, `letterSpacing: 0.5`.
- **Copy Budget Rule for Dashboard Operators:** Keep `metadata.tag` values concise (**10–25 characters**) so the tag, discount pill (`-78%`), live `HH:MM:SS` countdown (or `Xd HH:MM:SS` via `promoBanner.daysShort`), and chevron fit cleanly on small screens (`360px` width) without excessive font shrinking.
- **Theme Tokens (`src/styles/themeColors.ts`):**
  - Dark Mode: `colors.promoCardGradient` (`['#1E1145', '#2D1B69', '#1A0B2E']`), `colors.promoCardBorder` (`rgba(250, 204, 21, 0.45)`), Pill/Timer `colors.promoAccent` (`#FACC15`), Pill Text `colors.promoAccentText` (`#241641`).
  - Light Mode: `colors.promoCardGradient` (`['#FFFFFF', '#F4F8FF', '#EAF2FF']`), `colors.promoCardBorder` (`rgba(37, 99, 235, 0.35)`), Pill/Timer `colors.promoAccent` (`#2563EB`), Pill Text `colors.promoAccentText` (`#FFFFFF`).
- **Timer Handling:** If `expiresAt === null` (manual toggle mode without `endDate`), countdown text hides gracefully while keeping the promo tag, discount pill, and chevron interactive.

### 4.2 Paywall Sheet (`PremiumSubscribeSheet`)

- **File:** `src/components/PremiumSubscribeSheet/PremiumSubscribeSheet.tsx`.
- Top badge on the yearly card dynamically invokes `resolvePromoTag(activePromo, intl)` + optional live `HH:MM:SS` (or `${days}${daysShort} HH:MM:SS` when $\ge 24$ hours remain, using `intl.formatMessage({ id: 'promoBanner.daysShort' })`).
- Monthly equivalent, `-X%` badge, direct 1-line CTA (`premiumSheets.getFullAccess`), and Apple Guideline 3.1.2 auto-renew disclaimer price swap dynamically to `activePromo.pkg`.

### 4.3 Starburst Badge (`PromoStarburstBadge`)

- **Files:** `src/components/PromoStarburstBadge/PromoStarburstBadge.tsx`, `src/components/PromoStarburstBadge/PromoStarburstBadge.styles.ts`.
- **Gradient Token:** `colors.starburstGradient` (`['#FF3B30', '#BE123C']`).
- **dasVerb Touchpoints (via `BaseDialog` `badge` prop):**
  1. `src/components/DailyQuizLimitModal/DailyQuizLimitModal.tsx` (daily free quiz quota exhausted).
  2. `src/components/OfflineLimitModal/OfflineLimitModal.tsx` (offline quiz access blocked for free users).
- Displays `resolvePromoSaleBadge(promo, intl)` above `-${discount}%`.
- Explicitly clears stale promo state back to `getActivePromoFallback()` when `getMappedPackages()` returns `activePromo: null` (e.g., when a remote campaign expires or is disabled remotely).

---

## 5. Monetization, Neutral 2-SKU Architecture & Google Play Console / App Store Connect Organization

### 5.1 Entitlement Guard & RevenueCat Offering Rules

- **Feature Flag Guard (`src/config/features.js` / `src/services/featuresService.ts`):** RevenueCat initialization, paywalls, and promos run only when `ENABLE_PREMIUM` is `true`.
- **Entitlement Guard:** `PREMIUM_ENTITLEMENT = 'premium'`. When `isPremiumEnabled()` is `true`, `PromoCountdownCard` returns `null` immediately and no promotional overlays or ads are shown.
- **Keep Base Current Offering Untouched:** `default` / `premium` MUST remain `Current` in RevenueCat (`is_current: true`) so standard users and pricing baselines continue resolving reliably. Promotional offerings stay `is_current: false` and attach only `$rc_annual` (`PACKAGE_TYPE.ANNUAL`).

### 5.2 Existing Store Catalog in `dasVerb` (`com.yarm.apps.dasverb`)

Before introducing the neutral promotional SKUs, note how **dasVerb** structures its base subscriptions across both stores (different from `derArtikel`'s single `premium_v1` Android subscription):

- **Bundle ID / Android Package:** `com.yarm.apps.dasverb`
- **App Store Connect Subscription Group:** ID `22354472`
- **RevenueCat Offering Fallback & Entitlement:** `offerings.current` (fallback `offerings.all.premium`), Entitlement `'premium'`

| Period | iOS Product ID (`subscriptionGroup 22354472`) | Android Product ID (`<subscriptionId>:<basePlanId>`) | Notes |
| :--- | :--- | :--- | :--- |
| **1 Month** | `dasverb_premium_monthly` | `dasverb_premium_monthly:dasverb-premium-monthly` | Used for annualized baseline (`monthlyPrice * 12`) |
| **3 Months** | `dasverb_premium_3months` | `dasverb_premium_3months:dasverb-premium-3months` | Standard multi-month plan |
| **6 Months** | `dasverb_premium_6months` | `dasverb_premium_6months:dasverb-premium-6months` | Standard half-year plan (`MappedPackages.sixMonth`) |
| **1 Year (Base)** | `dasverb_premium_year` (ASC ID `6824538028`) | `dasverb_premium_yearly:dasverb-premium-yearly` | Base annual (`€24.99/yr` Tier 1, `$19.99/yr` Tier 2, **3-day free trial**) |

### 5.3 Neutral 2-SKU Promotional Catalog for `dasVerb`

Creating a brand-new App Store / Google Play SKU per holiday pollutes store catalogs and requires per-SKU App Store binary attachment + 175-country pricing uploads. Conversely, reusing `welcome` or `black_friday` SKU identifiers for Spring/New Year campaigns causes confusing product names in App Store Connect, Google Play Console, and RevenueCat Product-level financial reports.

**Target Neutral Promotional SKU Mapping for `dasVerb`:**

| Role | Tier 1 (EUR / USD) | Tier 2 (USD Equiv.) | Discount Badge (vs `€59.88`) | iOS Product ID (`Group 22354472`) | Android Product ID (`<subId>:<basePlanId>`) | Assigned Campaigns |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Standard Promo Tier** | `€16.99/yr` *(from `1 год Welcome`)* | `$13.49/yr` *(€11.99–€12.12)* | **`-72%`** *(-32% vs base annual)* | `dasverb_premium_promo_standard` | `dasverb_premium_promo_standard:dasverb-premium-promo-standard` *(Base Plan `dasverb-premium-promo-standard`)* | Welcome (`premium_welcome`), Spring (`promo_spring_sale`), Summer (`promo_summer_sale`), German Unity Day (`promo_german_unity`), Flash Sales |
| **Max Promo Tier** | `€12.99/yr` *(from `1 год Black Friday`)* | `$9.99/yr` *(€8.98–€8.99)* | **`-78%`** *(-48% vs base annual)* | `dasverb_premium_promo_max` | `dasverb_premium_promo_max:dasverb-premium-promo-max` *(Base Plan `dasverb-premium-promo-max`)* | New Year (`promo_new_year`), Black Friday (`premium_black_friday`), Peak Events |

### 5.4 Store Organization Rationale (Google Play Console vs App Store Connect)

#### Google Play Console — Separate Subscriptions per Promo Tier (Consistent with Existing `dasVerb` Catalog)

To preserve **100% structural consistency** with `dasVerb`'s existing per-tier Google Play Subscriptions (`dasverb_premium_monthly`, `dasverb_premium_3months`, `dasverb_premium_6months`, `dasverb_premium_yearly`) and 1:1 naming symmetry with iOS, each promotional tier is provisioned as its own top-level Subscription containing one auto-renewing Base Plan:

1. **Subscription `dasverb_premium_promo_standard`:**
   - Base Plan: `dasverb-premium-promo-standard` (`P1Y`, auto-renewing, no free trial / no introductory offer).
   - RevenueCat Product ID: `dasverb_premium_promo_standard:dasverb-premium-promo-standard`.
2. **Subscription `dasverb_premium_promo_max`:**
   - Base Plan: `dasverb-premium-promo-max` (`P1Y`, auto-renewing, no free trial / no introductory offer).
   - RevenueCat Product ID: `dasverb_premium_promo_max:dasverb-premium-promo-max`.

- **Advantages:**
  - **100% Catalog Uniformity & iOS Symmetry:** Every pricing tier in `dasVerb` follows the exact `1 tier = 1 subscription + 1 base plan` pattern, with identical top-level IDs (`dasverb_premium_promo_standard` / `dasverb_premium_promo_max`) across Google Play Console and App Store Connect.
  - **Strict Isolation from Base Annual:** Provisioning and updating promo subscriptions never modifies `dasverb_premium_yearly` or its live `dasverb-premium-yearly` base plan / 3-day free trial offer.
  - **Neutral Customer-Facing Metadata:** Localized `listings[]` (title, description, benefits) are cloned verbatim from `dasverb_premium_yearly` (`"das Verb: 1 Year Premium"` / neutral tier text), guaranteeing zero holiday strings ever leak into Google Play receipts or subscription management screens.
  - **No New App Review Required:** Base plans activated via Google Play Console / Play Developer API become `ACTIVE` and purchasable immediately without uploading a new `.aab`.

#### App Store Connect — Standalone Annual Subscriptions Inside Group `22354472`

Unlike Google Play Base Plans, Apple App Store Connect Promotional Offers can only be redeemed by *existing/lapsed* subscribers (not brand-new users) and require cryptographic server signatures, while Introductory Offers cannot apply two different non-trial base prices cleanly for arbitrary seasonal windows. Therefore, each promotional price tier is a separate auto-renewable `ONE_YEAR` subscription inside the **existing Subscription Group (`22354472`)**:

- **Subscription Group (`22354472`):** Holds `dasverb_premium_monthly`, `dasverb_premium_3months`, `dasverb_premium_6months`, `dasverb_premium_year`, plus:
  1. `dasverb_premium_promo_standard` (`subscriptionPeriod: "ONE_YEAR"`, no intro free trial)
  2. `dasverb_premium_promo_max` (`subscriptionPeriod: "ONE_YEAR"`, no intro free trial)
- **Advantages:**
  - **Mutual Exclusivity:** Keeping all 6 subscriptions in group `22354472` enforces Apple's single-active-subscription guarantee and prevents double billing; set distinct descending/ascending `groupLevel` rankings aligned with tier hierarchy (e.g., level `1` for `dasverb_premium_year`, level `2` for `dasverb_premium_promo_standard`, level `3` for `dasverb_premium_promo_max`, matching group order policy).
  - **No Holiday Names in Public Titles:** Use the exact 28-locale strings already defined in `fastlane/Fastfile` (`sync_yearly_subscription_localizations`, lines `470–499`, e.g., `"en-US": "das Verb: 1 Year Premium"`, `"de-DE": "das Verb: 1 Jahr Premium"`, `"ru": "das Verb: Годовой Премиум"`) for **both** promo subscriptions. Customer receipts display `"das Verb: 1 Year Premium"` regardless of whether the user bought during Spring Sale or New Year.
  - **Internal Reference Names Only:** Differentiate them strictly in the internal App Store Connect `name` field (`"Premium Yearly (Promo Standard)"` / `"Premium Yearly (Promo Max)"`) which users never see.

#### RevenueCat Clean Attribution Without Per-Campaign SKUs

Because purchases always run through `Purchases.purchasePackage(pkg)`:

- **Product dimension** tracks revenue by store SKU tier (`dasverb_premium_promo_standard` vs `dasverb_premium_promo_max` on iOS; `dasverb_premium_promo_standard:dasverb-premium-promo-standard` vs `dasverb_premium_promo_max:dasverb-premium-promo-max` on Android).
- **Offering dimension** automatically tags every transaction with the exact RevenueCat Offering (`promo_new_year`, `promo_spring_sale`, `promo_german_unity`, `premium_black_friday`, etc.), enabling per-campaign conversion and LTV breakdown in RevenueCat Charts with zero SKU sprawl.

### 5.5 Pricing Source of Truth (`assets/prices_*.csv`)

All 175 App Store territories and 174 Google Play regions already include pre-computed localized price columns in `dasVerb`:

- **iOS CSV (`assets/prices_app_store_ios.csv`):**
  - `1 год Welcome` $\rightarrow$ price matrix for **`dasverb_premium_promo_standard`**
  - `1 год Black Friday` $\rightarrow$ price matrix for **`dasverb_premium_promo_max`**
- **Android CSV (`assets/prices_google_play.csv`):**
  - `1 год Welcome` $\rightarrow$ regional prices (`regionalConfigs[]`) for **`dasverb_premium_promo_standard`** (`dasverb-premium-promo-standard`)
  - `1 год Black Friday` $\rightarrow$ regional prices (`regionalConfigs[]`) for **`dasverb_premium_promo_max`** (`dasverb-premium-promo-max`)

### 5.6 Idempotent Store & RevenueCat v2 API Provisioning Playbook

When provisioning the 2 neutral promo SKUs and RevenueCat offerings for `com.yarm.apps.dasverb`, automate all 3 platforms idempotently and follow these verified API constraints:

1. **Google Play Developer API v3 (`androidpublisher.googleapis.com`):**
   - Fetch `dasverb_premium_yearly` via `GET /androidpublisher/v3/applications/com.yarm.apps.dasverb/subscriptions/dasverb_premium_yearly` as the canonical template for neutral `listings[]`, `taxAndComplianceSettings`, and base plan structure (leaving `dasverb_premium_yearly` untouched).
   - **Critical Pitfall (`regionsVersion.version`):** Do **not** hardcode outdated region versions like `2022/02`. Query `POST .../monetization:convertRegionPrices` first to read the current `regionVersion.version`, and map any currency mismatches against Google Play's returned currency per region.
   - Create (or update idempotently) two separate top-level subscriptions via `POST /androidpublisher/v3/applications/com.yarm.apps.dasverb/subscriptions?productId=dasverb_premium_promo_standard&regionsVersion.version=...` and `POST .../subscriptions?productId=dasverb_premium_promo_max&regionsVersion.version=...`:
     - Clone neutral `listings[]` and `taxAndComplianceSettings` from `dasverb_premium_yearly` (zero holiday keywords in public titles/descriptions).
     - Attach a single auto-renewing `P1Y` base plan per subscription (`dasverb-premium-promo-standard` / `dasverb-premium-promo-max`), omit read-only `state`, omit trial offers, and populate `regionalConfigs[]` from `assets/prices_google_play.csv`.
   - New base plans start as `DRAFT`/`INACTIVE`; immediately call `POST .../subscriptions/dasverb_premium_promo_standard/basePlans/dasverb-premium-promo-standard:activate` and `POST .../subscriptions/dasverb_premium_promo_max/basePlans/dasverb-premium-promo-max:activate` with `{}` so both go `ACTIVE` across all regions immediately.

2. **App Store Connect API v1 (`api.appstoreconnect.apple.com`):**
   - Inspect existing subscriptions under Group `22354472` via `GET /v1/subscriptionGroups/22354472/subscriptions` (using existing Fastlane ASC token pattern from `fastlane/Fastfile`).
   - Create `dasverb_premium_promo_standard` and `dasverb_premium_promo_max` via `POST /v1/subscriptions` linked to `subscriptionGroups` ID `22354472` (`subscriptionPeriod: "ONE_YEAR"`, unique `groupLevel`).
   - Populate all 28 customer-facing `subscriptionLocalizations` via `POST /v1/subscriptionLocalizations` reusing the neutral localization map in `fastlane/Fastfile` (`sync_yearly_subscription_localizations`) — verify zero campaign keywords (`"Black Friday"`, `"Welcome"`, `"New Year"`) appear in `name` or `description`.
   - Configure availability across all 175 territories via `POST /v1/subscriptionAvailabilities` (`availableInNewTerritories: true`).
   - Resolve target `subscriptionPricePoint` IDs against `GET /v1/subscriptions/{newSubId}/pricePoints?filter[territory]=...&include=territory` matching `assets/prices_app_store_ios.csv` (`1 год Welcome` / `1 год Black Friday`), verify `DEU` (`€16.99` / `€12.99`) and `USA` customer prices, and submit all 175 initial prices via `PATCH /v1/subscriptions/{newSubId}` with inline `included` `subscriptionPrices`.
   - Upload and commit a paywall screenshot via `subscriptionAppStoreReviewScreenshots` (`POST` $\rightarrow$ chunked `PUT` slices $\rightarrow$ `PATCH uploaded: true` with MD5 `sourceFileChecksum`) so state transitions from `MISSING_METADATA` to `READY_TO_SUBMIT`.
   - **Manual App Store Release Step:** Attach `dasverb_premium_promo_standard` and `dasverb_premium_promo_max` in App Store Connect under the next `com.yarm.apps.dasverb` binary version's *In-App Purchases and Subscriptions* section before submitting for App Review (`READY_TO_SUBMIT` works in Sandbox immediately and transitions to `APPROVED` on binary review).

3. **RevenueCat REST API v2 (`api.revenuecat.com/v2`):**
   - **Required Secret Key Permissions:** Ensure the v2 Secret API key has `read_write` permissions for `project_configuration:products`, `entitlements`, `offerings`, and `packages` (read-only keys fail with `403 authorization_error`).
   - Register all 4 promo store products (`POST /v2/projects/{pid}/products`) for `dasVerb`'s iOS and Android RevenueCat Apps:
     - iOS: `dasverb_premium_promo_standard`, `dasverb_premium_promo_max`
     - Android: `dasverb_premium_promo_standard:dasverb-premium-promo-standard`, `dasverb_premium_promo_max:dasverb-premium-promo-max`
   - Attach all 4 products to the `premium` entitlement (`POST /v2/projects/{pid}/entitlements/{entId}/actions/attach_products`).
   - Create each promo Offering (`POST /v2/projects/{pid}/offerings`, `is_current: false`) with its localized `metadata` (`premium_welcome`, `premium_black_friday`, `promo_new_year`, `promo_spring_sale`, `promo_summer_sale`, `promo_german_unity`). Keep `default` / `premium` untouched as `is_current: true`.
   - **Critical Pitfall (`position >= 1`):** When creating `$rc_annual` via `POST /v2/projects/{pid}/offerings/{offId}/packages`, `position` MUST be `>= 1` (`0` fails with `400 parameter_error`).
   - Attach platform SKUs to `$rc_annual` via `POST /v2/projects/{pid}/packages/{pkgId}/actions/attach_products` using `eligibility_criteria: "all"` for iOS (`dasverb_premium_promo_*`) and `eligibility_criteria: "google_sdk_ge_6"` for Google Play Billing Library 6+ base plans (`dasverb_premium_promo_standard:dasverb-premium-promo-standard` / `dasverb_premium_promo_max:dasverb-premium-promo-max`).

---

## 6. Notifications & Automation Pipeline

- `purchasePackage()` in `src/services/revenueCatService.ts` inspects `pkg.product?.introPrice`. Because `dasverb_premium_promo_standard` / `dasverb_premium_promo_max` (iOS) and `dasverb_premium_promo_standard:dasverb-premium-promo-standard` / `dasverb_premium_promo_max:dasverb-premium-promo-max` (Android) carry no free trial (`introPrice == null` or `price > 0`), `scheduleTrialReminder()` is **suppressed automatically** for all dynamic remote promo purchases.

---

## 7. Analytics & Observability

All promo funnel events flow through `trackEvent()` (`src/services/analyticsService.ts`) and typed parameter interfaces in `src/types/analytics.types.ts` (backing Firebase Analytics and PostHog):

| Event Name                     | Trigger                                | Key Parameters (`src/types/analytics.types.ts`)                                                  |
| :----------------------------- | :------------------------------------- | :----------------------------------------------------------------------------------------------- |
| `promo_countdown_card_clicked` | Tap `PromoCountdownCard`               | `promo_type` (`string`), `offering_id?` (`string`), `discount_percent` (`number`)                |
| `paywall_sheet_shown`          | Open `PremiumSubscribeSheet`           | `source?`, `has_trial?`, `promo_type?` (`string`), `offering_id?` (`string`), `is_promo_active?` |
| `paywall_purchase_started`     | Tap purchase CTA                       | `plan_id`, `source?`, `promo_type?` (`string`), `offering_id?` (`string`)                        |
| `paywall_purchase_success`     | Successful transaction                 | `plan_id`, `source?`, `promo_type?` (`string`), `offering_id?` (`string`)                        |

> **Type Update Required on Implementation:** Widen `PromoCountdownCardClickedParams.promo_type` from `'welcome' | 'black_friday'` to `string` and add optional `offering_id?: string` so newly launched RevenueCat campaigns (`promo_new_year`, `promo_spring_sale`, etc.) type-check cleanly without client releases.

---

## 8. Localization Dictionary

### 8.1 Two-Layer Strategy

1. **Primary (Remote):** `metadata.tag` (and optional `metadata.saleBadge`) supplied inside the RevenueCat offering metadata JSON. Covers any new campaign name in all app languages without a release.
2. **Fallback (Client Built-in `promoBanner`):** Maintained in `src/translations/*.json` for offline pre-load states and legacy offerings without `metadata.tag`:
   - `promoBanner.welcomeTag` (e.g., `DAY 1 OFFER` / `АКЦИЯ "1-Й ДЕНЬ"`)
   - `promoBanner.blackFridayTag` (`BLACK FRIDAY`)
   - `promoBanner.saleBadge` (e.g., `SALE` / `АКЦИЯ`)
   - `promoBanner.daysShort` (e.g., `d` / `д` — used in `formatCountdownHHMMSS(remainingMs, daysShortLabel)`)

### 8.2 Supported App Locale Keys (22 Languages)

`ar`, `cs`, `de`, `el`, `en`, `es`, `fa`, `fr`, `hr`, `hu`, `id`, `it`, `nl`, `pl`, `pt`, `ro`, `ru`, `sk`, `sl`, `tr`, `uk`, `vi`.

Only unique non-English translations need to be added to `metadata.tag`; omitting any locale automatically falls back to `en` (or full 22-key dictionaries may be pasted using Templates A–F).

---

## 9. QA, 4-Level Verification Protocol & Automated Test Matrix

### 9.1 Debug Screen Controls (`src/screens/DebugScreen/DebugScreen.tsx` $\rightarrow$ `Paywalls & Promos`)

1. `Trigger Welcome Promo (24h)`: Clears Black Friday & Custom Promo simulators, activates Welcome (`priority: 2`).
2. `Toggle Black Friday Promo (-78%)`: Toggles Black Friday simulator (`priority: 3`, overrides Welcome).
3. `Toggle Custom Remote Promo (Localized)`: Toggles localized New Year promo simulator (`priority: 4`, overrides both Welcome & Black Friday; verify `NEW YEAR SALE` in EN, `NEUJAHRS-AKTION` in DE, `НОВОГОДНЯЯ АКЦИЯ` in RU, `НОВОРІЧНА АКЦІЯ` in UK, etc.).
4. `Reset All Promo Timers`: Clears all promo states & simulators (`resetPromoState()`).

### 9.2 Four-Level End-to-End Verification Protocol

1. **Level 1 — Local Debug Simulator (No RevenueCat Edits):**
   - Enable `Toggle Custom Remote Promo (Localized)`, verify `PracticeScreen` banner shows `NEW YEAR SALE`, `-78%`, and live timer.
   - Switch app language (`EN` $\rightarrow$ `DE` $\rightarrow$ `RU` $\rightarrow$ `UK` $\rightarrow$ `AR`) and confirm dynamic label updates on both `PromoCountdownCard` and `PremiumSubscribeSheet`.
   - Activate `Welcome Promo` (`priority: 2`) underneath Custom Promo (`priority: 4`) $\rightarrow$ confirm Custom Promo stays on top; disable Custom Promo $\rightarrow$ confirm immediate switch to Welcome; hit `Reset All Promo Timers` $\rightarrow$ confirm banner and `PromoStarburstBadge` disappear cleanly across `DailyQuizLimitModal` and `OfflineLimitModal`.
2. **Level 2 — Safe Live RevenueCat End-to-End Check:**
   - Temporarily shift a campaign's `startDate` to today (or create a temporary `promo_qa_test` offering with `isPromo: true`, `enabled: true`, `priority: 10`). Legacy `dasVerb` production binaries ignore `isPromo: true` offerings completely, making live testing zero-risk.
   - Reset local promo timers, ensure non-premium state, relaunch the dev/TestFlight/Internal build, and verify real store pricing (`€12.99` / `€16.99` localized to store currency), direct purchase CTA (no 3-day trial), and remote `metadata.tag`.
   - Flip `enabled: false` remotely $\rightarrow$ relaunch $\rightarrow$ confirm promo UI & starburst badge completely unmount. Restore original `startDate` (or delete `promo_qa_test`).
3. **Level 3 — Sandbox (iOS) & License Tester (Android) Purchase Verification:**
   - Execute a test purchase on Android Internal Testing (`ACTIVE` base plan under `dasverb_premium_promo_standard` / `dasverb_premium_promo_max`) and iOS Sandbox (`READY_TO_SUBMIT` / `APPROVED` subscription in group `22354472`).
   - Confirm native Apple/Google payment sheet displays neutral subscription name (`"das Verb: 1 Year Premium"` — zero `"Black Friday"` / `"Welcome"` text), correct discounted yearly price, and **zero free trial**.
   - Confirm `'premium'` entitlement unlocks immediately, promo banner disappears, no trial-ending local notification is scheduled, and **RevenueCat Dashboard $\rightarrow$ Customers** records the exact **Offering** (`promo_new_year` / `promo_qa_test`) and **Product** (`dasverb_premium_promo_max` / `dasverb_premium_promo_standard` on iOS; `dasverb_premium_promo_max:dasverb-premium-promo-max` / `dasverb_premium_promo_standard:dasverb-premium-promo-standard` on Android).
4. **Level 4 — Automated Parser Unit Tests:**
   - Run `yarn test src/utils/__tests__/promoMetadataParser.test.ts` (Jest) covering every item in §9.3.

### 9.3 Automated Parser & Cross-Project Verification Checklist

- [ ] **Kill Switch (`enabled: false`):** Returns `{ active: false, expiresAt: null }` even when `nowMs` is strictly inside `[startDate, endDate]`.
- [ ] **Manual Toggle (`enabled: true`, no dates):** Returns `{ active: true, expiresAt: null }`; UI hides countdown timer.
- [ ] **Malformed Date Fail-Closed (`startDate: "invalid"`, `enabled: true`):** Returns `{ active: false, expiresAt: null }` (never enables promo by accident).
- [ ] **Invalid Calendar Day Fail-Closed (`2026-02-29`):** Non-leap Feb 29 rejected strictly instead of overflowing into March.
- [ ] **Fixed ISO Window:** Strictly active inside `[startDate, endDate]`, inactive before `startDate` and after `endDate`.
- [ ] **ISO + `recurringYearly: true`:** `"2026-11-20T00:00:00Z"` .. `"2026-12-02T23:59:59Z"` activates cleanly in November 2027, 2028, 2030 and expires on Dec 2 of that year.
- [ ] **Yearless `MM-DD` & `MM-DDTHH:mm:ssZ`:** Date-only `"11-20"` .. `"12-02"` normalizes start to `00:00:00.000Z` and end to `23:59:59.999Z`.
- [ ] **Cross-Year Wrap-Around (`12-26T00:00:00Z` .. `01-07T23:59:59Z`):**
  - Inactive on `Dec 25`
  - Active on `Dec 28` of year $Y$ with `expiresAt = Jan 07` of $Y+1$
  - Active on `Jan 02` of year $Y+1$ with `expiresAt = Jan 07` of $Y+1$
  - Inactive on `Jan 08` of year $Y+1$
- [ ] **Leap-Year Clamping (`02-28` .. `02-29`):** Projects to `Feb 28` in non-leap year (`2027`) and `Feb 29` in leap year (`2028`).
- [ ] **Locale Resolution:** Exact match $\rightarrow$ base language (`ru-RU` $\rightarrow$ `ru`) $\rightarrow$ `en` $\rightarrow$ first non-empty key $\rightarrow$ `null`.
- [ ] **Priority Competition:** Remote promo with `priority: 4` overrides Welcome (`priority: 2`) and Black Friday (`priority: 3`); tie priorities favor higher `discountPercent`.
- [ ] **Stale Starburst Cleanup:** Switching from active remote promo to inactive clears `PromoStarburstBadge` across `DailyQuizLimitModal` and `OfflineLimitModal` without requiring app restart.
