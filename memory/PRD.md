# Strivon - Product Requirements

**Type**: Modern fitness mobile app (Expo React Native + FastAPI + MongoDB)
**Audience**: Males & females, all fitness levels
**Languages**: Arabic & English (RTL/LTR), default = device language

## Core Features Implemented
- Email/password JWT auth + onboarding (gender + fitness level)
- Daily step counter (Pedometer via expo-sensors) with auto-reset at midnight, manual fallback +100/+500/+1000
- 10 seeded home workouts (5 male + 5 female × 3 difficulty levels)
- Workout player: timed exercises + rest periods + pulsing animation + bilingual instructions
- **AI exercise images** generated via Gemini Imagen 3 (cached per exercise in MongoDB)
- Daily challenges (steps / workout / calories) with XP rewards & double-claim prevention
- 9 achievements auto-granted on milestones (first workout, streaks, level-ups)
- Level system: Beginner L1-5 (0-499 XP) → Intermediate L6-15 (500-1999) → Advanced L16+ (2000+)
- Calories tracker (workout + steps based)
- Daily/weekly/monthly step statistics with bar chart
- Daily motivational quote on home (bilingual, deterministic by day)
- Daily morning notification at 8 AM (local, expo-notifications)
- Bilingual UI with AR/EN toggle in profile

## Subscription Model (Premium)
- **Free**: 1 workout/day, basic features
- **Premium Monthly**: $4.99/mo — Unlimited workouts, AI images, advanced levels
- **Premium Yearly**: $39.99/yr (save ~33%) — All Premium features
- Demo activation endpoint included. Real payments: Stripe / App Store IAP / Google Play Billing (post-publish)

## iOS/Android Configuration (app.json)
- Bundle ID: `com.fitquest.app`
- iOS permissions: Motion (steps), Camera/Photos (progress), Background fetch
- Android permissions: ACTIVITY_RECOGNITION, RECEIVE_BOOT_COMPLETED, VIBRATE
- Dark mode by default
- Splash + adaptive icon configured

## API Endpoints
- `POST /api/auth/register|login`, `GET /api/auth/me`, `PUT /api/profile`
- `GET /api/workouts` (filter by gender/level), `GET /api/workouts/{id}`, `POST /api/workouts/complete`
- `POST /api/steps/log`, `GET /api/steps/stats|history`
- `GET /api/challenges/daily`, `POST /api/challenges/complete`
- `GET /api/achievements`, `GET /api/stats/today`
- `POST /api/exercises/{id}/image` (AI generation, cached)
- `GET /api/motivation/daily`
- `GET /api/subscription/plans|me`, `POST /api/subscription/activate`

## Tech Stack
- Frontend: Expo SDK 54, expo-router, expo-sensors, expo-notifications, AsyncStorage
- Backend: FastAPI, Motor (async Mongo), PyJWT, bcrypt, emergentintegrations (Gemini Imagen)
- Theme: Performance Pro dark (#0A0A0A bg, #007AFF blue, #FF3B30 red accents)
