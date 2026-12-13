import { describe, expect, it } from 'vitest';
import { PRESET_FOODS } from './presetFoods';
import {
  IFBB_PREP_RECIPES,
  RECIPE_SCENARIO_OPTIONS,
  recommendMealsForGap
} from './recommendedRecipes';

describe('Smart Gap-Scaled Recipe Engine (Home-Style + IFBB Pro)', () => {
  it('defines 28 unique recipes (10 home_tasty + 18 ifbb_pro) whose every foodId resolves in PRESET_FOODS', () => {
    expect(IFBB_PREP_RECIPES).toHaveLength(28);

    const ids = IFBB_PREP_RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(28);

    const homeRecipes = IFBB_PREP_RECIPES.filter((r) => r.style === 'home_tasty');
    const ifbbRecipes = IFBB_PREP_RECIPES.filter((r) => r.style === 'ifbb_pro');
    expect(homeRecipes).toHaveLength(10);
    expect(ifbbRecipes).toHaveLength(18);

    const presetFoodMap = new Map(PRESET_FOODS.map((f) => [f.id, f]));
    for (const recipe of IFBB_PREP_RECIPES) {
      expect(recipe.title.trim().length).toBeGreaterThan(0);
      expect(recipe.athleteInspiration.trim().length).toBeGreaterThan(0);
      expect(recipe.antiDryTip.trim().length).toBeGreaterThan(0);
      expect(recipe.prepMinutes).toBeGreaterThan(0);
      expect(recipe.steps.length).toBeGreaterThanOrEqual(2);
      expect(recipe.ingredients.length).toBeGreaterThanOrEqual(3);
      expect(recipe.dietTags.length).toBeGreaterThanOrEqual(1);

      for (const ing of recipe.ingredients) {
        expect(presetFoodMap.has(ing.foodId), `Missing foodId ${ing.foodId} in ${recipe.id}`).toBe(
          true
        );
        expect(ing.baseGrams).toBeGreaterThan(0);
      }
    }

    expect(RECIPE_SCENARIO_OPTIONS.map((o) => o.id)).toEqual([
      'all',
      'pre_workout',
      'post_workout',
      'low_carb_cut',
      'monster_mash',
      'quick_breakfast'
    ]);
  });

  it('scales raw protein and carb grams up or down based on remaining daily macro gaps', () => {
    const bigGapPlans = recommendMealsForGap({
      remainingProteinG: 65,
      remainingCarbsG: 95,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'post_workout',
      scaleToGap: true
    });
    const smallGapPlans = recommendMealsForGap({
      remainingProteinG: 28,
      remainingCarbsG: 25,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'post_workout',
      scaleToGap: true
    });

    const bigTilapia = bigGapPlans.find((p) => p.recipe.id === 'ifbb-derek-tilapia-rice-asparagus');
    const smallTilapia = smallGapPlans.find(
      (p) => p.recipe.id === 'ifbb-derek-tilapia-rice-asparagus'
    );
    expect(bigTilapia).toBeDefined();
    expect(smallTilapia).toBeDefined();
    if (!bigTilapia || !smallTilapia) return;

    expect(bigTilapia.proteinG).toBeGreaterThan(smallTilapia.proteinG);
    expect(bigTilapia.carbsG).toBeGreaterThan(smallTilapia.carbsG);
    expect(bigTilapia.potassiumMg).toBeGreaterThan(smallTilapia.potassiumMg);
    expect(bigTilapia.potassiumMg).toBeGreaterThan(0);
    expect(bigTilapia.items.every((item) => typeof item.potassiumMg === 'number')).toBe(true);
    expect(bigTilapia.items.some((item) => (item.potassiumMg ?? 0) > 0)).toBe(true);
    expect(bigTilapia.isGapScaled).toBe(true);
    expect(bigTilapia.sodiumTrimmed).toBe(false);

    // Check sorting order is descending by matchScore
    for (let i = 1; i < bigGapPlans.length; i += 1) {
      expect(bigGapPlans[i - 1].matchScore).toBeGreaterThanOrEqual(bigGapPlans[i].matchScore);
    }
  });

  it('triggers sodiumTrimmed and halves salty seasoning grams when remainingSodiumMg < 400', () => {
    const normalPlans = recommendMealsForGap({
      remainingProteinG: 45,
      remainingCarbsG: 60,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'all',
      scaleToGap: true
    });
    const lowSodiumPlans = recommendMealsForGap({
      remainingProteinG: 45,
      remainingCarbsG: 60,
      remainingFatG: 15,
      remainingSodiumMg: 250,
      scenario: 'all',
      scaleToGap: true
    });

    const normalThai = normalPlans.find((p) => p.recipe.id === 'ifbb-cn-thai-shredded-chicken');
    const lowSodiumThai = lowSodiumPlans.find(
      (p) => p.recipe.id === 'ifbb-cn-thai-shredded-chicken'
    );
    expect(normalThai).toBeDefined();
    expect(lowSodiumThai).toBeDefined();
    if (!normalThai || !lowSodiumThai) return;

    expect(normalThai.sodiumTrimmed).toBe(false);
    expect(lowSodiumThai.sodiumTrimmed).toBe(true);
    expect(lowSodiumThai.sodiumMg).toBeLessThan(normalThai.sodiumMg);
    expect(lowSodiumThai.matchReason).toContain('控钠减盐模式');

    // Soy sauce should be halved from 10g -> 5g
    const normalSoy = normalThai.items.find((i) => i.name.includes('生抽'));
    const lowSoy = lowSodiumThai.items.find((i) => i.name.includes('生抽'));
    expect(normalSoy?.amountDesc).toBe('10g');
    expect(lowSoy?.amountDesc).toBe('5g');
  });

  it('keeps post_workout recipes low-fat and tagged post_workout', () => {
    const postPlans = recommendMealsForGap({
      remainingProteinG: 48,
      remainingCarbsG: 70,
      remainingFatG: 10,
      remainingSodiumMg: 1000,
      scenario: 'post_workout',
      scaleToGap: true
    });

    expect(postPlans.length).toBeGreaterThanOrEqual(4);
    for (const plan of postPlans) {
      expect(plan.recipe.scenario).toBe('post_workout');
      expect(plan.recipe.timingTag).toBe('post_workout');
      expect(plan.fatG).toBeLessThanOrEqual(8);
    }
  });

  it('returns unscaled base recipe macros when scaleToGap is false', () => {
    const unscaled = recommendMealsForGap({
      remainingProteinG: 20,
      remainingCarbsG: 10,
      remainingFatG: 5,
      remainingSodiumMg: 200,
      scenario: 'pre_workout',
      scaleToGap: false
    });
    expect(unscaled.length).toBeGreaterThanOrEqual(3);
    for (const plan of unscaled) {
      expect(plan.isGapScaled).toBe(false);
      expect(plan.sodiumTrimmed).toBe(false);
    }
  });

  it('filters by styleFilter="home_tasty" returning only home-style dishes with zero supplement recipes', () => {
    const homePlans = recommendMealsForGap({
      remainingProteinG: 45,
      remainingCarbsG: 65,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'all',
      scaleToGap: true,
      styleFilter: 'home_tasty'
    });

    expect(homePlans).toHaveLength(10);
    for (const plan of homePlans) {
      expect(plan.recipe.style).toBe('home_tasty');
      expect(plan.recipe.dietTags).not.toContain('supplement');
    }
  });

  it('excludes all seafood and supplement recipes when excludeTags=["seafood", "supplement"]', () => {
    const filtered = recommendMealsForGap({
      remainingProteinG: 45,
      remainingCarbsG: 65,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'all',
      scaleToGap: true,
      excludeTags: ['seafood', 'supplement']
    });

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThan(IFBB_PREP_RECIPES.length);
    for (const plan of filtered) {
      expect(plan.recipe.dietTags).not.toContain('seafood');
      expect(plan.recipe.dietTags).not.toContain('supplement');
    }
  });

  it('hides exact recipes listed in excludedRecipeIds', () => {
    const hiddenId = 'home-tomato-egg-rice';
    const plans = recommendMealsForGap({
      remainingProteinG: 45,
      remainingCarbsG: 65,
      remainingFatG: 15,
      remainingSodiumMg: 1200,
      scenario: 'all',
      scaleToGap: true,
      excludedRecipeIds: [hiddenId]
    });

    expect(plans).toHaveLength(27);
    expect(plans.some((p) => p.recipe.id === hiddenId)).toBe(false);
  });
});
