import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { nanoid } from "nanoid";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { enrichGadolBio, extractYears } from "./services/bioEnrichment.js";

const app = new Hono();
const prisma = new PrismaClient();

// S3 client for Railway Object Storage or any S3-compatible
const s3 = new S3Client({
  region: process.env.S3_REGION || "auto",
  endpoint: process.env.S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
  },
});

const BUCKET_NAME = process.env.S3_BUCKET || "dasface-photos";

// Middleware
app.use("*", logger());
app.use(
  "*",
  cors({
    origin: ["*"], // Configure for production
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
  })
);

// ============ HEALTH CHECK ============

app.get("/", (c) => c.json({ status: "ok", app: "DasFace API" }));
app.get("/health", (c) => c.json({ status: "healthy" }));

// ============ GEDOLIM ROUTES ============

// Get all approved Gedolim (with optional pack filter)
app.get("/api/gedolim", async (c) => {
  const packId = c.req.query("packId");

  const gedolim = await prisma.gadol.findMany({
    where: {
      isApproved: true,
      ...(packId && { packId }),
    },
    include: {
      quotes: true,
      pack: {
        select: { id: true, nameEn: true, nameHe: true },
      },
    },
    orderBy: { nameEnglish: "asc" },
  });

  return c.json(gedolim);
});

// Get single Gadol by ID
app.get("/api/gedolim/:id", async (c) => {
  const id = c.req.param("id");

  const gadol = await prisma.gadol.findUnique({
    where: { id },
    include: {
      quotes: true,
      pack: true,
    },
  });

  if (!gadol) {
    return c.json({ error: "Gadol not found" }, 404);
  }

  return c.json(gadol);
});

// ============ CONTENT PACKS ============

// Get all published packs
app.get("/api/packs", async (c) => {
  const packs = await prisma.contentPack.findMany({
    where: { isPublished: true },
    include: {
      _count: {
        select: { gedolim: true },
      },
    },
    orderBy: { releaseDate: "desc" },
  });

  return c.json(packs);
});

// Get pack with Gedolim
app.get("/api/packs/:id", async (c) => {
  const id = c.req.param("id");

  const pack = await prisma.contentPack.findUnique({
    where: { id },
    include: {
      gedolim: {
        where: { isApproved: true },
        include: { quotes: true },
      },
    },
  });

  if (!pack) {
    return c.json({ error: "Pack not found" }, 404);
  }

  return c.json(pack);
});

// ============ USER SUBMISSIONS ============

const submissionSchema = z.object({
  nameHebrew: z.string().min(2),
  nameYiddish: z.string().optional(),
  nameEnglish: z.string().min(2),
  title: z.string().optional(),
  primaryAffiliation: z.string().min(2),
  briefBio: z.string().min(20),
  category: z.enum([
    "ROSH_YESHIVA",
    "ADMOR",
    "POSEK",
    "MEKUBAL",
    "RAV",
    "DAYAN",
    "MASHGIACH",
    "RISHON",
    "ACHARON",
  ]),
  region: z.enum([
    "LITVISH",
    "CHASSIDISH",
    "SEPHARDI",
    "YEKKE",
    "AMERICAN",
    "ISRAELI",
    "MIXED",
  ]),
  era: z.enum(["CONTEMPORARY", "PREVIOUS_GEN", "PRE_WAR", "HISTORICAL"]),
  photoSource: z.string().optional(),
  hasPermission: z.boolean(),
});

// Get presigned URL for photo upload
app.post("/api/submissions/upload-url", async (c) => {
  const body = await c.req.json();
  const userId = body.userId;

  if (!userId) {
    return c.json({ error: "userId required" }, 400);
  }

  const fileKey = `submissions/${userId}/${nanoid()}.jpg`;

  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: fileKey,
    ContentType: "image/jpeg",
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

  return c.json({
    uploadUrl,
    fileKey,
    photoUrl: `${process.env.S3_PUBLIC_URL || process.env.S3_ENDPOINT}/${BUCKET_NAME}/${fileKey}`,
  });
});

// Submit a new Gadol for review
app.post("/api/submissions", async (c) => {
  const body = await c.req.json();

  const result = submissionSchema.safeParse(body);
  if (!result.success) {
    return c.json({ error: "Invalid data", details: result.error }, 400);
  }

  const { userId, photoUrl } = body;
  if (!userId || !photoUrl) {
    return c.json({ error: "userId and photoUrl required" }, 400);
  }

  const submission = await prisma.gadolSubmission.create({
    data: {
      ...result.data,
      photoUrl,
      userId,
    },
  });

  return c.json(submission, 201);
});

// Get user's submissions
app.get("/api/submissions/user/:userId", async (c) => {
  const userId = c.req.param("userId");

  const submissions = await prisma.gadolSubmission.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  return c.json(submissions);
});

// ============ ADMIN: MODERATION ============

// Get pending submissions (admin only)
app.get("/api/admin/submissions/pending", async (c) => {
  // TODO: Add admin auth middleware
  const submissions = await prisma.gadolSubmission.findMany({
    where: { status: "PENDING" },
    include: { user: { select: { id: true, displayName: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });

  return c.json(submissions);
});

// Approve/reject submission
app.post("/api/admin/submissions/:id/review", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const { action, reviewNotes, reviewedBy, packId } = body;

  if (!["approve", "reject", "needs_changes"].includes(action)) {
    return c.json({ error: "Invalid action" }, 400);
  }

  const submission = await prisma.gadolSubmission.findUnique({
    where: { id },
  });

  if (!submission) {
    return c.json({ error: "Submission not found" }, 404);
  }

  if (action === "approve") {
    if (!packId) {
      return c.json({ error: "packId required for approval" }, 400);
    }

    // Auto-enrich bio from Wikipedia, Sefaria, etc.
    console.log(`Enriching bio for ${submission.nameEnglish}...`);
    const enrichment = await enrichGadolBio(
      submission.nameHebrew,
      submission.nameEnglish,
      submission.briefBio
    );
    
    // Extract years if Wikipedia excerpt available
    const years = enrichment.wikipediaExcerpt 
      ? extractYears(enrichment.wikipediaExcerpt) 
      : {};

    // Create the Gadol from submission with enriched data
    const gadol = await prisma.gadol.create({
      data: {
        nameHebrew: submission.nameHebrew,
        nameYiddish: submission.nameYiddish,
        nameEnglish: submission.nameEnglish,
        title: submission.title,
        primaryAffiliation: submission.primaryAffiliation,
        // Use enriched bio if user didn't provide detailed one
        briefBioHe: enrichment.suggestedBioHe || submission.briefBio,
        briefBioEn: submission.briefBio, // TODO: Translation via AI
        photoUrl: submission.photoUrl,
        photoCredit: submission.photoSource,
        category: submission.category,
        region: submission.region,
        era: submission.era,
        // Enriched fields
        wikipediaUrl: enrichment.wikipediaUrl,
        seforiaUrl: enrichment.seforiaUrl,
        famousSefarim: enrichment.famousSefarim || [],
        birthYear: years.birth,
        deathYear: years.death,
        packId,
        isApproved: true,
        submittedBy: submission.userId,
        approvedBy: reviewedBy,
        approvedAt: new Date(),
      },
    });
    
    console.log(`Created Gadol ${gadol.id} with enrichment:`, {
      wikipedia: enrichment.wikipediaUrl,
      seforia: enrichment.seforiaUrl,
      sefarim: enrichment.famousSefarim?.length || 0,
    });

    // Update submission with approved status
    await prisma.gadolSubmission.update({
      where: { id },
      data: {
        status: "APPROVED",
        reviewNotes,
        reviewedBy,
        reviewedAt: new Date(),
        gadolId: gadol.id,
      },
    });

    return c.json({ success: true, gadol });
  }

  // Reject or needs changes
  await prisma.gadolSubmission.update({
    where: { id },
    data: {
      status: action === "reject" ? "REJECTED" : "NEEDS_CHANGES",
      reviewNotes,
      reviewedBy,
      reviewedAt: new Date(),
    },
  });

  return c.json({ success: true });
});

// ============ USER & PROGRESS ============

// Create or get anonymous user
app.post("/api/users/anonymous", async (c) => {
  const user = await prisma.user.create({
    data: {},
  });

  return c.json(user, 201);
});

// Get user stats
app.get("/api/users/:id/stats", async (c) => {
  const id = c.req.param("id");

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          progress: true,
          purchases: true,
        },
      },
    },
  });

  if (!user) {
    return c.json({ error: "User not found" }, 404);
  }

  const masteredCount = await prisma.userProgress.count({
    where: {
      userId: id,
      interval: { gte: 21 }, // 21+ days interval = mastered
    },
  });

  return c.json({
    totalQuizzes: user.totalQuizzes,
    totalCorrect: user.totalCorrect,
    currentStreak: user.currentStreak,
    longestStreak: user.longestStreak,
    gedolimLearned: user._count.progress,
    gedolimMastered: masteredCount,
    packsOwned: user._count.purchases,
  });
});

// Update progress after quiz
app.post("/api/users/:userId/progress", async (c) => {
  const userId = c.req.param("userId");
  const body = await c.req.json();
  const { gadolId, correct } = body;

  // SM-2 quality score based on correct/incorrect
  const quality = correct ? 4 : 1;

  const existing = await prisma.userProgress.findUnique({
    where: { userId_gadolId: { userId, gadolId } },
  });

  if (existing) {
    // Update existing progress with SM-2
    let newEF =
      existing.easeFactor +
      (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    newEF = Math.max(1.3, newEF);

    let newInterval: number;
    if (quality < 3) {
      newInterval = 1;
    } else if (existing.interval === 0) {
      newInterval = 1;
    } else if (existing.interval === 1) {
      newInterval = 6;
    } else {
      newInterval = Math.round(existing.interval * newEF);
    }

    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + newInterval);

    await prisma.userProgress.update({
      where: { id: existing.id },
      data: {
        timesSeen: { increment: 1 },
        timesCorrect: correct ? { increment: 1 } : undefined,
        timesIncorrect: !correct ? { increment: 1 } : undefined,
        lastSeen: new Date(),
        easeFactor: newEF,
        interval: newInterval,
        nextReview,
      },
    });
  } else {
    // Create new progress
    await prisma.userProgress.create({
      data: {
        userId,
        gadolId,
        timesSeen: 1,
        timesCorrect: correct ? 1 : 0,
        timesIncorrect: correct ? 0 : 1,
        easeFactor: 2.5,
        interval: correct ? 1 : 0,
        nextReview: new Date(Date.now() + (correct ? 86400000 : 0)),
      },
    });
  }

  // Update user stats
  await prisma.user.update({
    where: { id: userId },
    data: {
      totalQuizzes: { increment: 1 },
      totalCorrect: correct ? { increment: 1 } : undefined,
      lastActiveAt: new Date(),
    },
  });

  return c.json({ success: true });
});

// Get Gedolim due for review
app.get("/api/users/:userId/review-queue", async (c) => {
  const userId = c.req.param("userId");
  const limit = parseInt(c.req.query("limit") || "10");

  const dueForReview = await prisma.userProgress.findMany({
    where: {
      userId,
      nextReview: { lte: new Date() },
    },
    include: {
      gadol: {
        include: { quotes: true },
      },
    },
    orderBy: { nextReview: "asc" },
    take: limit,
  });

  return c.json(dueForReview.map((p) => p.gadol));
});

// ============ CLASSROOM ============

// Create classroom
app.post("/api/classrooms", async (c) => {
  const body = await c.req.json();
  const { name, teacherId } = body;

  if (!name || !teacherId) {
    return c.json({ error: "name and teacherId required" }, 400);
  }

  const joinCode = nanoid(6).toUpperCase();

  const classroom = await prisma.classroom.create({
    data: {
      name,
      teacherId,
      joinCode,
    },
  });

  return c.json(classroom, 201);
});

// Join classroom
app.post("/api/classrooms/join", async (c) => {
  const body = await c.req.json();
  const { joinCode, userId, displayName } = body;

  if (!joinCode || !userId || !displayName) {
    return c.json({ error: "joinCode, userId, displayName required" }, 400);
  }

  const classroom = await prisma.classroom.findUnique({
    where: { joinCode: joinCode.toUpperCase() },
  });

  if (!classroom || !classroom.isActive) {
    return c.json({ error: "Classroom not found or inactive" }, 404);
  }

  const member = await prisma.classroomMember.upsert({
    where: { classroomId_userId: { classroomId: classroom.id, userId } },
    create: {
      classroomId: classroom.id,
      userId,
      displayName,
    },
    update: {
      displayName,
    },
  });

  return c.json({ classroom, member });
});

// Get classroom leaderboard
app.get("/api/classrooms/:id/leaderboard", async (c) => {
  const id = c.req.param("id");
  const period = c.req.query("period") || "weekly";

  const orderBy =
    period === "monthly"
      ? { monthlyScore: "desc" as const }
      : period === "all"
        ? { allTimeScore: "desc" as const }
        : { weeklyScore: "desc" as const };

  const members = await prisma.classroomMember.findMany({
    where: { classroomId: id },
    orderBy,
    take: 50,
  });

  return c.json(members);
});

// ============ BIO ENRICHMENT ============

// Manually enrich a Gadol's bio (for existing entries)
app.post("/api/admin/gedolim/:id/enrich", async (c) => {
  const id = c.req.param("id");
  
  const gadol = await prisma.gadol.findUnique({ where: { id } });
  if (!gadol) {
    return c.json({ error: "Gadol not found" }, 404);
  }
  
  console.log(`Enriching bio for ${gadol.nameEnglish}...`);
  const enrichment = await enrichGadolBio(
    gadol.nameHebrew,
    gadol.nameEnglish,
    gadol.briefBioHe
  );
  
  const years = enrichment.wikipediaExcerpt 
    ? extractYears(enrichment.wikipediaExcerpt) 
    : {};
  
  const updated = await prisma.gadol.update({
    where: { id },
    data: {
      wikipediaUrl: enrichment.wikipediaUrl || gadol.wikipediaUrl,
      seforiaUrl: enrichment.seforiaUrl || gadol.seforiaUrl,
      famousSefarim: enrichment.famousSefarim?.length 
        ? enrichment.famousSefarim 
        : gadol.famousSefarim,
      birthYear: years.birth || gadol.birthYear,
      deathYear: years.death || gadol.deathYear,
      // Only update bio if it was auto-generated and we have better data
      briefBioHe: (!gadol.briefBioHe || gadol.briefBioHe.length < 50) && enrichment.suggestedBioHe
        ? enrichment.suggestedBioHe
        : gadol.briefBioHe,
    },
  });
  
  return c.json({
    success: true,
    enrichment: {
      wikipediaUrl: updated.wikipediaUrl,
      seforiaUrl: updated.seforiaUrl,
      famousSefarim: updated.famousSefarim,
      birthYear: updated.birthYear,
      deathYear: updated.deathYear,
    },
  });
});

// Bulk enrich all Gedolim missing Wikipedia links
app.post("/api/admin/gedolim/enrich-all", async (c) => {
  const gedolim = await prisma.gadol.findMany({
    where: {
      isApproved: true,
      wikipediaUrl: null,
    },
    take: 50, // Process in batches
  });
  
  const results = [];
  
  for (const gadol of gedolim) {
    try {
      const enrichment = await enrichGadolBio(
        gadol.nameHebrew,
        gadol.nameEnglish
      );
      
      if (enrichment.wikipediaUrl || enrichment.seforiaUrl) {
        await prisma.gadol.update({
          where: { id: gadol.id },
          data: {
            wikipediaUrl: enrichment.wikipediaUrl,
            seforiaUrl: enrichment.seforiaUrl,
            famousSefarim: enrichment.famousSefarim || gadol.famousSefarim,
          },
        });
        
        results.push({
          id: gadol.id,
          name: gadol.nameEnglish,
          status: "enriched",
          wikipedia: !!enrichment.wikipediaUrl,
          seforia: !!enrichment.seforiaUrl,
        });
      } else {
        results.push({
          id: gadol.id,
          name: gadol.nameEnglish,
          status: "not_found",
        });
      }
      
      // Rate limit to avoid hammering Wikipedia
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      results.push({
        id: gadol.id,
        name: gadol.nameEnglish,
        status: "error",
        error: String(error),
      });
    }
  }
  
  return c.json({
    processed: results.length,
    enriched: results.filter(r => r.status === "enriched").length,
    results,
  });
});

// ============ START SERVER ============

const port = parseInt(process.env.PORT || "3000");

console.log(`🚀 DasFace API starting on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
