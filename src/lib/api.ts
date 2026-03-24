import type {
  Gadol,
  ContentPack,
  UserStats,
  GadolSubmission,
  Classroom,
  ClassroomMember,
  GadolCategory,
  GadolRegion,
  GadolEra,
} from "../types";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000";

async function fetchJson<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// ============ GEDOLIM ============

export async function getGedolim(packId?: string): Promise<Gadol[]> {
  const query = packId ? `?packId=${packId}` : "";
  return fetchJson<Gadol[]>(`/api/gedolim${query}`);
}

export async function getGadol(id: string): Promise<Gadol> {
  return fetchJson<Gadol>(`/api/gedolim/${id}`);
}

// ============ PACKS ============

export async function getPacks(): Promise<ContentPack[]> {
  return fetchJson<ContentPack[]>("/api/packs");
}

export async function getPack(id: string): Promise<ContentPack> {
  return fetchJson<ContentPack>(`/api/packs/${id}`);
}

// ============ USER ============

export async function createAnonymousUser(): Promise<{ id: string }> {
  return fetchJson<{ id: string }>("/api/users/anonymous", {
    method: "POST",
  });
}

export async function getUserStats(userId: string): Promise<UserStats> {
  return fetchJson<UserStats>(`/api/users/${userId}/stats`);
}

export async function updateProgress(
  userId: string,
  gadolId: string,
  correct: boolean
): Promise<void> {
  await fetchJson(`/api/users/${userId}/progress`, {
    method: "POST",
    body: JSON.stringify({ gadolId, correct }),
  });
}

export async function getReviewQueue(
  userId: string,
  limit?: number
): Promise<Gadol[]> {
  const query = limit ? `?limit=${limit}` : "";
  return fetchJson<Gadol[]>(`/api/users/${userId}/review-queue${query}`);
}

// ============ SUBMISSIONS ============

export interface SubmissionInput {
  nameHebrew: string;
  nameYiddish?: string;
  nameEnglish: string;
  title?: string;
  primaryAffiliation: string;
  briefBio: string;
  category: GadolCategory;
  region: GadolRegion;
  era: GadolEra;
  photoSource?: string;
  hasPermission: boolean;
}

export async function getUploadUrl(userId: string): Promise<{
  uploadUrl: string;
  fileKey: string;
  photoUrl: string;
}> {
  return fetchJson("/api/submissions/upload-url", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function submitGadol(
  userId: string,
  photoUrl: string,
  data: SubmissionInput
): Promise<GadolSubmission> {
  return fetchJson<GadolSubmission>("/api/submissions", {
    method: "POST",
    body: JSON.stringify({ ...data, userId, photoUrl }),
  });
}

export async function getUserSubmissions(
  userId: string
): Promise<GadolSubmission[]> {
  return fetchJson<GadolSubmission[]>(`/api/submissions/user/${userId}`);
}

// ============ CLASSROOM ============

export async function createClassroom(
  name: string,
  teacherId: string
): Promise<Classroom> {
  return fetchJson<Classroom>("/api/classrooms", {
    method: "POST",
    body: JSON.stringify({ name, teacherId }),
  });
}

export async function joinClassroom(
  joinCode: string,
  userId: string,
  displayName: string
): Promise<{ classroom: Classroom; member: ClassroomMember }> {
  return fetchJson("/api/classrooms/join", {
    method: "POST",
    body: JSON.stringify({ joinCode, userId, displayName }),
  });
}

export async function getLeaderboard(
  classroomId: string,
  period: "weekly" | "monthly" | "all" = "weekly"
): Promise<ClassroomMember[]> {
  return fetchJson<ClassroomMember[]>(
    `/api/classrooms/${classroomId}/leaderboard?period=${period}`
  );
}
