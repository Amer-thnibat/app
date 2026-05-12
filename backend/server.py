from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import base64
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta, date
import bcrypt
import jwt
from emergentintegrations.llm.openai.image_generation import OpenAIImageGeneration
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
import httpx
import json as json_lib
import re

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'fitness-app-secret-change-prod-2026')
JWT_ALGO = 'HS256'
JWT_EXP_DAYS = 30
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

app = FastAPI(title="Strivon API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)


# ===== MODELS =====
class RegisterReq(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    name: Optional[str] = None

class LoginReq(BaseModel):
    email: EmailStr
    password: str

class ProfileUpdate(BaseModel):
    gender: Optional[str] = None  # 'male'|'female'
    fitness_level: Optional[str] = None  # 'beginner'|'intermediate'|'advanced'
    age: Optional[int] = None
    weight: Optional[float] = None
    height: Optional[float] = None
    daily_step_goal: Optional[int] = None
    language: Optional[str] = None  # 'ar'|'en'
    name: Optional[str] = None

class StepsLog(BaseModel):
    steps: int
    date: Optional[str] = None  # YYYY-MM-DD

class WorkoutComplete(BaseModel):
    workout_id: str
    duration_seconds: int
    calories: int

class ChallengeComplete(BaseModel):
    challenge_id: str

class NutritionLogReq(BaseModel):
    input_type: str  # 'text' | 'image' | 'barcode'
    text: Optional[str] = None
    image_base64: Optional[str] = None
    barcode: Optional[str] = None
    meal_type: Optional[str] = "snack"  # breakfast | lunch | dinner | snack
    serving_size: Optional[str] = None  # e.g., "1 cup", "100g"


# ===== HELPERS =====
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_pw(pw: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), h.encode())
    except Exception:
        return False

def make_token(uid: str) -> str:
    payload = {"sub": uid, "iat": datetime.now(timezone.utc),
               "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def current_user(creds: HTTPAuthorizationCredentials = Depends(security)):
    if not creds:
        raise HTTPException(401, "Not authenticated")
    try:
        data = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        uid = data.get("sub")
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def today_str():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")

def level_from_xp(xp: int) -> dict:
    # 0-499 Beginner L1-L5; 500-1999 Intermediate L6-L15; 2000+ Advanced L16+
    if xp < 500:
        tier = "beginner"
        lvl = min(5, xp // 100 + 1)
        next_xp = lvl * 100
    elif xp < 2000:
        tier = "intermediate"
        lvl = 6 + (xp - 500) // 150
        next_xp = 500 + (lvl - 5) * 150
    else:
        tier = "advanced"
        lvl = 16 + (xp - 2000) // 250
        next_xp = 2000 + (lvl - 15) * 250
    prev = 0
    if tier == "beginner": prev = (lvl - 1) * 100
    elif tier == "intermediate": prev = 500 + (lvl - 6) * 150
    else: prev = 2000 + (lvl - 16) * 250
    progress = (xp - prev) / max(1, next_xp - prev)
    return {"xp": xp, "level": lvl, "tier": tier, "next_xp": next_xp, "prev_xp": prev, "progress": round(progress, 3)}


# ===== AUTH =====
@api_router.post("/auth/register")
async def register(req: RegisterReq):
    existing = await db.users.find_one({"email": req.email.lower()})
    if existing:
        raise HTTPException(409, "Email already registered")
    uid = str(uuid.uuid4())
    user_doc = {
        "id": uid,
        "email": req.email.lower(),
        "password_hash": hash_pw(req.password),
        "name": req.name or req.email.split("@")[0],
        "gender": None,
        "fitness_level": None,
        "age": None, "weight": None, "height": None,
        "daily_step_goal": 8000,
        "language": "en",
        "xp": 0,
        "streak": 0,
        "last_active_date": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "onboarded": False,
    }
    await db.users.insert_one(user_doc)
    return {"token": make_token(uid), "user_id": uid, "onboarded": False}

@api_router.post("/auth/login")
async def login(req: LoginReq):
    user = await db.users.find_one({"email": req.email.lower()})
    if not user or not verify_pw(req.password, user.get("password_hash", "")):
        raise HTTPException(401, "Invalid credentials")
    return {"token": make_token(user["id"]), "user_id": user["id"], "onboarded": user.get("onboarded", False)}

@api_router.get("/auth/me")
async def me(user=Depends(current_user)):
    lvl = level_from_xp(user.get("xp", 0))
    return {**user, "level_info": lvl}


# ===== PROFILE =====
@api_router.put("/profile")
async def update_profile(p: ProfileUpdate, user=Depends(current_user)):
    update = {k: v for k, v in p.dict().items() if v is not None}
    if update:
        if any(k in update for k in ("gender", "fitness_level")) and user.get("gender") is None:
            update["onboarded"] = True
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return updated


# ===== STEPS =====
@api_router.post("/steps/log")
async def log_steps(s: StepsLog, user=Depends(current_user)):
    d = s.date or today_str()
    # upsert daily steps
    await db.steps.update_one(
        {"user_id": user["id"], "date": d},
        {"$set": {"user_id": user["id"], "date": d, "steps": s.steps,
                  "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    # update streak
    last = user.get("last_active_date")
    streak = user.get("streak", 0)
    if last != d:
        yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
        if last == yesterday:
            streak += 1
        else:
            streak = 1
        await db.users.update_one({"id": user["id"]}, {"$set": {"last_active_date": d, "streak": streak}})
    return {"ok": True, "date": d, "steps": s.steps}

@api_router.get("/steps/history")
async def steps_history(days: int = 30, user=Depends(current_user)):
    start = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    rows = await db.steps.find({"user_id": user["id"], "date": {"$gte": start}}, {"_id": 0}).sort("date", 1).to_list(1000)
    return rows

@api_router.get("/steps/stats")
async def steps_stats(user=Depends(current_user)):
    today = today_str()
    week_start = (datetime.now(timezone.utc) - timedelta(days=6)).strftime("%Y-%m-%d")
    month_start = (datetime.now(timezone.utc) - timedelta(days=29)).strftime("%Y-%m-%d")
    today_doc = await db.steps.find_one({"user_id": user["id"], "date": today}, {"_id": 0})
    week = await db.steps.find({"user_id": user["id"], "date": {"$gte": week_start}}, {"_id": 0}).to_list(100)
    month = await db.steps.find({"user_id": user["id"], "date": {"$gte": month_start}}, {"_id": 0}).to_list(100)
    return {
        "today": today_doc.get("steps", 0) if today_doc else 0,
        "week_total": sum(r["steps"] for r in week),
        "month_total": sum(r["steps"] for r in month),
        "goal": user.get("daily_step_goal", 8000),
    }


# ===== WORKOUTS =====
@api_router.get("/workouts")
async def list_workouts(gender: Optional[str] = None, level: Optional[str] = None, muscle: Optional[str] = None):
    q = {}
    if gender: q["target_gender"] = {"$in": [gender, "all"]}
    if level: q["level"] = level
    if muscle: q["muscle_group"] = muscle
    rows = await db.workouts.find(q, {"_id": 0}).to_list(200)
    return rows

@api_router.get("/workouts/{wid}")
async def get_workout(wid: str):
    w = await db.workouts.find_one({"id": wid}, {"_id": 0})
    if not w:
        raise HTTPException(404, "Workout not found")
    return w

@api_router.post("/workouts/complete")
async def complete_workout(c: WorkoutComplete, user=Depends(current_user)):
    workout = await db.workouts.find_one({"id": c.workout_id}, {"_id": 0})
    if not workout:
        raise HTTPException(404, "Workout not found")
    xp_gain = workout.get("xp_reward", 50)
    await db.workout_sessions.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "workout_id": c.workout_id,
        "duration_seconds": c.duration_seconds,
        "calories": c.calories,
        "xp_earned": xp_gain,
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "date": today_str(),
    })
    new_xp = user.get("xp", 0) + xp_gain
    await db.users.update_one({"id": user["id"]}, {"$set": {"xp": new_xp}})
    # check achievements
    await check_achievements(user["id"])
    return {"xp_earned": xp_gain, "total_xp": new_xp, "level_info": level_from_xp(new_xp)}


# ===== CHALLENGES =====
@api_router.get("/challenges/daily")
async def daily_challenges(user=Depends(current_user)):
    today = today_str()
    # static daily challenges set
    all_challenges = [
        {"id": f"steps-{today}", "type": "steps", "title_en": "Walk 8,000 steps", "title_ar": "امشِ 8,000 خطوة", "target": 8000, "xp": 30},
        {"id": f"workout-{today}", "type": "workout", "title_en": "Complete 1 workout", "title_ar": "أكمل تمرين واحد", "target": 1, "xp": 50},
        {"id": f"calories-{today}", "type": "calories", "title_en": "Burn 200 calories", "title_ar": "احرق 200 سعرة", "target": 200, "xp": 40},
    ]
    # mark completed
    completed = await db.challenges_completed.find({"user_id": user["id"], "date": today}, {"_id": 0}).to_list(20)
    completed_ids = {c["challenge_id"] for c in completed}
    # progress
    steps_doc = await db.steps.find_one({"user_id": user["id"], "date": today}, {"_id": 0})
    today_steps = steps_doc.get("steps", 0) if steps_doc else 0
    sessions = await db.workout_sessions.find({"user_id": user["id"], "date": today}, {"_id": 0}).to_list(20)
    today_workouts = len(sessions)
    today_cals = sum(s.get("calories", 0) for s in sessions)
    for c in all_challenges:
        c["completed"] = c["id"] in completed_ids
        if c["type"] == "steps": c["progress"] = today_steps
        elif c["type"] == "workout": c["progress"] = today_workouts
        elif c["type"] == "calories": c["progress"] = today_cals
    return all_challenges

@api_router.post("/challenges/complete")
async def complete_challenge(c: ChallengeComplete, user=Depends(current_user)):
    today = today_str()
    existing = await db.challenges_completed.find_one({"user_id": user["id"], "challenge_id": c.challenge_id})
    if existing:
        return {"already_claimed": True}
    # determine xp from id pattern
    xp_map = {"steps": 30, "workout": 50, "calories": 40}
    xp = 30
    for k, v in xp_map.items():
        if c.challenge_id.startswith(k):
            xp = v
            break
    await db.challenges_completed.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "challenge_id": c.challenge_id,
        "date": today,
        "xp_earned": xp,
        "completed_at": datetime.now(timezone.utc).isoformat(),
    })
    new_xp = user.get("xp", 0) + xp
    await db.users.update_one({"id": user["id"]}, {"$set": {"xp": new_xp}})
    await check_achievements(user["id"])
    return {"xp_earned": xp, "total_xp": new_xp, "level_info": level_from_xp(new_xp)}


# ===== ACHIEVEMENTS =====
ACHIEVEMENT_DEFS = [
    {"id": "first_workout", "title_en": "First Step", "title_ar": "الخطوة الأولى", "icon": "trophy", "criteria": "workouts>=1"},
    {"id": "workout_5", "title_en": "Getting Stronger", "title_ar": "أقوى من قبل", "icon": "flame", "criteria": "workouts>=5"},
    {"id": "workout_20", "title_en": "Iron Will", "title_ar": "إرادة حديدية", "icon": "medal", "criteria": "workouts>=20"},
    {"id": "streak_3", "title_en": "3-Day Streak", "title_ar": "3 أيام متتالية", "icon": "flame", "criteria": "streak>=3"},
    {"id": "streak_7", "title_en": "Week Warrior", "title_ar": "محارب الأسبوع", "icon": "shield", "criteria": "streak>=7"},
    {"id": "steps_10k", "title_en": "10K Steps", "title_ar": "10 آلاف خطوة", "icon": "footprints", "criteria": "best_day_steps>=10000"},
    {"id": "level_5", "title_en": "Level 5 Reached", "title_ar": "المستوى 5", "icon": "star", "criteria": "level>=5"},
    {"id": "intermediate", "title_en": "Intermediate Athlete", "title_ar": "رياضي متوسط", "icon": "award", "criteria": "tier=intermediate"},
    {"id": "advanced", "title_en": "Advanced Athlete", "title_ar": "رياضي متقدم", "icon": "crown", "criteria": "tier=advanced"},
]

async def check_achievements(uid: str):
    user = await db.users.find_one({"id": uid})
    if not user: return
    workouts = await db.workout_sessions.count_documents({"user_id": uid})
    steps_docs = await db.steps.find({"user_id": uid}, {"_id": 0, "steps": 1}).to_list(500)
    best_day = max((s["steps"] for s in steps_docs), default=0)
    streak = user.get("streak", 0)
    lvl = level_from_xp(user.get("xp", 0))
    earned = {a["achievement_id"] async for a in db.achievements_earned.find({"user_id": uid}, {"_id": 0, "achievement_id": 1})}
    for ach in ACHIEVEMENT_DEFS:
        if ach["id"] in earned: continue
        ok = False
        c = ach["criteria"]
        if c == "workouts>=1": ok = workouts >= 1
        elif c == "workouts>=5": ok = workouts >= 5
        elif c == "workouts>=20": ok = workouts >= 20
        elif c == "streak>=3": ok = streak >= 3
        elif c == "streak>=7": ok = streak >= 7
        elif c == "best_day_steps>=10000": ok = best_day >= 10000
        elif c == "level>=5": ok = lvl["level"] >= 5
        elif c == "tier=intermediate": ok = lvl["tier"] in ("intermediate", "advanced")
        elif c == "tier=advanced": ok = lvl["tier"] == "advanced"
        if ok:
            await db.achievements_earned.insert_one({
                "user_id": uid, "achievement_id": ach["id"],
                "earned_at": datetime.now(timezone.utc).isoformat(),
            })

@api_router.get("/achievements")
async def list_achievements(user=Depends(current_user)):
    earned = {a["achievement_id"] async for a in db.achievements_earned.find({"user_id": user["id"]}, {"_id": 0, "achievement_id": 1})}
    return [{**a, "earned": a["id"] in earned} for a in ACHIEVEMENT_DEFS]


# ===== STATS =====
@api_router.get("/stats/today")
async def today_stats(user=Depends(current_user)):
    today = today_str()
    steps_doc = await db.steps.find_one({"user_id": user["id"], "date": today}, {"_id": 0})
    sessions = await db.workout_sessions.find({"user_id": user["id"], "date": today}, {"_id": 0}).to_list(50)
    steps = steps_doc.get("steps", 0) if steps_doc else 0
    calories = sum(s.get("calories", 0) for s in sessions) + int(steps * 0.04)  # ~0.04 cal/step
    return {
        "date": today,
        "steps": steps,
        "step_goal": user.get("daily_step_goal", 8000),
        "calories": calories,
        "workouts_completed": len(sessions),
        "active_minutes": sum(s.get("duration_seconds", 0) for s in sessions) // 60,
        "xp": user.get("xp", 0),
        "streak": user.get("streak", 0),
        "level_info": level_from_xp(user.get("xp", 0)),
    }


# ===== SEED =====
EXERCISES_LIBRARY = {
    "pushup": {"name_en": "Push-ups", "name_ar": "تمرين الضغط", "icon": "🏋️", "instructions_en": "Keep your body straight, lower until elbows are 90°, push back up.", "instructions_ar": "حافظ على استقامة جسمك، انزل حتى تصبح الزراعين بزاوية 90°، ثم ارفع.", "duration": 30},
    "squat": {"name_en": "Squats", "name_ar": "القرفصاء", "icon": "🦵", "instructions_en": "Stand shoulder-width apart, lower hips as if sitting in a chair.", "instructions_ar": "قف بعرض الكتفين، اجلس وكأنك تجلس على كرسي.", "duration": 40},
    "plank": {"name_en": "Plank", "name_ar": "بلانك", "icon": "🧘", "instructions_en": "Hold a straight body position on your forearms and toes.", "instructions_ar": "حافظ على وضعية الجسم المستقيمة على ساعديك وأصابع قدميك.", "duration": 30},
    "lunge": {"name_en": "Lunges", "name_ar": "اللانجز", "icon": "🚶", "instructions_en": "Step forward, lower hips until both knees are at 90°.", "instructions_ar": "تقدم خطوة، اخفض الوركين حتى تصبح الركبتان بزاوية 90°.", "duration": 40},
    "burpee": {"name_en": "Burpees", "name_ar": "بيربي", "icon": "🔥", "instructions_en": "Squat, kick back to plank, push-up, jump up.", "instructions_ar": "اقفز قرفصاء، اركل للخلف، اضغط، اقفز للأعلى.", "duration": 30},
    "mountain_climbers": {"name_en": "Mountain Climbers", "name_ar": "متسلق الجبال", "icon": "⛰️", "instructions_en": "Plank position, alternate driving knees to chest.", "instructions_ar": "وضعية البلانك، بدّل إيصال الركبتين إلى الصدر.", "duration": 30},
    "jumping_jacks": {"name_en": "Jumping Jacks", "name_ar": "القفز المتباعد", "icon": "🤸", "instructions_en": "Jump while spreading legs and raising arms overhead.", "instructions_ar": "اقفز مع مباعدة الساقين ورفع الذراعين فوق الرأس.", "duration": 40},
    "crunches": {"name_en": "Crunches", "name_ar": "تمارين البطن", "icon": "💪", "instructions_en": "Lie back, knees bent, lift shoulders toward knees.", "instructions_ar": "استلقِ، ثني الركبتين، ارفع الكتفين نحو الركبتين.", "duration": 30},
    "glute_bridge": {"name_en": "Glute Bridge", "name_ar": "جسر المؤخرة", "icon": "🍑", "instructions_en": "Lie on back, knees bent, lift hips squeezing glutes.", "instructions_ar": "استلقِ على الظهر، ثني الركبتين، ارفع الوركين مع شد المؤخرة.", "duration": 40},
    "high_knees": {"name_en": "High Knees", "name_ar": "الركبتين العالية", "icon": "🏃", "instructions_en": "Run in place pulling knees up high.", "instructions_ar": "اركض في المكان مع رفع الركبتين عالياً.", "duration": 30},
}

WORKOUTS_SEED = [
    # Male beginner
    {"id": "m-beg-full", "name_en": "Full Body Starter", "name_ar": "البداية للجسم كامل", "target_gender": "male", "level": "beginner", "muscle_group": "full_body", "duration_min": 15, "calories_est": 120, "xp_reward": 50, "exercises": ["jumping_jacks", "pushup", "squat", "plank"]},
    {"id": "m-beg-chest", "name_en": "Chest Basics", "name_ar": "أساسيات الصدر", "target_gender": "male", "level": "beginner", "muscle_group": "chest", "duration_min": 12, "calories_est": 100, "xp_reward": 50, "exercises": ["pushup", "plank", "mountain_climbers"]},
    # Male intermediate
    {"id": "m-int-strength", "name_en": "Strength Builder", "name_ar": "بناء القوة", "target_gender": "male", "level": "intermediate", "muscle_group": "full_body", "duration_min": 25, "calories_est": 220, "xp_reward": 80, "exercises": ["burpee", "pushup", "squat", "lunge", "plank", "mountain_climbers"]},
    {"id": "m-int-abs", "name_en": "Core Crusher", "name_ar": "تدمير عضلات البطن", "target_gender": "male", "level": "intermediate", "muscle_group": "core", "duration_min": 20, "calories_est": 160, "xp_reward": 70, "exercises": ["plank", "crunches", "mountain_climbers", "high_knees"]},
    # Male advanced
    {"id": "m-adv-hiit", "name_en": "HIIT Inferno", "name_ar": "هيت ناري", "target_gender": "male", "level": "advanced", "muscle_group": "full_body", "duration_min": 30, "calories_est": 320, "xp_reward": 120, "exercises": ["burpee", "high_knees", "mountain_climbers", "jumping_jacks", "pushup", "squat", "lunge"]},
    # Female beginner
    {"id": "f-beg-glutes", "name_en": "Booty Sculpt", "name_ar": "نحت المؤخرة", "target_gender": "female", "level": "beginner", "muscle_group": "glutes", "duration_min": 15, "calories_est": 110, "xp_reward": 50, "exercises": ["glute_bridge", "squat", "lunge"]},
    {"id": "f-beg-full", "name_en": "Total Body Tone", "name_ar": "نحت الجسم كامل", "target_gender": "female", "level": "beginner", "muscle_group": "full_body", "duration_min": 18, "calories_est": 130, "xp_reward": 55, "exercises": ["jumping_jacks", "squat", "glute_bridge", "crunches", "plank"]},
    # Female intermediate
    {"id": "f-int-legs", "name_en": "Lean Legs", "name_ar": "أرجل رشيقة", "target_gender": "female", "level": "intermediate", "muscle_group": "legs", "duration_min": 22, "calories_est": 200, "xp_reward": 75, "exercises": ["squat", "lunge", "glute_bridge", "high_knees", "mountain_climbers"]},
    {"id": "f-int-abs", "name_en": "Flat Abs", "name_ar": "بطن مسطح", "target_gender": "female", "level": "intermediate", "muscle_group": "core", "duration_min": 18, "calories_est": 150, "xp_reward": 65, "exercises": ["crunches", "plank", "mountain_climbers", "high_knees"]},
    # Female advanced
    {"id": "f-adv-power", "name_en": "Power Burn", "name_ar": "حرق قوي", "target_gender": "female", "level": "advanced", "muscle_group": "full_body", "duration_min": 28, "calories_est": 290, "xp_reward": 110, "exercises": ["burpee", "jumping_jacks", "squat", "lunge", "pushup", "plank", "high_knees"]},
]

@app.on_event("startup")
async def seed():
    if await db.workouts.count_documents({}) == 0:
        for w in WORKOUTS_SEED:
            doc = {**w, "exercises_detail": [{"id": eid, **EXERCISES_LIBRARY[eid]} for eid in w["exercises"]]}
            await db.workouts.insert_one(doc)
        logger.info("Seeded %d workouts", len(WORKOUTS_SEED))

@api_router.get("/exercises")
async def list_exercises():
    return [{"id": k, **v} for k, v in EXERCISES_LIBRARY.items()]


# ===== AI IMAGE GENERATION (Gemini Imagen) =====
@api_router.post("/exercises/{exercise_id}/image")
async def get_exercise_image(exercise_id: str, user=Depends(current_user)):
    """Get or generate AI image for an exercise. Cached in DB."""
    if exercise_id not in EXERCISES_LIBRARY:
        raise HTTPException(404, "Exercise not found")
    # Check cache
    cached = await db.exercise_images.find_one({"exercise_id": exercise_id}, {"_id": 0})
    if cached:
        return {"image_base64": cached["image_base64"], "cached": True}
    if not EMERGENT_LLM_KEY:
        raise HTTPException(503, "AI image generation not configured")
    ex = EXERCISES_LIBRARY[exercise_id]
    prompt = (f"A clean fitness illustration of a person performing {ex['name_en']} exercise, "
              f"dynamic athletic pose, modern minimalist style, dark background, "
              f"electric blue accent lighting, professional sportswear, vector art aesthetic. "
              f"No text, no logos.")
    try:
        gen = OpenAIImageGeneration(api_key=EMERGENT_LLM_KEY)
        images = await gen.generate_images(prompt=prompt, model="gpt-image-1", number_of_images=1, quality="low")
        if not images:
            raise HTTPException(502, "Image generation returned no result")
        b64 = base64.b64encode(images[0]).decode()
        await db.exercise_images.insert_one({
            "exercise_id": exercise_id,
            "image_base64": b64,
            "prompt": prompt,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        return {"image_base64": b64, "cached": False}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Image generation failed: %s", e)
        raise HTTPException(502, f"Image generation failed: {str(e)[:120]}")


# ===== MOTIVATIONAL QUOTES (for daily notifications) =====
MOTIVATIONAL_QUOTES = [
    {"en": "Every workout brings you closer to your goal.", "ar": "كل تمرين يقربك من هدفك."},
    {"en": "Discipline beats motivation. Show up today.", "ar": "الانضباط أقوى من الحماس. ابدأ اليوم."},
    {"en": "Your only competition is who you were yesterday.", "ar": "منافسك الوحيد هو أنت بالأمس."},
    {"en": "Strength grows in the moments you think you can't go on.", "ar": "القوة تنمو حين تظن أنك لن تستطيع."},
    {"en": "A 1% better today compounds into greatness.", "ar": "تحسّن 1% يومياً يصنع العظمة."},
    {"en": "Push yourself, no one else will do it for you.", "ar": "اضغط على نفسك، لن يفعل ذلك أحد غيرك."},
    {"en": "Don't stop until you're proud.", "ar": "لا تتوقف حتى تفخر بنفسك."},
    {"en": "Sweat is fat crying. Make it cry today.", "ar": "العرق هو دموع الدهون. اجعلها تبكي اليوم."},
]

@api_router.get("/motivation/daily")
async def daily_motivation():
    """Get today's motivational quote (deterministic by day)."""
    import hashlib
    day = today_str()
    idx = int(hashlib.md5(day.encode()).hexdigest(), 16) % len(MOTIVATIONAL_QUOTES)
    return {"date": day, **MOTIVATIONAL_QUOTES[idx]}


# ===== SUBSCRIPTION / PREMIUM =====
class SubscriptionUpdate(BaseModel):
    plan: str  # 'free' | 'premium_monthly' | 'premium_yearly'

PREMIUM_PLANS = {
    "free": {"price_usd": 0, "workouts_per_day": 1, "ai_images": False, "advanced_unlocked": False},
    "premium_monthly": {"price_usd": 4.99, "workouts_per_day": 999, "ai_images": True, "advanced_unlocked": True},
    "premium_yearly": {"price_usd": 39.99, "workouts_per_day": 999, "ai_images": True, "advanced_unlocked": True},
}

@api_router.get("/subscription/plans")
async def get_plans():
    return [{"id": k, **v} for k, v in PREMIUM_PLANS.items()]

@api_router.get("/subscription/me")
async def my_subscription(user=Depends(current_user)):
    plan = user.get("subscription_plan", "free")
    expires = user.get("subscription_expires")
    is_active = plan != "free" and (not expires or expires > datetime.now(timezone.utc).isoformat())
    return {"plan": plan, "is_premium": is_active, "expires": expires, "features": PREMIUM_PLANS.get(plan, PREMIUM_PLANS["free"])}

@api_router.post("/subscription/activate")
async def activate_subscription(s: SubscriptionUpdate, user=Depends(current_user)):
    """Activate a plan. NOTE: payment integration (Stripe) is mocked here — wire up Stripe Checkout before production."""
    if s.plan not in PREMIUM_PLANS:
        raise HTTPException(400, "Invalid plan")
    days = 30 if s.plan == "premium_monthly" else (365 if s.plan == "premium_yearly" else 0)
    expires = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat() if days else None
    await db.users.update_one({"id": user["id"]}, {"$set": {
        "subscription_plan": s.plan,
        "subscription_expires": expires,
    }})
    return {"plan": s.plan, "expires": expires, "is_premium": s.plan != "free"}


# ===== AI NUTRITION TRACKING =====
NUTRITION_SYSTEM_PROMPT = """You are a precise nutrition analysis assistant. Analyze the food/drink described and return ONLY valid JSON with these exact keys:
{
  "food_name": "concise name in English",
  "food_name_ar": "اسم مختصر بالعربية",
  "category": "meal|drink|snack|fruit|fast_food|dessert",
  "estimated_serving": "e.g., 1 cup (240ml) or 100g",
  "calories": number (kcal),
  "protein_g": number,
  "carbs_g": number,
  "fat_g": number,
  "sugar_g": number,
  "caffeine_mg": number (0 if none),
  "confidence": "low|medium|high",
  "notes": "1-line tip in English"
}
Be realistic. If multiple items, sum them. NO markdown, NO extra text - just the JSON object."""


def parse_nutrition_json(text: str) -> dict:
    """Extract JSON from LLM response."""
    text = text.strip()
    # Strip markdown fences
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    # Find first {...} block
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        text = m.group(0)
    return json_lib.loads(text)


async def lookup_barcode(barcode: str) -> Optional[dict]:
    """Lookup product on Open Food Facts (free, public)."""
    url = f"https://world.openfoodfacts.org/api/v2/product/{barcode}.json"
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(url)
            data = r.json()
            if data.get("status") != 1:
                return None
            p = data.get("product", {})
            n = p.get("nutriments", {})
            return {
                "food_name": p.get("product_name") or p.get("generic_name") or f"Product {barcode}",
                "food_name_ar": p.get("product_name_ar") or p.get("product_name") or "منتج",
                "category": "snack",
                "estimated_serving": p.get("serving_size") or "100g",
                "calories": float(n.get("energy-kcal_100g") or n.get("energy-kcal") or 0),
                "protein_g": float(n.get("proteins_100g") or 0),
                "carbs_g": float(n.get("carbohydrates_100g") or 0),
                "fat_g": float(n.get("fat_100g") or 0),
                "sugar_g": float(n.get("sugars_100g") or 0),
                "caffeine_mg": float(n.get("caffeine_100g") or 0) * 1000 if n.get("caffeine_100g") else 0,
                "confidence": "high",
                "notes": "Data from Open Food Facts",
                "source": "barcode",
            }
    except Exception as e:
        logger.warning("Barcode lookup failed: %s", e)
        return None


@api_router.post("/nutrition/log")
async def log_nutrition(req: NutritionLogReq, user=Depends(current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(503, "AI nutrition not configured")
    nutrition: Optional[dict] = None

    # Try barcode lookup first
    if req.input_type == "barcode" and req.barcode:
        nutrition = await lookup_barcode(req.barcode)
        if not nutrition:
            # Fall back to AI estimate from barcode number (rare)
            req.input_type = "text"
            req.text = f"product with barcode {req.barcode}"

    if not nutrition:
        # AI analysis (text or image)
        try:
            chat = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"nutri-{user['id']}-{uuid.uuid4()}",
                system_message=NUTRITION_SYSTEM_PROMPT,
            ).with_model("gemini", "gemini-2.5-flash")

            if req.input_type == "image" and req.image_base64:
                # Strip data: prefix if present
                img = req.image_base64.split(",", 1)[-1] if "," in req.image_base64 else req.image_base64
                serving = f" Serving: {req.serving_size}." if req.serving_size else ""
                msg = UserMessage(
                    text=f"Identify the food/drink in this image and estimate its nutrition.{serving}",
                    file_contents=[ImageContent(image_base64=img)],
                )
            else:
                if not req.text:
                    raise HTTPException(400, "text or image required")
                serving = f" Serving size: {req.serving_size}." if req.serving_size else ""
                msg = UserMessage(text=f"Analyze: {req.text}.{serving}")

            resp = await chat.send_message(msg)
            nutrition = parse_nutrition_json(resp if isinstance(resp, str) else str(resp))
        except HTTPException:
            raise
        except Exception as e:
            logger.error("Nutrition AI failed: %s", e)
            raise HTTPException(502, f"AI analysis failed: {str(e)[:120]}")

    # Persist
    today = today_str()
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "date": today,
        "meal_type": req.meal_type or "snack",
        "input_type": req.input_type,
        "logged_at": datetime.now(timezone.utc).isoformat(),
        **{k: nutrition.get(k) for k in ("food_name", "food_name_ar", "category", "estimated_serving",
                                           "calories", "protein_g", "carbs_g", "fat_g", "sugar_g",
                                           "caffeine_mg", "confidence", "notes")},
    }
    # Coerce numbers
    for k in ("calories", "protein_g", "carbs_g", "fat_g", "sugar_g", "caffeine_mg"):
        try: doc[k] = float(doc.get(k) or 0)
        except: doc[k] = 0.0
    await db.nutrition_logs.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@api_router.get("/nutrition/today")
async def nutrition_today(user=Depends(current_user)):
    today = today_str()
    logs = await db.nutrition_logs.find({"user_id": user["id"], "date": today}, {"_id": 0}).sort("logged_at", 1).to_list(200)

    totals = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "sugar_g": 0.0, "caffeine_mg": 0.0}
    for l in logs:
        for k in totals:
            totals[k] += float(l.get(k) or 0)
    # round
    totals = {k: round(v, 1) for k, v in totals.items()}

    # Goals based on user profile (basic Mifflin-St Jeor like estimate)
    weight = user.get("weight") or 70
    height = user.get("height") or 170
    age = user.get("age") or 28
    gender = user.get("gender") or "male"
    level = user.get("fitness_level") or "beginner"
    bmr = 10 * weight + 6.25 * height - 5 * age + (5 if gender == "male" else -161)
    activity = {"beginner": 1.4, "intermediate": 1.6, "advanced": 1.8}.get(level, 1.4)
    calorie_goal = round(bmr * activity)
    goals = {
        "calories": calorie_goal,
        "protein_g": round(weight * 1.6),     # 1.6 g/kg
        "carbs_g": round((calorie_goal * 0.45) / 4),
        "fat_g": round((calorie_goal * 0.30) / 9),
        "sugar_g": 50,
        "caffeine_mg": 400,
    }
    # Suggestions
    suggestions = []
    if totals["calories"] < calorie_goal * 0.5 and len(logs) > 2:
        suggestions.append({"en": "You're under your calorie goal. Add a balanced snack.",
                            "ar": "أنت أقل من هدف السعرات. أضف وجبة خفيفة متوازنة."})
    if totals["protein_g"] < goals["protein_g"] * 0.5:
        suggestions.append({"en": "Boost protein with eggs, chicken, or yogurt.",
                            "ar": "زِد البروتين بالبيض أو الدجاج أو الزبادي."})
    if totals["sugar_g"] > goals["sugar_g"]:
        suggestions.append({"en": "High sugar today. Swap sweets for fruit.",
                            "ar": "السكر مرتفع اليوم. استبدل الحلويات بفاكهة."})
    if totals["caffeine_mg"] > goals["caffeine_mg"]:
        suggestions.append({"en": "High caffeine. Switch to water or herbal tea.",
                            "ar": "كافيين مرتفع. اشرب ماء أو شاي أعشاب."})
    if totals["fat_g"] > goals["fat_g"] * 1.2:
        suggestions.append({"en": "Fat is high. Choose lean proteins next meal.",
                            "ar": "الدهون مرتفعة. اختر بروتيناً قليل الدهن."})
    if not suggestions and totals["calories"] > 0:
        suggestions.append({"en": "Great balance today! Keep it up.",
                            "ar": "توازن رائع اليوم! استمر."})

    return {"date": today, "totals": totals, "goals": goals, "logs": logs, "suggestions": suggestions}


@api_router.get("/nutrition/history")
async def nutrition_history(period: str = "weekly", user=Depends(current_user)):
    days = {"daily": 1, "weekly": 7, "monthly": 30}.get(period, 7)
    start = (datetime.now(timezone.utc) - timedelta(days=days - 1)).strftime("%Y-%m-%d")
    logs = await db.nutrition_logs.find({"user_id": user["id"], "date": {"$gte": start}},
        {"_id": 0, "date": 1, "calories": 1, "protein_g": 1, "carbs_g": 1, "fat_g": 1, "sugar_g": 1, "caffeine_mg": 1}).to_list(500)
    # Group by date
    by_date: dict = {}
    for l in logs:
        d = l["date"]
        if d not in by_date:
            by_date[d] = {"date": d, "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0, "sugar_g": 0, "caffeine_mg": 0, "count": 0}
        for k in ("calories", "protein_g", "carbs_g", "fat_g", "sugar_g", "caffeine_mg"):
            by_date[d][k] += float(l.get(k) or 0)
        by_date[d]["count"] += 1
    # Fill missing dates
    out = []
    for i in range(days - 1, -1, -1):
        d = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
        out.append(by_date.get(d, {"date": d, "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0, "sugar_g": 0, "caffeine_mg": 0, "count": 0}))
    # Round
    for r in out:
        for k in ("calories", "protein_g", "carbs_g", "fat_g", "sugar_g", "caffeine_mg"):
            r[k] = round(r[k], 1)
    return {"period": period, "days": out}


@api_router.delete("/nutrition/{log_id}")
async def delete_nutrition(log_id: str, user=Depends(current_user)):
    res = await db.nutrition_logs.delete_one({"id": log_id, "user_id": user["id"]})
    return {"deleted": res.deleted_count}


@api_router.get("/")
async def root():
    return {"app": "Strivon", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
