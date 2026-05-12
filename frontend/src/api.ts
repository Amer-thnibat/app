import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

async function getToken() {
  return await AsyncStorage.getItem('token');
}

async function request(path: string, options: RequestInit = {}, auth = true) {
  const headers: any = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (auth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE}/api${path}`, { ...options, headers });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err: any = new Error(data?.detail || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  register: (email: string, password: string, name?: string) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) }, false),
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false),
  me: () => request('/auth/me'),
  updateProfile: (data: any) => request('/profile', { method: 'PUT', body: JSON.stringify(data) }),
  logSteps: (steps: number, date?: string) =>
    request('/steps/log', { method: 'POST', body: JSON.stringify({ steps, date }) }),
  stepsHistory: (days = 30) => request(`/steps/history?days=${days}`),
  stepsStats: () => request('/steps/stats'),
  workouts: (gender?: string, level?: string) => {
    const p = new URLSearchParams();
    if (gender) p.append('gender', gender);
    if (level) p.append('level', level);
    return request(`/workouts${p.toString() ? '?' + p.toString() : ''}`);
  },
  workout: (id: string) => request(`/workouts/${id}`),
  exerciseImage: (exId: string) => request(`/exercises/${exId}/image`, { method: 'POST' }),
  motivation: () => request('/motivation/daily', {}, false),
  mySubscription: () => request('/subscription/me'),
  plans: () => request('/subscription/plans', {}, false),
  activatePlan: (plan: string) => request('/subscription/activate', { method: 'POST', body: JSON.stringify({ plan }) }),
  logNutrition: (payload: any) => request('/nutrition/log', { method: 'POST', body: JSON.stringify(payload) }),
  nutritionToday: () => request('/nutrition/today'),
  nutritionHistory: (period: 'daily' | 'weekly' | 'monthly') => request(`/nutrition/history?period=${period}`),
  deleteNutrition: (id: string) => request(`/nutrition/${id}`, { method: 'DELETE' }),
  completeWorkout: (workout_id: string, duration_seconds: number, calories: number) =>
    request('/workouts/complete', { method: 'POST', body: JSON.stringify({ workout_id, duration_seconds, calories }) }),
  dailyChallenges: () => request('/challenges/daily'),
  completeChallenge: (challenge_id: string) =>
    request('/challenges/complete', { method: 'POST', body: JSON.stringify({ challenge_id }) }),
  achievements: () => request('/achievements'),
  todayStats: () => request('/stats/today'),
};

export async function saveToken(token: string) {
  await AsyncStorage.setItem('token', token);
}
export async function clearToken() {
  await AsyncStorage.removeItem('token');
}
export { getToken };
