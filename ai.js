
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

export const ACTIVE_MODEL = "gemini-3.1-flash-lite";

const FALLBACK_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 60000;

if (!process.env.AI_API_KEY) {
  throw new Error("AI_API_KEY .env faylida topilmadi.");
}

const ai = new GoogleGenAI({
  apiKey: process.env.AI_API_KEY
});

const levelDescriptions = {
  A1: "Beginner. Very basic vocabulary, short sentences, familiar everyday topics.",
  A2: "Elementary. Simple everyday communication, common expressions and basic descriptions.",
  B1: "Intermediate. Connected sentences, opinions, explanations and familiar real-life situations.",
  B2: "Upper-Intermediate. Detailed arguments, natural expressions and moderately complex language.",
  C1: "Advanced. Nuanced meaning, idiomatic expressions, complex structures and subtle context."
};

const languageNames = {
  uz: "Uzbek",
  en: "English",
  ru: "Russian"
};

const challengeTopics = [
  "Friends and everyday conversations",
  "School and education",
  "Technology and social media",
  "Plans and invitations",
  "Shopping and money",
  "Travel and free time",
  "Opinions and disagreements",
  "Funny everyday situations",
  "Work and future plans",
  "Music, movies and entertainment",
  "Online communication",
  "Unexpected situations"
];

function parseJSON(text) {
  if (!text) {
    throw new Error("AI bo'sh javob qaytardi.");
  }

  const cleaned = text.trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start === -1 || end <= start) {
      throw new Error("AI to'liq JSON qaytarmadi.");
    }

    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

async function generateWithModel(model, prompt, options = {}) {
  let timer;

  try {
    const request = ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxOutputTokens ?? 2000,
        responseMimeType: "application/json"
      }
    });

    const timeout = new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("AI_TIMEOUT")),
        TIMEOUT_MS
      );
    });

    const response = await Promise.race([request, timeout]);

    return parseJSON(response.text);
  } finally {
    clearTimeout(timer);
  }
}

async function askAI(prompt, options = {}) {
  try {
    return await generateWithModel(
      ACTIVE_MODEL,
      prompt,
      options
    );
  } catch (error) {
    console.error(`${ACTIVE_MODEL} error:`, error.message);
    console.log(`Trying fallback model: ${FALLBACK_MODEL}`);

    try {
      return await generateWithModel(
        FALLBACK_MODEL,
        prompt,
        options
      );
    } catch (fallbackError) {
      console.error(
        `${FALLBACK_MODEL} error:`,
        fallbackError.message
      );

      throw new Error(
        `AI javob bera olmadi: ${fallbackError.message}`
      );
    }
  }
}

function getLanguages(mode, mixSelection) {
  if (mode !== "mix") {
    return [mode];
  }

  const combinations = {
    uz_en: ["uz", "en"],
    uz_ru: ["uz", "ru"],
    en_ru: ["en", "ru"]
  };

  if (combinations[mixSelection]) {
    return combinations[mixSelection];
  }

  return ["uz", "en", "ru"];
}

function normalizeChallenge(
  result,
  mode,
  mixSelection,
  levels,
  requestedTopic
) {
  if (
    typeof result.text !== "string" ||
    result.text.trim().length < 15
  ) {
    throw new Error("AI yaroqli challenge yaratmadi.");
  }

  const usedLanguages = getLanguages(mode, mixSelection);

  const levelValues = usedLanguages.map(
    language => levels[language] || "B1"
  );

  return {
    text: result.text.trim(),

    topic: String(
      result.topic || requestedTopic || "Everyday conversation"
    ),

    difficulty: ["Easy", "Medium", "Hard"].includes(result.difficulty)
      ? result.difficulty
      : "Medium",

    cefrLevel: levelValues.length === 1
      ? levelValues[0]
      : "Mixed",

    languageLevels: Object.fromEntries(
      usedLanguages.map(language => [
        language,
        levels[language] || "B1"
      ])
    ),

    answerKey: {
      languages: Array.isArray(result.languages)
        ? result.languages
        : [],

      meaning: String(result.meaningUz || ""),

      keyPoints: Array.isArray(result.keyPoints)
        ? result.keyPoints
        : [],

      expressions: Array.isArray(result.expressions)
        ? result.expressions
        : []
    },

    source: "AI",
    languageMode: mode,
    mixSelection
  };
}

export async function generateChallenge(
  mode = "mix",
  mixSelection = "random",
  levels = {},
  requestedTopic = ""
) {
  const selectedLanguages = getLanguages(
    mode,
    mixSelection
  );

  const languageInstruction = selectedLanguages
    .map(language => {
      const level = levels[language] || "B1";

      return `${languageNames[language]}: ${level} — ${levelDescriptions[level]}`;
    })
    .join("\n");

  const topic = requestedTopic.trim()
    || challengeTopics[
      Math.floor(Math.random() * challengeTopics.length)
    ];

  const prompt = `
You are MIXLINGO, an expert multilingual language-learning challenge creator.

Your task is to create an original and realistic language-learning text based on the user's chosen topic.

USER'S TOPIC:
${topic}

LANGUAGES AND THEIR INDIVIDUAL CEFR LEVELS:
${languageInstruction}

IMPORTANT TOPIC RULES:
- The generated text MUST genuinely be about the user's selected topic.
- Do not replace the topic with a random topic.
- If the topic is broad, choose an interesting realistic situation within it.
- If the topic is specific, respect its details.
- Do not simply repeat the topic as the text.
- Create a natural conversation, message exchange or short story.

LANGUAGE RULES:
- Use only the selected languages.
- Respect each language's CEFR level separately.
- In mixed mode, do not make every language equally difficult if their levels differ.
- Avoid unnatural language mixing.
- Do not translate the challenge itself.
- Use natural expressions and realistic dialogue.

LEVEL RULES:
- A1: Very simple sentences and familiar words.
- A2: Everyday expressions and simple descriptions.
- B1: Connected sentences, opinions and explanations.
- B2: Detailed communication and natural expressions.
- C1: Nuanced expressions, complex structures and subtle context.

CHALLENGE RULES:
- Approximately 30-65 words.
- Make the situation interesting and useful.
- Include some vocabulary worth learning.
- Choose Easy, Medium or Hard as general challenge difficulty.
- Every expression in the expressions array must appear in the generated text.

Return ONLY valid JSON:
{
  "text": "Original challenge text",
  "topic": "The actual topic",
  "difficulty": "Medium",
  "languages": ["Uzbek", "English"],
  "meaningUz": "To'liq va tabiiy o'zbekcha mazmuni",
  "keyPoints": [
    "First important meaning",
    "Second important meaning"
  ],
  "expressions": [
    {
      "word": "Honestly",
      "language": "English",
      "meaningUz": "Rostini aytsam"
    }
  ]
}
`;

  const result = await askAI(prompt, {
    temperature: 0.9,
    maxOutputTokens: 1800
  });

  return normalizeChallenge(
    result,
    mode,
    mixSelection,
    levels,
    topic
  );
}

function validateVocabulary(items, challengeText) {
  if (!Array.isArray(items)) {
    return [];
  }

  const source = challengeText.toLocaleLowerCase();

  return items
    .filter(item => {
      if (!item || typeof item.word !== "string") {
        return false;
      }

      const word = item.word.trim().toLocaleLowerCase();

      return word.length > 0 && source.includes(word);
    })
    .slice(0, 10)
    .map(item => ({
      word: String(item.word).trim(),
      language: String(item.language || "Unknown"),
      meaningUz: String(
        item.meaningUz || "Ma'nosi berilmagan"
      ),
      example: String(item.example || "")
    }));
}

export async function checkAnswer(challenge, answer) {
  if (!answer?.trim()) {
    throw new Error("Javob bo'sh.");
  }

  const answerKey = challenge.answerKey || {};

  const prompt = `
You are MIXLINGO, a fair and supportive multilingual language teacher.

Evaluate how well the student understood the challenge.

The student's answer may be in Uzbek, English, Russian or a mixture.
Do not penalize the student for choosing a different response language.
Accept natural paraphrases and equivalent explanations.
Do not invent mistakes.
Only mark important misunderstandings as missed.

SCORING:
1. Main meaning and intention: 40 points.
2. Identifying languages: 15 points.
3. Expressions and slang: 20 points.
4. Context and details: 15 points.
5. Completeness and clarity: 10 points.

Total score must be between 0 and 100.
Breakdown values should add up to the total score.

FEEDBACK:
- Write in understandable Uzbek.
- Explain what was understood correctly.
- Explain actual misunderstandings.
- Give practical advice.
- Be encouraging but honest.

VOCABULARY:
- Select up to 10 useful words or expressions from the original challenge.
- Every word MUST appear in the original challenge.
- Include its actual language.
- Explain its meaning in Uzbek.
- Include a short example.
- Do not invent words.

IDEAL ANSWER:
Give a complete, natural Uzbek explanation of the original challenge.
Explain intention and context, not just word-for-word translation.

Return ONLY valid JSON:
{
  "score": 85,
  "breakdown": {
    "meaning": 35,
    "languages": 15,
    "expressions": 15,
    "context": 12,
    "clarity": 8
  },
  "correct": [
    "Student understood the main intention."
  ],
  "missed": [
    "A genuinely missed important detail."
  ],
  "feedback": "Helpful feedback in Uzbek.",
  "idealAnswer": "Complete Uzbek explanation.",
  "vocabulary": [
    {
      "word": "Honestly",
      "language": "English",
      "meaningUz": "Rostini aytsam",
      "example": "Honestly, I don't think so."
    }
  ]
}

ORIGINAL CHALLENGE:
${challenge.text}

CHALLENGE TOPIC:
${challenge.topic || "Not specified"}

CHALLENGE INFORMATION:
${JSON.stringify(answerKey)}

STUDENT ANSWER:
${answer.slice(0, 3500)}
`;

  const result = await askAI(prompt, {
    temperature: 0.2,
    maxOutputTokens: 3000
  });

  const score = Number(result.score);
  const breakdown = result.breakdown || {};

  const validBreakdown = {
    meaning: Number(breakdown.meaning) || 0,
    languages: Number(breakdown.languages) || 0,
    expressions: Number(breakdown.expressions) || 0,
    context: Number(breakdown.context) || 0,
    clarity: Number(breakdown.clarity) || 0
  };

  return {
    score: Number.isFinite(score)
      ? Math.max(0, Math.min(100, Math.round(score)))
      : 0,

    breakdown: validBreakdown,

    correct: Array.isArray(result.correct)
      ? result.correct
      : [],

    missed: Array.isArray(result.missed)
      ? result.missed
      : [],

    feedback: String(
      result.feedback || "AI izoh bermadi."
    ),

    idealAnswer: String(
      result.idealAnswer || ""
    ),

    vocabulary: validateVocabulary(
      result.vocabulary,
      challenge.text
    )
  };
}

export async function benchmarkModels() {
  const models = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash"
  ];

  const prompt = `
Return valid JSON only:
{"score":90,"feedback":"Good answer"}
`;

  const results = [];

  for (const model of models) {
    const start = Date.now();

    try {
      const result = await generateWithModel(
        model,
        prompt,
        {
          temperature: 0.1,
          maxOutputTokens: 150
        }
      );

      results.push({
        model,
        timeMs: Date.now() - start,
        status: "SUCCESS",
        score: result.score
      });
    } catch (error) {
      results.push({
        model,
        timeMs: Date.now() - start,
        status: "FAILED",
        error: error.message
      });
    }
  }

  console.table(results);
  return results;
}
