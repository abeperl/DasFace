import type { Gadol, QuizQuestion, QuizResult } from "../types";

/**
 * Shuffles array in place using Fisher-Yates algorithm
 */
function shuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Pick random element from array
 */
function randomPick<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * Generate quiz questions from a pool of Gedolim
 */
export function generateQuiz(
  gedolim: Gadol[],
  questionCount: number = 10
): QuizQuestion[] {
  if (gedolim.length < 4) {
    throw new Error("Need at least 4 Gedolim to generate a quiz");
  }

  // Shuffle and take questionCount Gedolim
  const shuffled = shuffle(gedolim);
  const selected = shuffled.slice(0, Math.min(questionCount, gedolim.length));

  return selected.map((correctGadol) => {
    const choices = generateChoices(correctGadol, gedolim);
    const correctIndex = choices.findIndex((g) => g.id === correctGadol.id);

    return {
      gadol: correctGadol,
      choices,
      correctIndex,
    };
  });
}

/**
 * Generate 4 answer choices for a question
 * Prioritizes "confusable" Gedolim (similar looking) for challenge
 */
function generateChoices(correctGadol: Gadol, allGedolim: Gadol[]): Gadol[] {
  const choices: Gadol[] = [correctGadol];
  const usedIds = new Set([correctGadol.id]);

  // 1. Add confusable Gedolim first (if any)
  if (correctGadol.confusableWith?.length) {
    for (const confusableId of correctGadol.confusableWith) {
      if (choices.length >= 4) break;
      const confusable = allGedolim.find((g) => g.id === confusableId);
      if (confusable && !usedIds.has(confusable.id)) {
        choices.push(confusable);
        usedIds.add(confusable.id);
      }
    }
  }

  // 2. Add Gedolim from same category
  const sameCategory = allGedolim.filter(
    (g) => g.category === correctGadol.category && !usedIds.has(g.id)
  );
  while (choices.length < 4 && sameCategory.length > 0) {
    const picked = randomPick(sameCategory);
    choices.push(picked);
    usedIds.add(picked.id);
    sameCategory.splice(sameCategory.indexOf(picked), 1);
  }

  // 3. Add Gedolim from same region
  const sameRegion = allGedolim.filter(
    (g) => g.region === correctGadol.region && !usedIds.has(g.id)
  );
  while (choices.length < 4 && sameRegion.length > 0) {
    const picked = randomPick(sameRegion);
    choices.push(picked);
    usedIds.add(picked.id);
    sameRegion.splice(sameRegion.indexOf(picked), 1);
  }

  // 4. Fill remaining with any Gedolim
  const remaining = allGedolim.filter((g) => !usedIds.has(g.id));
  while (choices.length < 4 && remaining.length > 0) {
    const picked = randomPick(remaining);
    choices.push(picked);
    usedIds.add(picked.id);
    remaining.splice(remaining.indexOf(picked), 1);
  }

  return shuffle(choices);
}

/**
 * Calculate score for a quiz
 */
export function calculateScore(
  answers: { correct: boolean; timeMs: number }[],
  streakBonus: number = 0
): number {
  let score = 0;
  let currentStreak = 0;

  for (const answer of answers) {
    if (answer.correct) {
      // Base points
      score += 100;

      // Speed bonus (answered in < 3 seconds)
      if (answer.timeMs < 3000) {
        score += 50;
      } else if (answer.timeMs < 5000) {
        score += 25;
      }

      // Streak bonus
      currentStreak++;
      score += currentStreak * 10;
    } else {
      currentStreak = 0;
    }
  }

  // Perfect quiz bonus
  if (answers.every((a) => a.correct)) {
    score += 500;
  }

  // Daily streak bonus (passed in from user stats)
  score += streakBonus * 50;

  return score;
}

/**
 * Generate quiz result summary
 */
export function generateResult(
  questions: QuizQuestion[],
  answers: { choiceIndex: number; timeMs: number }[],
  totalTimeMs: number
): QuizResult {
  const correctAnswers = answers.filter(
    (a, i) => a.choiceIndex === questions[i].correctIndex
  ).length;

  const mistakes = questions
    .filter((q, i) => answers[i].choiceIndex !== q.correctIndex)
    .map((q) => q.gadol);

  const score = calculateScore(
    answers.map((a, i) => ({
      correct: a.choiceIndex === questions[i].correctIndex,
      timeMs: a.timeMs,
    }))
  );

  return {
    totalQuestions: questions.length,
    correctAnswers,
    score,
    timeSpent: totalTimeMs,
    mistakes,
  };
}

/**
 * Get difficulty label
 */
export function getDifficultyLabel(
  difficulty: 1 | 2 | 3,
  language: "en" | "he" | "yi" = "en"
): string {
  const labels = {
    en: { 1: "Easy", 2: "Medium", 3: "Hard" },
    he: { 1: "קל", 2: "בינוני", 3: "קשה" },
    yi: { 1: "גרינג", 2: "מיטל", 3: "שווער" },
  };
  return labels[language][difficulty];
}

/**
 * Get category label
 */
export function getCategoryLabel(
  category: string,
  language: "en" | "he" | "yi" = "en"
): string {
  const labels: Record<string, Record<string, string>> = {
    ROSH_YESHIVA: { en: "Rosh Yeshiva", he: "ראש ישיבה", yi: "ראש ישיבה" },
    ADMOR: { en: "Admor", he: "אדמו״ר", yi: "אדמו״ר" },
    POSEK: { en: "Posek", he: "פוסק", yi: "פוסק" },
    MEKUBAL: { en: "Mekubal", he: "מקובל", yi: "מקובל" },
    RAV: { en: "Rav", he: "רב", yi: "רב" },
    DAYAN: { en: "Dayan", he: "דיין", yi: "דיין" },
    MASHGIACH: { en: "Mashgiach", he: "משגיח", yi: "משגיח" },
    RISHON: { en: "Rishon", he: "ראשון", yi: "ראשון" },
    ACHARON: { en: "Acharon", he: "אחרון", yi: "אחרון" },
  };
  return labels[category]?.[language] || category;
}
