// Simple i18n: AR/EN with RTL handling
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';

type Lang = 'en' | 'ar';

const dict: Record<Lang, Record<string, string>> = {
  en: {
    app_name: 'Strivon',
    welcome: 'Welcome',
    login: 'Login',
    register: 'Sign Up',
    email: 'Email',
    password: 'Password',
    name: 'Name',
    no_account: "Don't have an account?",
    have_account: 'Already have an account?',
    onboarding_title: 'Set Up Your Profile',
    select_gender: 'Select Gender',
    male: 'Male',
    female: 'Female',
    select_level: 'Fitness Level',
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    continue: 'Continue',
    home: 'Home',
    workouts: 'Workouts',
    nutrition: 'Nutrition',
    challenges: 'Challenges',
    profile: 'Profile',
    today: 'Today',
    steps: 'Steps',
    calories: 'Calories',
    active_min: 'Active min',
    xp: 'XP',
    level: 'Level',
    streak: 'Day Streak',
    daily_goal: 'Daily Goal',
    step_counter: 'Step Counter',
    weekly: 'This Week',
    monthly: 'This Month',
    enable_steps: 'Enable Step Tracking',
    permission_steps: 'Allow motion permission to count steps',
    daily_challenges: 'Daily Challenges',
    claim_reward: 'Claim',
    completed: 'Completed',
    achievements: 'Achievements',
    earned: 'Earned',
    locked: 'Locked',
    settings: 'Settings',
    language: 'Language',
    logout: 'Logout',
    start_workout: 'Start Workout',
    next: 'Next',
    rest: 'Rest',
    finish: 'Finish',
    great_job: 'Great Job!',
    you_earned: 'You earned',
    min: 'min',
    cal: 'cal',
    duration: 'Duration',
    level_up: 'Level Up!',
    all: 'All',
    chest: 'Chest',
    legs: 'Legs',
    core: 'Core',
    glutes: 'Glutes',
    full_body: 'Full Body',
    progress: 'Progress',
    edit_profile: 'Edit Profile',
    age: 'Age',
    weight_kg: 'Weight (kg)',
    height_cm: 'Height (cm)',
    save: 'Save',
    saved: 'Saved',
    your_goal: 'Your Goal',
    goal_completed: 'Goal Completed!',
    of: 'of',
  },
  ar: {
    app_name: 'سترايفون',
    welcome: 'مرحباً',
    login: 'تسجيل الدخول',
    register: 'إنشاء حساب',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    name: 'الاسم',
    no_account: 'ليس لديك حساب؟',
    have_account: 'لديك حساب بالفعل؟',
    onboarding_title: 'إعداد ملفك الشخصي',
    select_gender: 'اختر الجنس',
    male: 'ذكر',
    female: 'أنثى',
    select_level: 'مستوى اللياقة',
    beginner: 'مبتدئ',
    intermediate: 'متوسط',
    advanced: 'متقدم',
    continue: 'متابعة',
    home: 'الرئيسية',
    workouts: 'التمارين',
    nutrition: 'التغذية',
    challenges: 'التحديات',
    profile: 'الملف',
    today: 'اليوم',
    steps: 'خطوات',
    calories: 'سعرات',
    active_min: 'دقائق نشطة',
    xp: 'نقاط',
    level: 'المستوى',
    streak: 'سلسلة أيام',
    daily_goal: 'الهدف اليومي',
    step_counter: 'عداد الخطوات',
    weekly: 'هذا الأسبوع',
    monthly: 'هذا الشهر',
    enable_steps: 'تفعيل تتبع الخطوات',
    permission_steps: 'اسمح بإذن الحركة لعد الخطوات',
    daily_challenges: 'التحديات اليومية',
    claim_reward: 'استلام',
    completed: 'مكتمل',
    achievements: 'الإنجازات',
    earned: 'محقق',
    locked: 'مقفل',
    settings: 'الإعدادات',
    language: 'اللغة',
    logout: 'تسجيل الخروج',
    start_workout: 'ابدأ التمرين',
    next: 'التالي',
    rest: 'استراحة',
    finish: 'إنهاء',
    great_job: 'عمل رائع!',
    you_earned: 'لقد ربحت',
    min: 'د',
    cal: 'سعرة',
    duration: 'المدة',
    level_up: 'ترقية المستوى!',
    all: 'الكل',
    chest: 'الصدر',
    legs: 'الأرجل',
    core: 'البطن',
    glutes: 'المؤخرة',
    full_body: 'الجسم كامل',
    progress: 'التقدم',
    edit_profile: 'تعديل الملف',
    age: 'العمر',
    weight_kg: 'الوزن (كجم)',
    height_cm: 'الطول (سم)',
    save: 'حفظ',
    saved: 'تم الحفظ',
    your_goal: 'هدفك',
    goal_completed: 'تم تحقيق الهدف!',
    of: 'من',
  },
};

let currentLang: Lang = 'en';

export function getLang(): Lang {
  return currentLang;
}

export function isRTL(): boolean {
  return currentLang === 'ar';
}

export function t(key: string): string {
  return dict[currentLang][key] || key;
}

export async function initLang() {
  const stored = await AsyncStorage.getItem('lang');
  if (stored === 'ar' || stored === 'en') {
    currentLang = stored;
  } else {
    const device = Localization.getLocales()[0]?.languageCode;
    currentLang = device === 'ar' ? 'ar' : 'en';
  }
  // Note: I18nManager.forceRTL requires a reload; we handle RTL per-component with flexDirection
}

export async function setLang(lang: Lang) {
  currentLang = lang;
  await AsyncStorage.setItem('lang', lang);
}
