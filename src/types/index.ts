// ============ GEDOLIM ============

export type GadolCategory =
  | "ROSH_YESHIVA"
  | "ADMOR"
  | "POSEK"
  | "MEKUBAL"
  | "RAV"
  | "DAYAN"
  | "MASHGIACH"
  | "RISHON"
  | "ACHARON";

export type GadolRegion =
  | "LITVISH"
  | "CHASSIDISH"
  | "SEPHARDI"
  | "YEKKE"
  | "AMERICAN"
  | "ISRAELI"
  | "MIXED";

export type GadolEra =
  | "CONTEMPORARY"
  | "PREVIOUS_GEN"
  | "PRE_WAR"
  | "HISTORICAL";

export interface Quote {
  id: string;
  textHe: string;
  textEn: string;
  textYi?: string;
  source?: string;
}

export interface Gadol {
  id: string;
  nameHebrew: string;
  nameYiddish?: string;
  nameEnglish: string;
  title?: string;
  birthYear?: number;
  deathYear?: number;
  birthPlace?: string;
  primaryAffiliation: string;
  photoUrl: string;
  photoCredit?: string;
  briefBioHe: string;
  briefBioEn: string;
  briefBioYi?: string;
  category: GadolCategory;
  region: GadolRegion;
  era: GadolEra;
  difficulty: 1 | 2 | 3;
  famousSefarim: string[];
  confusableWith: string[];
  packId: string;
  quotes: Quote[];
}

// ============ CONTENT PACKS ============

export interface ContentPack {
  id: string;
  nameHe: string;
  nameEn: string;
  nameYi?: string;
  descriptionHe: string;
  descriptionEn: string;
  coverImageUrl: string;
  isFree: boolean;
  priceUsd?: number;
  revenueCatId?: string;
  sponsorName?: string;
  sponsorLogo?: string;
  sponsorDedication?: string;
  version: number;
  isPublished: boolean;
  gedolimCount?: number;
  gedolim?: Gadol[];
}

// ============ USER ============

export type UserRole = "USER" | "TEACHER" | "ADMIN";

export interface User {
  id: string;
  email?: string;
  displayName?: string;
  role: UserRole;
  totalQuizzes: number;
  totalCorrect: number;
  currentStreak: number;
  longestStreak: number;
}

export interface UserStats {
  totalQuizzes: number;
  totalCorrect: number;
  currentStreak: number;
  longestStreak: number;
  gedolimLearned: number;
  gedolimMastered: number;
  packsOwned: number;
}

// ============ QUIZ ============

export interface QuizQuestion {
  gadol: Gadol;
  choices: Gadol[];
  correctIndex: number;
}

export interface QuizResult {
  totalQuestions: number;
  correctAnswers: number;
  score: number;
  timeSpent: number;
  mistakes: Gadol[];
}

// ============ SUBMISSIONS ============

export type SubmissionStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_CHANGES";

export interface GadolSubmission {
  id: string;
  nameHebrew: string;
  nameYiddish?: string;
  nameEnglish: string;
  title?: string;
  primaryAffiliation: string;
  briefBio: string;
  category: GadolCategory;
  region: GadolRegion;
  era: GadolEra;
  photoUrl: string;
  photoSource?: string;
  hasPermission: boolean;
  status: SubmissionStatus;
  reviewNotes?: string;
  userId: string;
  createdAt: string;
}

// ============ CLASSROOM ============

export interface Classroom {
  id: string;
  name: string;
  joinCode: string;
  teacherId: string;
  isActive: boolean;
  showNames: boolean;
}

export interface ClassroomMember {
  id: string;
  classroomId: string;
  userId: string;
  displayName: string;
  weeklyScore: number;
  monthlyScore: number;
  allTimeScore: number;
}

// ============ LOCALIZATION ============

export type Language = "he" | "en" | "yi";

export interface LocalizedString {
  he: string;
  en: string;
  yi?: string;
}
