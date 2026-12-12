import { describe, expect, it } from 'vitest';
import { calculateBaseTdee, calculateBmr, calculateRecommendedGoals } from './metabolism';

describe('metabolism domain formulas', () => {
  it('calculates BMR accurately using Mifflin-St Jeor for male and female', () => {
    // Male: 10*75 + 6.25*178 - 5*26 + 5 = 750 + 1112.5 - 130 + 5 = 1737.5 => 1738
    expect(calculateBmr({ gender: 'male', weightKg: 75, heightCm: 178, age: 26 })).toBe(1738);
    // Female: 10*56 + 6.25*163 - 5*25 - 161 = 560 + 1018.75 - 125 - 161 = 1292.75 => 1293
    expect(calculateBmr({ gender: 'female', weightKg: 56, heightCm: 163, age: 25 })).toBe(1293);
  });

  it('calculates base TDEE from activity multipliers', () => {
    expect(calculateBaseTdee(1738, 'sedentary')).toBe(Math.round(1738 * 1.2));
    expect(calculateBaseTdee(1738, 'light')).toBe(Math.round(1738 * 1.35));
    expect(calculateBaseTdee(1738, 'moderate')).toBe(Math.round(1738 * 1.5));
    expect(calculateBaseTdee(1738, 'active')).toBe(Math.round(1738 * 1.7));
  });

  it('recommends fat_loss macros accurately for standard adult profile', () => {
    const goals = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 75,
      heightCm: 178,
      age: 26,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });
    // BMR = 1738, BaseTDEE = 2346, 2346 - 450 = 1896
    expect(goals.bmr).toBe(1738);
    expect(goals.baseTdee).toBe(2346);
    expect(goals.targetCalories).toBe(1896);
    expect(goals.targetProteinG).toBe(135); // 75 * 1.8
    expect(goals.targetFatG).toBe(60); // 75 * 0.8
    // Remaining kcal: 1896 - 135*4 - 60*9 = 1896 - 540 - 540 = 816 => 204g carbs
    expect(goals.targetCarbsG).toBe(204);
    expect(goals.targetSodiumMg).toBe(2000);
  });

  it('clamps fat_loss targetCalories at the BMR floor for smaller body sizes', () => {
    const goals = calculateRecommendedGoals({
      gender: 'female',
      weightKg: 45,
      heightCm: 155,
      age: 30,
      activityLevel: 'sedentary',
      goalType: 'fat_loss'
    });
    // BMR = round(450 + 968.75 - 150 - 161) = 1108
    // BaseTDEE = round(1108 * 1.2) = 1330; 1330 - 450 = 880 < 1108 => clamped to 1108
    expect(goals.bmr).toBe(1108);
    expect(goals.baseTdee).toBe(1330);
    expect(goals.targetCalories).toBe(1108);
    expect(goals.targetProteinG).toBe(81); // round(45 * 1.8)
    expect(goals.targetFatG).toBe(36); // round(45 * 0.8)
    expect(goals.targetCarbsG).toBe(115); // round((1108 - 324 - 324) / 4)
  });

  it('recommends maintain macros using baseTdee, 1.5g/kg protein, and 0.9g/kg fat', () => {
    const goals = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 75,
      heightCm: 178,
      age: 26,
      activityLevel: 'moderate',
      goalType: 'maintain'
    });
    expect(goals.bmr).toBe(1738);
    expect(goals.baseTdee).toBe(2607);
    expect(goals.targetCalories).toBe(2607);
    expect(goals.targetProteinG).toBe(113); // round(75 * 1.5)
    expect(goals.targetFatG).toBe(68); // round(75 * 0.9)
    expect(goals.targetCarbsG).toBe(386); // round((2607 - 452 - 612) / 4)
  });

  it('recommends muscle_gain macros using baseTdee + 280, 1.8g/kg protein, and 0.9g/kg fat', () => {
    const goals = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 75,
      heightCm: 178,
      age: 26,
      activityLevel: 'active',
      goalType: 'muscle_gain'
    });
    expect(goals.bmr).toBe(1738);
    expect(goals.baseTdee).toBe(2955);
    expect(goals.targetCalories).toBe(3235);
    expect(goals.targetProteinG).toBe(135); // round(75 * 1.8)
    expect(goals.targetFatG).toBe(68); // round(75 * 0.9)
    expect(goals.targetCarbsG).toBe(521); // round((3235 - 540 - 612) / 4)
    expect(goals.targetSodiumMg).toBe(2000);
  });
});
