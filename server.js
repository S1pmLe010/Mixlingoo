
import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "node:crypto";

import {
  connectDB,
  User,
  saveChallenge,
  finishChallenge,
  cancelChallenge,
  setInterfaceLanguage,
  setUserLanguage,
  setLanguageLevel,
  activeStreak
} from "./database.js";

import {
  generateChallenge,
  checkAnswer
} from "./ai.js";

const app = express();

const PORT = process.env.PORT || 5000;
const BOT_TOKEN = process.env.BOT_TOKEN;

if (!BOT_TOKEN) {
  throw new Error("BOT_TOKEN .env faylida topilmadi.");
}

app.use(express.json({ limit: "20kb" }));

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(process.env.WEB_APP_URL || "")
    .split(",")
    .map(url => url.trim())
    .filter(Boolean)
];

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("CORS: Origin ruxsat etilmagan."));
  }
}));

// ==========================================
// TELEGRAM MINI APP AUTHENTICATION
// ==========================================

function verifyTelegramInitData(initData) {
  if (!initData || typeof initData !== "string") {
    throw new Error("Telegram initData topilmadi.");
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");

  if (!receivedHash) {
    throw new Error("Telegram hash topilmadi.");
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(BOT_TOKEN)
    .digest();

  const calculatedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const receivedBuffer = Buffer.from(receivedHash, "hex");
  const calculatedBuffer = Buffer.from(calculatedHash, "hex");

  if (
    receivedBuffer.length !== calculatedBuffer.length ||
    !crypto.timingSafeEqual(receivedBuffer, calculatedBuffer)
  ) {
    throw new Error("Telegram ma'lumotlari haqiqiy emas.");
  }

  const authDate = Number(params.get("auth_date"));
  const currentTime = Math.floor(Date.now() / 1000);

  if (
    !Number.isFinite(authDate) ||
    authDate > currentTime + 60 ||
    currentTime - authDate > 86400
  ) {
    throw new Error("Telegram sessiyasi eskirgan. Mini App'ni qayta oching.");
  }

  const telegramUser = JSON.parse(params.get("user") || "{}");

  if (!telegramUser.id) {
    throw new Error("Telegram foydalanuvchisi aniqlanmadi.");
  }

  return {
    id: String(telegramUser.id),
    username: telegramUser.username || "",
    firstName: telegramUser.first_name || "User"
  };
}

// ==========================================
// AUTH MIDDLEWARE
// ==========================================

async function authenticate(req, res, next) {
  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("tma ")) {
      return res.status(401).json({
        success: false,
        message: "Telegram authentication talab qilinadi."
      });
    }

    const initData = authorization.slice(4);
    const telegramUser = verifyTelegramInitData(initData);

    const user = await User.findOneAndUpdate(
      { telegramId: telegramUser.id },
      {
        $set: {
          username: telegramUser.username,
          firstName: telegramUser.firstName
        },
        $setOnInsert: {
          telegramId: telegramUser.id,
          languageLevels: {}
        }
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true
      }
    );

    req.telegramUser = telegramUser;
    req.dbUser = user;

    next();
  } catch (error) {
    console.error("Authentication error:", error.message);

    return res.status(401).json({
      success: false,
      message: "Telegram authentication muvaffaqiyatsiz."
    });
  }
}

app.use("/api", (req, res, next) => {
  if (req.path === "/health") {
    return next();
  }

  return authenticate(req, res, next);
});

// ==========================================
// AI RATE LIMIT
// ==========================================

// Gemini kvotasini himoya qilish: har bir foydalanuvchi uchun
// bir vaqtda bitta AI so'rovi va soatiga cheklangan son.
const AI_REQUESTS_PER_HOUR = Number(process.env.AI_REQUESTS_PER_HOUR) || 30;
const HOUR_MS = 60 * 60 * 1000;
const aiUsage = new Map();
const aiInProgress = new Set();

function aiLimit(req, res, next) {
  const id = req.telegramUser.id;
  const now = Date.now();

  if (aiInProgress.has(id)) {
    return res.status(429).json({
      success: false,
      message: "Avvalgi so'rov tugashini kuting."
    });
  }

  const recent = (aiUsage.get(id) || [])
    .filter(time => now - time < HOUR_MS);

  if (recent.length >= AI_REQUESTS_PER_HOUR) {
    aiUsage.set(id, recent);

    return res.status(429).json({
      success: false,
      message: "So'rovlar limiti tugadi. Birozdan keyin urinib ko'ring."
    });
  }

  recent.push(now);
  aiUsage.set(id, recent);
  aiInProgress.add(id);

  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      aiInProgress.delete(id);
    }
  };

  res.on("finish", release);
  res.on("close", release);

  next();
}

// Eski yozuvlarni vaqti-vaqti bilan tozalash (xotira o'smasligi uchun).
setInterval(() => {
  const now = Date.now();

  for (const [id, times] of aiUsage) {
    if (!times.some(time => now - time < HOUR_MS)) {
      aiUsage.delete(id);
    }
  }
}, 10 * 60 * 1000).unref();

// ==========================================
// HELPERS
// ==========================================

function publicChallenge(challenge) {
  if (!challenge) return null;

  return {
    text: challenge.text,
    topic: challenge.topic,
    difficulty: challenge.difficulty,
    cefrLevel: challenge.cefrLevel,
    languageLevels: challenge.languageLevels,
    languageMode: challenge.languageMode,
    mixSelection: challenge.mixSelection,
    source: challenge.source,
    createdAt: challenge.createdAt
  };
}

function publicProfile(user) {
  return {
    telegramId: user.telegramId,
    username: user.username,
    firstName: user.firstName,
    interfaceLanguage: user.interfaceLanguage,
    languageLevels: user.languageLevels || {},
    selectedMode: user.selectedMode,
    selectedMix: user.selectedMix,
    completedChallenges: user.completedChallenges,
    totalScore: user.totalScore,
    streak: activeStreak(user),
    bestStreak: user.bestStreak || 0,
    remindersEnabled: user.remindersEnabled !== false,
    currentChallenge: publicChallenge(user.currentChallenge),
    createdAt: user.createdAt
  };
}

function getStatistics(user) {
  const completed = user.completedChallenges || 0;
  const totalScore = user.totalScore || 0;

  return {
    completedChallenges: completed,
    totalScore,
    averageScore: completed
      ? Math.round(totalScore / completed)
      : 0,
    bestScore: Math.max(
      0,
      ...(user.history || []).map(item => Number(item.score) || 0)
    ),
    streak: activeStreak(user),
    bestStreak: user.bestStreak || 0,
    vocabularyCount: (user.vocabulary || []).length
  };
}

function validLanguage(language) {
  return ["uz", "en", "ru"].includes(language);
}

function validLevel(level) {
  return ["A1", "A2", "B1", "B2", "C1"].includes(level);
}

// ==========================================
// HEALTH
// ==========================================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "MIXLINGO API is running."
  });
});

// ==========================================
// DASHBOARD
// ==========================================

app.get("/api/dashboard", async (req, res) => {
  const user = req.dbUser;

  res.json({
    success: true,
    profile: publicProfile(user),
    statistics: getStatistics(user),
    recentHistory: (user.history || [])
      .slice(-5)
      .reverse()
  });
});

// ==========================================
// PROFILE
// ==========================================

app.get("/api/profile", (req, res) => {
  res.json({
    success: true,
    profile: publicProfile(req.dbUser)
  });
});

app.patch("/api/profile/interface-language", async (req, res) => {
  const { language } = req.body;

  if (!["uz", "en", "ru"].includes(language)) {
    return res.status(400).json({
      success: false,
      message: "Noto'g'ri interfeys tili."
    });
  }

  const user = await setInterfaceLanguage(
    req.telegramUser.id,
    language
  );

  res.json({
    success: true,
    profile: publicProfile(user)
  });
});

app.patch("/api/profile/language-level", async (req, res) => {
  const { language, level } = req.body;

  if (!validLanguage(language) || !validLevel(level)) {
    return res.status(400).json({
      success: false,
      message: "Til yoki CEFR darajasi noto'g'ri."
    });
  }

  const user = await setLanguageLevel(
    req.telegramUser.id,
    language,
    level
  );

  res.json({
    success: true,
    profile: publicProfile(user)
  });
});

app.patch("/api/profile/language-mode", async (req, res) => {
  const { mode, mixSelection = "random" } = req.body;

  const validModes = ["uz", "en", "ru", "mix"];
  const validMixes = ["uz_en", "uz_ru", "en_ru", "random"];

  if (
    !validModes.includes(mode) ||
    !validMixes.includes(mixSelection)
  ) {
    return res.status(400).json({
      success: false,
      message: "Til rejimi noto'g'ri."
    });
  }

  const user = await setUserLanguage(
    req.telegramUser.id,
    mode,
    mixSelection
  );

  res.json({
    success: true,
    profile: publicProfile(user)
  });
});

// ==========================================
// CHALLENGE GENERATION
// ==========================================

app.post("/api/challenges/generate", aiLimit, async (req, res) => {
  const user = req.dbUser;

  const mode = req.body.mode || user.selectedMode || "mix";
  const mixSelection =
    req.body.mixSelection || user.selectedMix || "random";

  const topic = typeof req.body.topic === "string"
    ? req.body.topic.trim()
    : "";

  const validModes = ["uz", "en", "ru", "mix"];
  const validMixes = ["uz_en", "uz_ru", "en_ru", "random"];

  if (!validModes.includes(mode) || !validMixes.includes(mixSelection)) {
    return res.status(400).json({
      success: false,
      message: "Til rejimi noto'g'ri."
    });
  }

  if (topic.length > 100) {
    return res.status(400).json({
      success: false,
      message: "Mavzu 100 belgidan oshmasligi kerak."
    });
  }

  const levels = user.languageLevels || {};

  const challenge = await generateChallenge(
    mode,
    mixSelection,
    levels,
    topic
  );

  await saveChallenge(user.telegramId, challenge);

  res.json({
    success: true,
    challenge: publicChallenge(challenge)
  });
});

// ==========================================
// CHALLENGE SUBMISSION
// ==========================================

app.post("/api/challenges/submit", aiLimit, async (req, res) => {
  const user = req.dbUser;
  const answer = typeof req.body.answer === "string"
    ? req.body.answer.trim()
    : "";

  if (!answer) {
    return res.status(400).json({
      success: false,
      message: "Javob bo'sh bo'lishi mumkin emas."
    });
  }

  if (answer.length > 3500) {
    return res.status(400).json({
      success: false,
      message: "Javob juda uzun."
    });
  }

  const challenge = user.currentChallenge;

  if (!challenge?.text) {
    return res.status(400).json({
      success: false,
      message: "Faol challenge topilmadi."
    });
  }

  const result = await checkAnswer(challenge, answer);

  const completedResult = {
    ...result,
    challengeText: challenge.text,
    topic: challenge.topic || "",
    difficulty: challenge.difficulty || "Medium",
    cefrLevel: challenge.cefrLevel || "B1",
    languageLevels: challenge.languageLevels || {},
    languageMode: challenge.languageMode || "mix"
  };

  const updatedUser = await finishChallenge(
    user.telegramId,
    answer,
    completedResult
  );

  if (!updatedUser) {
    return res.status(409).json({
      success: false,
      message: "Challenge allaqachon yakunlangan yoki o'zgargan."
    });
  }

  res.json({
    success: true,
    result: completedResult,
    statistics: getStatistics(updatedUser)
  });
});

// ==========================================
// CANCEL CHALLENGE
// ==========================================

app.delete("/api/challenges/current", async (req, res) => {
  await cancelChallenge(req.telegramUser.id);

  res.json({
    success: true,
    message: "Challenge bekor qilindi."
  });
});

// ==========================================
// STATISTICS
// ==========================================

app.get("/api/statistics", (req, res) => {
  res.json({
    success: true,
    statistics: getStatistics(req.dbUser)
  });
});

// ==========================================
// HISTORY
// ==========================================

app.get("/api/history", (req, res) => {
  const history = (req.dbUser.history || [])
    .slice()
    .reverse();

  res.json({
    success: true,
    history
  });
});

// ==========================================
// VOCABULARY
// ==========================================

app.get("/api/vocabulary", (req, res) => {
  const vocabularyMap = new Map();

  const add = (word, createdAt) => {
    if (!word?.word) return;

    const key = word.word.trim().toLowerCase();

    if (!vocabularyMap.has(key)) {
      const plain = word.toObject?.() || word;

      vocabularyMap.set(key, {
        word: plain.word,
        language: plain.language,
        meaningUz: plain.meaningUz,
        example: plain.example,
        createdAt: plain.createdAt || createdAt
      });
    }
  };

  // Yangi doimiy lug'at (eng yangisi birinchi).
  for (const word of [...(req.dbUser.vocabulary || [])].reverse()) {
    add(word);
  }

  // Eski foydalanuvchilar uchun: history ichidagi so'zlar ham qo'shiladi.
  for (const item of [...(req.dbUser.history || [])].reverse()) {
    for (const word of item.vocabulary || []) {
      add(word, item.createdAt);
    }
  }

  res.json({
    success: true,
    vocabulary: [...vocabularyMap.values()]
  });
});

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((error, req, res, next) => {
  console.error("API error:", error);

  res.status(500).json({
    success: false,
    message: "Serverda xatolik yuz berdi."
  });
});

// ==========================================
// START SERVER
// ==========================================

async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`MIXLINGO API: http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Server start error:", error);
    process.exit(1);
  }
}

startServer();
