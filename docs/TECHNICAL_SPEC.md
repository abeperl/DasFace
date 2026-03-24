# DasFace — Technical Specification
## Gedolim & Rabbeim Recognition Academy

**Version:** 1.0  
**Date:** March 23, 2026  
**Author:** App Launcher Agent  

---

## 1. Executive Summary

DasFace is a cross-platform mobile application that teaches users to recognize Gedolim, Roshei Yeshiva, Admorim, and historical Jewish figures through gamified flashcard-style quizzes. The app targets children ages 7-16 in yeshiva settings, with secondary markets in educators and adult learners.

---

## 2. Technical Architecture

### 2.1 Platform & Framework

| Component | Technology | Rationale |
|-----------|------------|-----------|
| **Framework** | React Native (Expo) | Cross-platform, rapid development, large ecosystem |
| **Language** | TypeScript | Type safety, better maintainability |
| **State Management** | Zustand | Lightweight, minimal boilerplate |
| **Navigation** | React Navigation v7 | Industry standard, deep linking support |
| **Offline DB** | WatermelonDB + SQLite | High-performance offline-first, lazy loading |
| **Backend** | Supabase | Auth, Postgres, real-time for classroom features |
| **IAP** | RevenueCat | Cross-platform subscription/IAP management |
| **Analytics** | PostHog (self-hosted option) | Privacy-first, no Google dependencies |

### 2.2 System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                      MOBILE CLIENT                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   UI Layer  │  │ Game Logic  │  │  Local SQLite DB    │ │
│  │  (React +   │◄─┤ (Quiz Engine│◄─┤  (WatermelonDB)     │ │
│  │   Zustand)  │  │  + Scoring) │  │  - Gedolim data     │ │
│  └─────────────┘  └─────────────┘  │  - User progress    │ │
│                                     │  - Downloaded packs │ │
│                                     └─────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ Sync (when online)
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      SUPABASE BACKEND                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │    Auth     │  │  Postgres   │  │    Storage          │ │
│  │  (Email +   │  │  - Users    │  │  - Photo CDN        │ │
│  │  Anonymous) │  │  - Classes  │  │  - Pack bundles     │ │
│  └─────────────┘  │  - Progress │  └─────────────────────┘ │
│                   │  - Licenses │                          │
│                   └─────────────┘                          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    REVENUECAT (IAP)                          │
│           Manages subscriptions & pack purchases             │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Data Models

### 3.1 Gedolim Entity

```typescript
interface Gadol {
  id: string;                    // UUID
  nameHebrew: string;            // שם בעברית
  nameYiddish?: string;          // נאמען אויף אידיש
  nameEnglish: string;           // English transliteration
  title?: string;                // e.g., "Rav", "Admor", "Gaon"
  
  // Biographical
  birthYear?: number;            // Hebrew year
  deathYear?: number;            // Hebrew year (null if living)
  birthPlace?: string;
  primaryAffiliation: string;    // Yeshiva, Chassidus, or Kehilla
  
  // Content
  photoUrl: string;              // Local path after download
  photoCredit?: string;          // Attribution if required
  category: GadolCategory;
  region: GadolRegion;
  era: GadolEra;
  
  // Educational content
  famousSefarim?: string[];
  notableQuotes?: Quote[];
  briefBio: LocalizedString;     // 2-3 sentences
  
  // Quiz metadata
  difficulty: 1 | 2 | 3;         // 1=easy, 3=hard
  packId: string;                // Which content pack
  confusableWith?: string[];     // IDs of similar-looking Gedolim
}

type GadolCategory = 
  | 'rosh_yeshiva'
  | 'admor'
  | 'posek'
  | 'mekubal'
  | 'rishon'
  | 'acharon'
  | 'tanna'
  | 'amora';

type GadolRegion = 
  | 'litvish'
  | 'chassidish'
  | 'sephardi'
  | 'yekke'
  | 'american'
  | 'israeli'
  | 'mixed';

type GadolEra =
  | 'contemporary'     // Living or passed after 2000
  | 'previous_gen'     // 1950-2000
  | 'pre_war'          // 1900-1945
  | 'historical';      // Before 1900

interface LocalizedString {
  he: string;
  yi?: string;
  en: string;
}

interface Quote {
  text: LocalizedString;
  source?: string;
}
```

### 3.2 Content Pack Entity

```typescript
interface ContentPack {
  id: string;
  name: LocalizedString;
  description: LocalizedString;
  
  // Content
  gedolimIds: string[];          // References to Gadol entities
  gedolimCount: number;
  coverImageUrl: string;
  
  // Availability
  isFree: boolean;
  price?: number;                // In cents (USD)
  revenueCatProductId?: string;
  
  // Sponsorship
  sponsor?: {
    name: string;
    logo?: string;
    dedication?: LocalizedString;
  };
  
  // Metadata
  version: number;
  releaseDate: string;
  minAppVersion: string;
}
```

### 3.3 User Progress Entity

```typescript
interface UserProgress {
  odolId: string;
  
  // Learning stats
  timesSeen: number;
  timesCorrect: number;
  timesIncorrect: number;
  lastSeen: Date;
  
  // Spaced repetition
  easeFactor: number;            // SM-2 algorithm
  interval: number;              // Days until next review
  nextReviewDate: Date;
  
  // Mastery
  masteryLevel: 'new' | 'learning' | 'reviewing' | 'mastered';
}

interface UserStats {
  totalQuizzesTaken: number;
  totalCorrect: number;
  currentStreak: number;         // Days in a row
  longestStreak: number;
  gedolimMastered: number;
  packsCompleted: string[];
  totalTimeSpent: number;        // Seconds
}
```

### 3.4 Classroom Entity (B2B Feature)

```typescript
interface Classroom {
  id: string;
  name: string;
  teacherId: string;
  institutionId?: string;
  
  // Settings
  joinCode: string;              // 6-char alphanumeric
  isActive: boolean;
  allowedPacks: string[];
  
  // Leaderboard settings
  leaderboardEnabled: boolean;
  leaderboardResetFrequency: 'daily' | 'weekly' | 'monthly' | 'never';
  showRealNames: boolean;        // vs. anonymous "Student 1"
}

interface ClassroomMember {
  odayId: string;
  classroomId: string;
  userId: string;
  displayName: string;
  joinedAt: Date;
  
  // Aggregate stats for leaderboard
  weeklyScore: number;
  monthlyScore: number;
  allTimeScore: number;
}
```

---

## 4. Feature Specifications

### 4.1 Quiz Mode (Core Feature)

**Flow:**
1. User selects a pack or "Random Mix"
2. Quiz presents a photo full-screen
3. Four name options appear below (multiple choice)
4. User taps an answer
5. Immediate feedback (correct/incorrect animation)
6. If incorrect, show correct answer with brief bio
7. Next question or quiz summary

**Quiz Settings:**
- Question count: 5, 10, 20, or Endless
- Difficulty filter: Easy/Medium/Hard/All
- Category filter: By region, era, or category
- Timer mode: Optional (10s, 15s, 30s per question)

**Scoring:**
- Base: 100 points per correct answer
- Speed bonus: +50 if answered in <3s
- Streak bonus: +10 × current streak
- Perfect quiz bonus: +500

**Algorithm for Answer Choices:**
```typescript
function generateAnswerChoices(correctGadol: Gadol): Gadol[] {
  const choices = [correctGadol];
  
  // Prioritize confusable Gedolim (similar looking)
  const confusables = correctGadol.confusableWith
    ?.map(id => getGadol(id))
    .filter(g => g) || [];
  
  // Add confusables first
  choices.push(...confusables.slice(0, 2));
  
  // Fill remaining with same-category Gedolim
  while (choices.length < 4) {
    const sameCategoryGedolim = getGedolimByCategory(correctGadol.category)
      .filter(g => !choices.includes(g));
    choices.push(randomPick(sameCategoryGedolim));
  }
  
  return shuffle(choices);
}
```

### 4.2 Learn Mode

**Flow:**
1. User browses packs or Gedolim list
2. Taps a Gadol to view full profile card
3. Profile shows:
   - Large photo
   - Full name (all 3 languages)
   - Birth/death years
   - Affiliation
   - Brief bio (2-3 sentences)
   - Famous sefarim
   - Notable quote
4. User can swipe to next/previous Gadol
5. "Add to Favorites" option
6. "Practice This Gadol" button → starts mini quiz

**Audio Feature (Future):**
- Name pronunciation audio
- Quote audio in original language

### 4.3 Spaced Repetition System

Implements SM-2 algorithm for optimal review scheduling:

```typescript
function calculateNextReview(
  quality: 0 | 1 | 2 | 3 | 4 | 5,  // 0=complete fail, 5=perfect
  currentEF: number,
  currentInterval: number
): { newEF: number; newInterval: number } {
  
  // Update ease factor
  let newEF = currentEF + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  newEF = Math.max(1.3, newEF);  // Minimum EF
  
  // Calculate new interval
  let newInterval: number;
  if (quality < 3) {
    // Failed - reset
    newInterval = 1;
  } else if (currentInterval === 0) {
    newInterval = 1;
  } else if (currentInterval === 1) {
    newInterval = 6;
  } else {
    newInterval = Math.round(currentInterval * newEF);
  }
  
  return { newEF, newInterval };
}
```

### 4.4 Classroom Mode (B2B)

**Teacher Dashboard:**
- Create classroom with auto-generated join code
- Assign specific packs to class
- View class leaderboard
- View individual student progress
- Export progress reports (CSV)
- Set leaderboard reset schedule

**Student Experience:**
- Join classroom via code
- See class leaderboard (opt-in names)
- Compete on weekly rankings
- No direct messaging (safety)

### 4.5 Offline Mode

**Critical Requirement:** App must work fully offline after initial pack download.

**Implementation:**
- All Gedolim data stored in SQLite via WatermelonDB
- Photos downloaded and cached locally
- Progress synced to cloud when online
- Graceful handling of sync conflicts
- Background sync when app returns online

**Storage Estimates:**
- Per Gadol: ~50KB (photo) + ~2KB (metadata) = ~52KB
- Pack of 50 Gedolim: ~2.6MB
- Full app with 500 Gedolim: ~26MB

---

## 5. User Interface Design

### 5.1 Design System

**Colors:**
```scss
$primary: #1E3A5F;        // Deep blue (kavod/serious)
$secondary: #D4AF37;      // Gold accent
$success: #2E7D32;        // Correct answer
$error: #C62828;          // Wrong answer
$background: #F5F5F0;     // Warm off-white
$text-primary: #1A1A1A;
$text-secondary: #666666;
```

**Typography:**
- Hebrew/Yiddish: "Frank Ruhl Libre" or "David Libre"
- English: "Open Sans"
- All text sizes minimum 16sp for readability

**RTL Support:**
- Full RTL layout when Hebrew/Yiddish selected
- Mirrored navigation and swipe gestures

### 5.2 Key Screens

1. **Home Screen**
   - Daily streak counter
   - Quick quiz button
   - Continue where you left off
   - Pack showcase carousel

2. **Quiz Screen**
   - Full-screen photo (16:9 aspect)
   - 4 answer buttons
   - Progress indicator
   - Timer (if enabled)
   - Pause/exit button

3. **Results Screen**
   - Score with breakdown
   - Accuracy percentage
   - Streak information
   - "Review Mistakes" button
   - Share score option

4. **Learn Screen**
   - Pack grid view
   - Search/filter bar
   - Favorites section
   - Recent section

5. **Profile Card Screen**
   - Large photo
   - Tabbed info (Bio/Sefarim/Quotes)
   - Swipe navigation

6. **Store Screen**
   - Available packs grid
   - Owned packs section
   - Restore purchases button

7. **Classroom Screen** (if joined)
   - Leaderboard
   - Assigned packs
   - Weekly challenge

8. **Settings Screen**
   - Language selection
   - Sound on/off
   - Notification preferences
   - Offline mode indicator
   - Clear cache option

---

## 6. Monetization Implementation

### 6.1 RevenueCat Integration

**Products:**
| Product ID | Type | Price (USD) |
|------------|------|-------------|
| `pack_gedolei_hador_2024` | Non-consumable | Free |
| `pack_mir_roshei_yeshiva` | Non-consumable | $1.99 |
| `pack_satmar_dynasty` | Non-consumable | $2.49 |
| `pack_litvish_gedolim` | Non-consumable | $1.99 |
| `pack_chassidish_admorim` | Non-consumable | $2.49 |
| `pack_rishonim_acharonim` | Non-consumable | $2.99 |
| `pack_sephardi_chachamim` | Non-consumable | $1.99 |
| `bundle_all_packs` | Non-consumable | $9.99 |

### 6.2 School Licensing

**Implementation:**
- Custom Supabase table for institution licenses
- License key validation on app launch
- Bulk user provisioning via CSV upload
- Admin dashboard (web-based)

**License Tiers:**
| Tier | Users | Price/Year | Features |
|------|-------|------------|----------|
| Classroom | Up to 40 | $199 | 1 teacher, basic reports |
| School | Up to 200 | $399 | 5 teachers, advanced reports |
| District | Unlimited | $999 | Unlimited teachers, API access |

---

## 7. Security & Privacy

### 7.1 Data Privacy

**COPPA Compliance (Required for <13):**
- No personal data collection from minors
- Anonymous user IDs only
- No third-party analytics that tracks children
- Parental gate for account creation
- No advertising to children

**Data Stored:**
- Local: Quiz progress, downloaded content
- Cloud: Anonymous progress sync, classroom membership
- Never stored: Location, contacts, personal identifiers

### 7.2 Authentication

**Options:**
1. **Anonymous auth** (default) - Auto-generated ID, no signup
2. **Email auth** - For teachers/parents managing classroom
3. **Institution SSO** - For school district deployments (future)

### 7.3 Content Security

- All images served from Supabase Storage with signed URLs
- Content packs encrypted at rest
- License validation on each pack download
- Watermarking on downloaded images (optional)

---

## 8. Localization

### 8.1 Supported Languages

| Language | Code | Direction | Priority |
|----------|------|-----------|----------|
| Hebrew | he | RTL | P0 |
| English | en | LTR | P0 |
| Yiddish | yi | RTL | P1 |

### 8.2 Implementation

Using `react-i18next` with namespace separation:

```
/locales
  /he
    common.json
    quiz.json
    learn.json
    store.json
  /en
    common.json
    ...
  /yi
    common.json
    ...
```

**Gedolim Content:**
Each Gadol has localized fields (nameHebrew, nameYiddish, nameEnglish, briefBio) stored directly in the entity.

---

## 9. Testing Strategy

### 9.1 Unit Tests

- Quiz logic (answer generation, scoring)
- Spaced repetition algorithm
- Progress calculation
- Offline sync logic

**Framework:** Jest + React Native Testing Library

### 9.2 Integration Tests

- Pack download flow
- IAP purchase flow (sandbox)
- Classroom join flow
- Sync conflict resolution

**Framework:** Detox

### 9.3 E2E Tests

- Full quiz flow
- Purchase and unlock pack
- Teacher creates classroom, student joins
- Offline mode toggle and recovery

**Framework:** Maestro (simpler than Detox for E2E)

### 9.4 Manual Testing

- RTL layout verification
- Hebrew/Yiddish text rendering
- Low-end Android device performance
- Kosher phone compatibility (no internet features work)

---

## 10. DevOps & Deployment

### 10.1 CI/CD Pipeline

```yaml
# GitHub Actions workflow
name: Build & Deploy

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install dependencies
        run: npm ci
      - name: Run tests
        run: npm test
      - name: Type check
        run: npm run typecheck

  build-android:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Expo
        uses: expo/expo-github-action@v8
      - name: Build APK
        run: eas build --platform android --profile preview

  build-ios:
    needs: test
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Expo
        uses: expo/expo-github-action@v8
      - name: Build IPA
        run: eas build --platform ios --profile preview
```

### 10.2 Release Channels

| Channel | Purpose | Auto-deploy |
|---------|---------|-------------|
| development | Internal testing | On PR merge to develop |
| preview | Beta testers | On tag `v*-beta*` |
| production | Public release | On tag `v*` (manual approval) |

### 10.3 App Store Submission

**Google Play:**
- Target API level 34 (Android 14)
- Content rating: Everyone
- Category: Education
- In-app purchases: Digital content

**Apple App Store:**
- iOS 15.0 minimum
- Age rating: 4+
- Category: Education
- In-app purchases: Non-consumable

---

## 11. Development Timeline

### Phase 1: MVP (Weeks 1-6)
- [ ] Project setup (Expo + TypeScript)
- [ ] Core UI components
- [ ] Quiz engine
- [ ] Local SQLite database
- [ ] 1 free pack (50 Gedolim)
- [ ] Basic progress tracking
- [ ] Hebrew + English UI

### Phase 2: Monetization (Weeks 7-9)
- [ ] RevenueCat integration
- [ ] Pack download system
- [ ] Store screen
- [ ] 3 additional paid packs
- [ ] Restore purchases

### Phase 3: Classroom (Weeks 10-12)
- [ ] Supabase backend
- [ ] User authentication
- [ ] Classroom creation/join
- [ ] Leaderboard
- [ ] Teacher dashboard (basic)

### Phase 4: Polish (Weeks 13-14)
- [ ] Yiddish localization
- [ ] Spaced repetition
- [ ] Offline sync
- [ ] Performance optimization
- [ ] E2E testing

### Phase 5: Launch (Weeks 15-16)
- [ ] Beta testing
- [ ] App store submissions
- [ ] Marketing materials
- [ ] Haskama outreach

---

## 12. Content Pipeline

### 12.1 Gedolim Data Entry

**Required per Gadol:**
1. High-quality photo (min 800x800px)
2. Photo license/permission documentation
3. Names in 3 languages (verified spelling)
4. Birth/death years (Hebrew calendar)
5. Primary affiliation
6. 2-3 sentence bio
7. Difficulty rating
8. Category/region/era tags

**Workflow:**
1. Research & compile data
2. Obtain photo permissions
3. Enter into content CMS (Notion/Airtable)
4. Review by Talmid Chacham
5. Export to JSON
6. Bundle into pack

### 12.2 Photo Requirements

- Format: WebP (for size) with JPEG fallback
- Resolution: 800x800px minimum
- Aspect ratio: 4:5 preferred (portrait)
- File size: <100KB after compression
- Background: Clean, non-distracting
- Quality: Face clearly visible

---

## 13. Success Metrics

### 13.1 KPIs

| Metric | Target (6 months) |
|--------|-------------------|
| Downloads | 10,000 |
| DAU | 1,500 |
| DAU/MAU ratio | >25% |
| Avg session length | >5 min |
| Pack conversion rate | >8% |
| School licenses | 25 |
| App Store rating | >4.5 |
| Crash-free rate | >99.5% |

### 13.2 Analytics Events

```typescript
// Core events to track
analytics.track('quiz_started', { packId, difficulty, questionCount });
analytics.track('quiz_completed', { packId, score, accuracy, duration });
analytics.track('gadol_learned', { gadolId, timeSpent });
analytics.track('pack_purchased', { packId, price });
analytics.track('classroom_joined', { classroomId });
analytics.track('streak_achieved', { streakDays });
```

---

## 14. Risk Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Photo licensing issues | High | High | Start with public domain; get legal review |
| Content accuracy complaints | Medium | High | Talmid Chacham reviewer; clear correction process |
| Kosher phone store rejection | Medium | Medium | No ads, minimal permissions, offline-first |
| Low conversion rate | Medium | Medium | A/B test pricing; add more free content |
| Competition emerges | Low | Medium | First-mover advantage; focus on quality content |
| App store rejection | Low | High | Follow guidelines strictly; prepare appeals |

---

## 15. Future Roadmap

**v1.1:**
- Audio pronunciations
- Achievements/badges
- Social sharing

**v1.2:**
- Match game mode (photo + name pairs)
- Timed challenges
- Daily quiz notification

**v2.0:**
- Nashim Tzidkaniyos companion app
- Video snippets (shiurim clips)
- AR mode (identify Gadol from camera)

**v3.0:**
- White-label for individual kehillos
- API for third-party integrations
- Web version for classrooms

---

## Appendix A: Tech Stack Summary

```
Frontend:
├── React Native 0.76+
├── Expo SDK 52+
├── TypeScript 5.x
├── React Navigation 7
├── Zustand (state)
├── WatermelonDB (offline DB)
├── react-i18next (localization)
└── Reanimated 3 (animations)

Backend:
├── Supabase
│   ├── Auth
│   ├── PostgreSQL
│   ├── Storage
│   └── Edge Functions
└── RevenueCat (IAP)

DevOps:
├── GitHub Actions
├── EAS Build
├── Sentry (error tracking)
└── PostHog (analytics)
```

---

## Appendix B: File Structure

```
/dasface
├── /app                    # Expo Router screens
│   ├── (tabs)/
│   │   ├── index.tsx       # Home
│   │   ├── quiz.tsx        # Quiz tab
│   │   ├── learn.tsx       # Learn tab
│   │   └── profile.tsx     # Profile/settings
│   ├── /quiz/
│   │   ├── [packId].tsx    # Quiz screen
│   │   └── results.tsx     # Results screen
│   ├── /learn/
│   │   └── [gadolId].tsx   # Gadol profile
│   ├── /store/
│   │   └── index.tsx       # Store screen
│   └── /classroom/
│       ├── join.tsx
│       └── [classroomId].tsx
├── /components
│   ├── /ui                 # Shared UI components
│   ├── /quiz               # Quiz-specific components
│   └── /learn              # Learn-specific components
├── /lib
│   ├── db/                 # WatermelonDB models & schema
│   ├── api/                # Supabase client & queries
│   ├── store/              # Zustand stores
│   └── utils/              # Helpers
├── /locales                # i18n JSON files
├── /assets
│   ├── /images
│   └── /fonts
├── /content                # Gedolim JSON data
│   └── /packs
├── app.json
├── eas.json
└── package.json
```

---

**Document End**

*This specification is a living document. Update version number and date with each revision.*
