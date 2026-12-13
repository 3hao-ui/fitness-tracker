export type SyncStatus = 'synced' | 'pending';

export interface SyncMeta {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  syncStatus: SyncStatus;
}

export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type GoalType = 'fat_loss' | 'maintain' | 'muscle_gain';
export type CarbDayType = 'standard' | 'high' | 'medium' | 'low';
export type WorkoutTimingTag = 'regular' | 'pre_workout' | 'post_workout' | 'before_bed';

export type FitnessPhaseType = 'cut' | 'lean_bulk' | 'maintain';

export interface FitnessPhasePlan {
  type: FitnessPhaseType;
  title: string;
  startDate: string; // YYYY-MM-DD
  durationWeeks: number; // 2..52
  startWeightKg: number;
  targetWeightKg: number;
  startBodyFatPercent?: number;
  targetBodyFatPercent?: number;
}

export interface CoachMemoryProfile {
  injuries?: string;
  equipment?: string;
  dietPreferences?: string;
}

export interface UserProfile extends SyncMeta {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  targetSodiumMg?: number;
  targetPotassiumMg?: number;
  targetWaterMl?: number;
  targetFiberG?: number;
  includeWorkoutInBudget: boolean;
  enableCarbCycle?: boolean;
  enableSupplements?: boolean;
  customSupplements?: string[];
  activePhase?: FitnessPhasePlan | null;
  coachMemory?: CoachMemoryProfile;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type MealSource = 'ai' | 'preset' | 'favorite' | 'manual' | 'recipe';

export interface MealSubItem {
  name: string;
  amountDesc: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sodiumMg?: number;
  potassiumMg?: number;
}

export interface MealLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  mealType: MealType;
  title: string;
  portionNote: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sodiumMg?: number;
  potassiumMg?: number;
  items: MealSubItem[];
  source: MealSource;
  timingTag?: WorkoutTimingTag;
  localPhotoDataUrl?: string; // Local-only thumbnail, stripped on cloud sync
}

export interface FavoriteFood extends SyncMeta {
  name: string;
  defaultPortionDesc: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sodiumMg?: number;
  potassiumMg?: number;
  timingTag?: WorkoutTimingTag;
  items?: MealSubItem[];
}

export type WorkoutCategory = 'cardio' | 'strength';

export type StrengthSetKind = 'working' | 'warmup';

export interface StrengthSet {
  weightKg: number;
  reps: number;
  setType?: StrengthSetKind;
  rir?: number;
  completed?: boolean;
}

export interface StrengthExerciseLog {
  name: string;
  muscleGroup?: string;
  sets: StrengthSet[];
}

export interface WorkoutTemplateExercise {
  name: string;
  muscleGroup?: string;
  defaultSets: number;
  defaultWeightKg: number;
  defaultReps: number;
  restSeconds?: number;
}

export interface WorkoutTemplate extends SyncMeta {
  name: string;
  splitTag: string;
  defaultDurationMinutes: number;
  exercises: WorkoutTemplateExercise[];
}

export interface WorkoutLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  category: WorkoutCategory;
  title: string;
  durationMinutes: number;
  metValue: number;
  caloriesBurned: number;
  isManualCalories: boolean;
  totalVolumeKg: number;
  exercises: StrengthExerciseLog[];
  notes?: string;
}

export interface WeightLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
}

export type PhysiquePose = 'front' | 'side' | 'back';

export interface BodyMeasurementLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  weightKg?: number;
  waistCm: number;
  neckCm: number;
  hipCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  bodyFatPercent?: number;
  leanMassKg?: number;
  ffmi?: number;
  normalizedFfmi?: number;
  note?: string;
  // Local-only compressed progress photos (strictly stripped before cloud sync)
  localPhotos?: Partial<Record<PhysiquePose, string>>;
}

export type RecoveryReadiness = 'fresh' | 'normal' | 'fatigued';

export interface DailyStatusLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  waterMl: number;
  carbDayType: CarbDayType;
  sleepHours?: number;
  readiness?: RecoveryReadiness;
  creatineTaken?: boolean;
  caffeineMg?: number;
  checkedSupplements?: string[];
}

export interface RecommendedGoals {
  bmr: number;
  baseTdee: number;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  targetSodiumMg?: number;
  targetPotassiumMg?: number;
  targetWaterMl?: number;
}

export interface CoachSuggestedMeal {
  title: string;
  portionNote: string;
  mealType?: MealType;
  timingTag?: WorkoutTimingTag;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sodiumMg?: number;
  potassiumMg?: number;
  items?: MealSubItem[];
}

export interface CoachSuggestedTemplate {
  name: string;
  splitTag: string;
  defaultDurationMinutes: number;
  exercises: WorkoutTemplateExercise[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  suggestedGoals?: RecommendedGoals;
  suggestedPhase?: FitnessPhasePlan;
  suggestedMeal?: CoachSuggestedMeal;
  suggestedTemplate?: CoachSuggestedTemplate;
  suggestedCarbDay?: CarbDayType;
}

export type AiProviderType = 'openai_compatible' | 'gemini';

export interface AiConfig {
  provider: AiProviderType;
  presetName: string;
  baseUrl: string;
  apiKey: string;
  textModel: string;
  visionModel: string;
}

export interface SupabaseSyncConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  lastPulledAt: number;
}

export interface LocalSettings {
  ai: AiConfig;
  sync: SupabaseSyncConfig;
}
