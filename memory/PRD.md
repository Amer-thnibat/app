# Strivon - Product Requirements

**Type**: Modern fitness mobile app (Expo React Native + FastAPI + MongoDB)
**Audience**: Males & females, all fitness levels
**Languages**: Arabic & English (RTL/LTR), default = device language

## Core Features
- Email/password JWT auth + onboarding (gender + fitness level)
- Daily step counter (Pedometer + manual fallback) with auto-reset at midnight
- 10 home workouts (5 male + 5 female × 3 difficulty levels)
- Workout player with timed exercises, rest periods, pulse animation
- AI exercise images via OpenAI gpt-image-1 (cached)
- 9 achievements + XP/Levels system (Beginner L1-5 → Intermediate L6-15 → Advanced L16+)
- 3 daily challenges with XP rewards
- Daily motivational quote + 8 AM local notification
- Bilingual AR/EN toggle

## AI Nutrition Tracking (NEW)
- Log food/drink by: **text input**, **camera/photo (AI vision)**, or **barcode scan**
- AI estimates: calories, protein, carbs, fat, sugar, caffeine
- Open Food Facts barcode lookup with AI fallback
- Smart daily summary: 6 macro cards (with goals from BMR/activity), AI suggestions
- Daily/weekly/monthly history
- Powered by **Gemini 2.5 Flash** (via Emergent LLM key — supports vision)

## Subscription Model
| Plan | Price | Benefits |
|---|---|---|
| Free | $0 | 1 workout/day, basic features |
| Premium Monthly | $4.99/mo | Unlimited workouts + AI images + advanced levels |
| Premium Yearly | $39.99/yr | All Premium features, save 33% |

Real payments: integrate Apple IAP / Google Play Billing or Stripe before publish.

## iOS/Android Configuration
- Bundle ID: `com.strivon.app`
- Permissions: Motion, Camera, Photos, Notifications, Activity Recognition
- Dark mode default, adaptive icons, splash screen

## API Endpoints
- Auth: register, login, me, profile
- Workouts: list, get, complete
- Steps: log, history, stats
- Challenges: daily, complete
- Achievements: list (auto-grant on milestones)
- Stats: today
- Exercises: image (AI gen, cached)
- Motivation: daily quote
- Subscription: plans, me, activate
- **Nutrition: log (text/image/barcode), today, history, delete**

## Tech Stack
- Frontend: Expo SDK 54, expo-router, expo-sensors, expo-notifications, expo-image-picker, AsyncStorage
- Backend: FastAPI, Motor, PyJWT, bcrypt, httpx, emergentintegrations (Gemini chat + vision, OpenAI image gen)
- Theme: Performance Pro dark
