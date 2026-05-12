"""FitQuest backend API tests.
Covers auth, profile, workouts, steps, challenges, achievements, stats.
"""
import os
import uuid
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv('/app/frontend/.env')

BASE_URL = (
    os.environ.get('EXPO_BACKEND_URL')
    or os.environ.get('EXPO_PUBLIC_BACKEND_URL')
    or 'https://activelevel.preview.emergentagent.com'
).rstrip('/')

API = f"{BASE_URL}/api"


# ---------- shared user fixture ----------
@pytest.fixture(scope="module")
def user_ctx():
    """Register a fresh test user and return token + ids"""
    email = f"test_{uuid.uuid4().hex[:8]}@fitquest.app"
    pw = "Test1234"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": pw, "name": "TEST User"})
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and data.get("onboarded") is False
    return {"email": email, "password": pw, "token": data["token"], "user_id": data["user_id"]}


@pytest.fixture(scope="module")
def auth_headers(user_ctx):
    return {"Authorization": f"Bearer {user_ctx['token']}"}


# ---------- Health ----------
class TestHealth:
    def test_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_register_duplicate(self, user_ctx):
        r = requests.post(f"{API}/auth/register", json={"email": user_ctx["email"], "password": "Test1234"})
        assert r.status_code == 409

    def test_login_success(self, user_ctx):
        r = requests.post(f"{API}/auth/login", json={"email": user_ctx["email"], "password": user_ctx["password"]})
        assert r.status_code == 200
        body = r.json()
        assert "token" in body and "onboarded" in body

    def test_login_bad_password(self, user_ctx):
        r = requests.post(f"{API}/auth/login", json={"email": user_ctx["email"], "password": "wrongpass"})
        assert r.status_code == 401

    def test_me_requires_token(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_returns_level_info(self, auth_headers):
        r = requests.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert "level_info" in body
        li = body["level_info"]
        for k in ("xp", "level", "tier", "progress"):
            assert k in li
        assert li["tier"] == "beginner"


# ---------- Profile ----------
class TestProfile:
    def test_profile_update_sets_onboarded(self, auth_headers):
        r = requests.put(f"{API}/profile", headers=auth_headers,
                         json={"gender": "male", "fitness_level": "beginner", "language": "en"})
        assert r.status_code == 200
        body = r.json()
        assert body["gender"] == "male"
        assert body["fitness_level"] == "beginner"
        assert body.get("onboarded") is True

    def test_profile_language_toggle(self, auth_headers):
        r = requests.put(f"{API}/profile", headers=auth_headers, json={"language": "ar"})
        assert r.status_code == 200
        assert r.json()["language"] == "ar"
        # revert
        requests.put(f"{API}/profile", headers=auth_headers, json={"language": "en"})


# ---------- Workouts ----------
class TestWorkouts:
    def test_list_workouts_returns_10(self):
        r = requests.get(f"{API}/workouts")
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        assert len(rows) == 10, f"expected 10 workouts, got {len(rows)}"

    def test_filter_male_beginner(self):
        r = requests.get(f"{API}/workouts", params={"gender": "male", "level": "beginner"})
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) >= 1
        for w in rows:
            assert w["level"] == "beginner"
            assert w["target_gender"] in ("male", "all")

    def test_get_workout_detail(self):
        r = requests.get(f"{API}/workouts/m-beg-full")
        assert r.status_code == 200
        w = r.json()
        assert w["id"] == "m-beg-full"
        assert "exercises_detail" in w and len(w["exercises_detail"]) > 0
        ex = w["exercises_detail"][0]
        for k in ("name_en", "name_ar", "instructions_en", "instructions_ar", "icon", "duration"):
            assert k in ex, f"missing key {k} in exercise_detail"

    def test_workout_not_found(self):
        r = requests.get(f"{API}/workouts/nonexistent-xyz")
        assert r.status_code == 404

    def test_complete_workout_awards_xp(self, auth_headers):
        # get pre xp
        me_pre = requests.get(f"{API}/auth/me", headers=auth_headers).json()
        pre_xp = me_pre["level_info"]["xp"]

        r = requests.post(f"{API}/workouts/complete", headers=auth_headers,
                          json={"workout_id": "m-beg-full", "duration_seconds": 600, "calories": 120})
        assert r.status_code == 200
        body = r.json()
        assert body["xp_earned"] == 50
        assert body["total_xp"] == pre_xp + 50
        assert "level_info" in body


# ---------- Steps ----------
class TestSteps:
    def test_log_steps(self, auth_headers):
        r = requests.post(f"{API}/steps/log", headers=auth_headers, json={"steps": 5000})
        assert r.status_code == 200
        body = r.json()
        assert body["ok"] is True and body["steps"] == 5000

    def test_steps_stats(self, auth_headers):
        r = requests.get(f"{API}/steps/stats", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        for k in ("today", "week_total", "month_total", "goal"):
            assert k in body
        assert body["today"] == 5000
        assert body["goal"] == 8000

    def test_steps_history(self, auth_headers):
        # upsert another value (idempotent for today)
        requests.post(f"{API}/steps/log", headers=auth_headers, json={"steps": 7500})
        r = requests.get(f"{API}/steps/history", headers=auth_headers, params={"days": 30})
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list) and len(rows) >= 1
        assert all("date" in row and "steps" in row for row in rows)


# ---------- Challenges ----------
class TestChallenges:
    def test_daily_challenges_returns_3(self, auth_headers):
        r = requests.get(f"{API}/challenges/daily", headers=auth_headers)
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) == 3
        types = {c["type"] for c in rows}
        assert types == {"steps", "workout", "calories"}
        for c in rows:
            assert "progress" in c and "completed" in c and "target" in c and "xp" in c

    def test_challenge_complete_and_double_claim(self, auth_headers):
        chs = requests.get(f"{API}/challenges/daily", headers=auth_headers).json()
        cid = chs[0]["id"]  # steps challenge id
        r1 = requests.post(f"{API}/challenges/complete", headers=auth_headers, json={"challenge_id": cid})
        assert r1.status_code == 200
        b1 = r1.json()
        assert b1.get("xp_earned") and "total_xp" in b1

        r2 = requests.post(f"{API}/challenges/complete", headers=auth_headers, json={"challenge_id": cid})
        assert r2.status_code == 200
        assert r2.json().get("already_claimed") is True


# ---------- Achievements ----------
class TestAchievements:
    def test_list_achievements(self, auth_headers):
        r = requests.get(f"{API}/achievements", headers=auth_headers)
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) == 9
        ids = [a["id"] for a in rows]
        assert "first_workout" in ids
        first = next(a for a in rows if a["id"] == "first_workout")
        # workout was completed earlier in TestWorkouts (same module scope)
        assert first["earned"] is True


# ---------- Stats ----------
class TestStats:
    def test_today_stats(self, auth_headers):
        r = requests.get(f"{API}/stats/today", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        for k in ("level_info", "streak", "calories", "workouts_completed", "active_minutes", "steps"):
            assert k in body
        assert body["workouts_completed"] >= 1


# ---------- Level computation ----------
class TestLevels:
    @pytest.fixture(scope="class")
    def fresh_user(self):
        email = f"test_lvl_{uuid.uuid4().hex[:8]}@fitquest.app"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Test1234"})
        assert r.status_code == 200
        return {"token": r.json()["token"]}

    def test_beginner_at_0(self, fresh_user):
        h = {"Authorization": f"Bearer {fresh_user['token']}"}
        body = requests.get(f"{API}/auth/me", headers=h).json()
        li = body["level_info"]
        assert li["tier"] == "beginner" and li["level"] == 1

    def test_levels_progress_with_workouts(self, fresh_user):
        h = {"Authorization": f"Bearer {fresh_user['token']}"}
        # complete advanced HIIT (120 xp) multiple times to push tier transitions
        # 5 * 120 = 600 -> intermediate
        for _ in range(5):
            r = requests.post(f"{API}/workouts/complete", headers=h,
                              json={"workout_id": "m-adv-hiit", "duration_seconds": 1800, "calories": 320})
            assert r.status_code == 200
        body = requests.get(f"{API}/auth/me", headers=h).json()
        assert body["level_info"]["tier"] == "intermediate"
        # push to advanced (>=2000): need 2000 total -> add ~12 more
        for _ in range(12):
            requests.post(f"{API}/workouts/complete", headers=h,
                          json={"workout_id": "m-adv-hiit", "duration_seconds": 1800, "calories": 320})
        body = requests.get(f"{API}/auth/me", headers=h).json()
        assert body["level_info"]["tier"] == "advanced"
