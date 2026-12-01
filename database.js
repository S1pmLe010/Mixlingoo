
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

  // Serverless (Vercel) uchun: tanlov jarayoni holati xotirada emas, DB'da saqlanadi.
  pendingFlow: {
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

let connectionPromise = null;

// Serverless'da ulanish qayta ishlatiladi (har so'rovda yangi ulanish ochilmaydi).
export async function connectDB() {
  if (mongoose.connection.readyState === 1) return;

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 10000
      })
      .then(() => console.log("MongoDB connected!"))
      .catch(error => {
        connectionPromise = null;
        throw error;
      });
  }

  await connectionPromise;
}

export async function getFlow(id) {
  const user = await User.findOne(
    { telegramId: String(id) },
    { pendingFlow: 1 }
  ).lean();

  return user?.pendingFlow || undefined;
}

export async function setFlow(id, flow) {
  await User.updateOne(
    { telegramId: String(id) },
    { $set: { pendingFlow: flow } },
    { upsert: true }
  );
}

export async function deleteFlow(id) {
  await User.updateOne(
    { telegramId: String(id) },
    { $set: { pendingFlow: null } }
  );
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

  return User.findOneAndUpdate(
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
}

export { User };
