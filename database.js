
import "dotenv/config";
import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  telegramId: {
    type: String,
    required: true,
    unique: true
  },

  username: { type: String, default: "" },
  firstName: { type: String, default: "User" },

  interfaceLanguage: {
    type: String,
    enum: ["uz", "en", "ru"],
    default: null
  },

  // Har bir tilning CEFR darajasi alohida saqlanadi.
  languageLevels: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },

  selectedMode: {
    type: String,
    default: "mix"
  },

  selectedMix: {
    type: String,
    default: "random"
  },

  completedChallenges: {
    type: Number,
    default: 0
  },

  totalScore: {
    type: Number,
    default: 0
  },

  // Kunlik streak (Asia/Tashkent sanasi bo'yicha, "YYYY-MM-DD").
  streak: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
  lastActiveDate: { type: String, default: null },

  // Kunlik eslatma.
  remindersEnabled: { type: Boolean, default: true },
  lastReminderDate: { type: String, default: null },

  // Doimiy lug'at: history 30 ta bilan cheklangani uchun so'zlar
  // alohida saqlanadi va yo'qolib ketmaydi.
  vocabulary: [{
    _id: false,
    word: String,
    language: String,
    meaningUz: String,
    example: String,
    createdAt: { type: Date, default: Date.now }
  }],

  currentChallenge: {
    text: String,
    topic: String,
    difficulty: String,
    cefrLevel: String,
    languageLevels: mongoose.Schema.Types.Mixed,
    answerKey: mongoose.Schema.Types.Mixed,
    source: String,
    languageMode: String,
    mixSelection: String,
    createdAt: Date
  },

  lastResult: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },

  history: [{
    text: String,
    answer: String,
    score: Number,
    breakdown: mongoose.Schema.Types.Mixed,
    feedback: String,
    idealAnswer: String,
    correct: mongoose.Schema.Types.Mixed,
    missed: mongoose.Schema.Types.Mixed,
    vocabulary: mongoose.Schema.Types.Mixed,
    topic: String,
    difficulty: String,
    cefrLevel: String,
    languageLevels: mongoose.Schema.Types.Mixed,
    languageMode: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }]

}, {
  timestamps: true
});

const User = mongoose.models.User ||
  mongoose.model("User", userSchema);

const TIME_ZONE = process.env.TIME_ZONE || "Asia/Tashkent";
const VOCABULARY_LIMIT = 500;

// "YYYY-MM-DD" ko'rinishidagi sana, berilgan vaqt zonasida.
export function dateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

export function currentHour(date = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    hourCycle: "h23"
  }).format(date));
}

function previousDateKey(key) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

// Foydalanuvchi bugun challenge'ni tugatmagan bo'lsa ham,
// kechagi kundan keyin uzilmagan streak'ni qaytaradi.
export function activeStreak(user) {
  if (!user?.lastActiveDate) return 0;

  const today = dateKey();

  if (
    user.lastActiveDate === today ||
    user.lastActiveDate === previousDateKey(today)
  ) {
    return user.streak || 0;
  }

  return 0;
}

export async function connectDB() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("MongoDB connected!");
}

export async function saveUser(ctx) {
  const telegramId = String(ctx.from.id);

  return User.findOneAndUpdate(
    { telegramId },
    {
      $set: {
        username: ctx.from.username || "",
        firstName: ctx.from.first_name || "User"
      },
      $setOnInsert: {
        telegramId,
        languageLevels: {}
      }
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true
    }
  );
}

export async function setInterfaceLanguage(id, language) {
  return User.findOneAndUpdate(
    { telegramId: String(id) },
    { $set: { interfaceLanguage: language } },
    { returnDocument: "after" }
  );
}

export async function setUserLanguage(id, mode, mixSelection = "random") {
  return User.findOneAndUpdate(
    { telegramId: String(id) },
    {
      $set: {
        selectedMode: mode,
        selectedMix: mixSelection
      }
    },
    { returnDocument: "after" }
  );
}

export async function setLanguageLevel(id, language, level) {
  const allowedLanguages = ["uz", "en", "ru"];
  const allowedLevels = ["A1", "A2", "B1", "B2", "C1"];

  if (!allowedLanguages.includes(language)) {
    throw new Error("Invalid language.");
  }

  if (!allowedLevels.includes(level)) {
    throw new Error("Invalid CEFR level.");
  }

  return User.findOneAndUpdate(
    { telegramId: String(id) },
    {
      $set: {
        [`languageLevels.${language}`]: level
      }
    },
    {
      returnDocument: "after",
      upsert: true
    }
  );
}

export async function saveChallenge(id, challenge) {
  return User.findOneAndUpdate(
    { telegramId: String(id) },
    {
      $set: {
        currentChallenge: {
          text: challenge.text,
          topic: challenge.topic || "",
          difficulty: challenge.difficulty || "Medium",
          cefrLevel: challenge.cefrLevel || "B1",
          languageLevels: challenge.languageLevels || {},
          answerKey: challenge.answerKey || {},
          source: challenge.source || "AI",
          languageMode: challenge.languageMode || "mix",
          mixSelection: challenge.mixSelection || "random",
          createdAt: new Date()
        }
      }
    },
    { returnDocument: "after" }
  );
}

export async function getUser(id) {
  return User.findOne({
    telegramId: String(id)
  });
}

export async function cancelChallenge(id) {
  return User.findOneAndUpdate(
    { telegramId: String(id) },
    { $unset: { currentChallenge: 1 } },
    { returnDocument: "after" }
  );
}

export async function finishChallenge(id, answer, result) {
  const resultData = {
    score: result.score,
    breakdown: result.breakdown || {},
    correct: result.correct || [],
    missed: result.missed || [],
    feedback: result.feedback || "",
    idealAnswer: result.idealAnswer || "",
    vocabulary: result.vocabulary || [],
    challengeText: result.challengeText || "",
    answer,
    topic: result.topic || "",
    difficulty: result.difficulty || "Medium",
    cefrLevel: result.cefrLevel || "B1",
    languageLevels: result.languageLevels || {},
    languageMode: result.languageMode || "mix",
    createdAt: new Date()
  };

  const updated = await User.findOneAndUpdate(
    {
      telegramId: String(id),
      "currentChallenge.text": result.challengeText
    },
    {
      $inc: {
        completedChallenges: 1,
        totalScore: result.score
      },

      $set: {
        lastResult: resultData
      },

      $push: {
        history: {
          $each: [resultData],
          $slice: -30
        }
      },

      $unset: {
        currentChallenge: 1
      }
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    return null;
  }

  return updateProgress(updated, resultData.vocabulary);
}

async function updateProgress(user, newWords = []) {
  const today = dateKey();
  let streak = user.streak || 0;

  if (user.lastActiveDate !== today) {
    streak = user.lastActiveDate === previousDateKey(today)
      ? streak + 1
      : 1;
  }

  const known = new Set(
    (user.vocabulary || []).map(item =>
      String(item.word || "").trim().toLowerCase()
    )
  );

  const additions = [];

  for (const item of newWords || []) {
    const key = String(item?.word || "").trim().toLowerCase();

    if (!key || known.has(key)) continue;

    known.add(key);
    additions.push({
      word: String(item.word).trim(),
      language: String(item.language || ""),
      meaningUz: String(item.meaningUz || ""),
      example: String(item.example || ""),
      createdAt: new Date()
    });
  }

  const update = {
    $set: {
      streak,
      bestStreak: Math.max(user.bestStreak || 0, streak),
      lastActiveDate: today
    }
  };

  if (additions.length) {
    update.$push = {
      vocabulary: {
        $each: additions,
        $slice: -VOCABULARY_LIMIT
      }
    };
  }

  return User.findOneAndUpdate(
    { _id: user._id },
    update,
    { returnDocument: "after" }
  );
}

export async function setReminders(id, enabled) {
  return User.findOneAndUpdate(
    { telegramId: String(id) },
    { $set: { remindersEnabled: Boolean(enabled) } },
    { returnDocument: "after" }
  );
}

// Bugun hali faol bo'lmagan va bugun eslatma olmagan foydalanuvchini
// atomar ravishda "eslatildi" deb belgilaydi (ikki marta yuborilmaydi).
export async function claimReminderTarget(today = dateKey()) {
  return User.findOneAndUpdate(
    {
      remindersEnabled: { $ne: false },
      completedChallenges: { $gte: 1 },
      lastActiveDate: { $ne: today },
      lastReminderDate: { $ne: today }
    },
    { $set: { lastReminderDate: today } },
    { returnDocument: "after" }
  );
}

export { User };
