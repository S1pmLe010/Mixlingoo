
import "dotenv/config";
import { setDefaultResultOrder } from "node:dns";
import { Agent } from "https";
import { Telegraf, Markup } from "telegraf";

import {
  connectDB,
  saveUser,
  saveChallenge,
  getUser,
  finishChallenge,
  setUserLanguage,
  setInterfaceLanguage,
  setLanguageLevel,
  cancelChallenge,
  setReminders,
  claimReminderTarget,
  activeStreak,
  dateKey,
  currentHour
} from "./database.js";

import {
  generateChallenge,
  checkAnswer,
  ACTIVE_MODEL
} from "./ai.js";

setDefaultResultOrder("ipv4first");

if (
  !process.env.BOT_TOKEN ||
  !process.env.MONGO_URI ||
  !process.env.AI_API_KEY
) {
  throw new Error("Missing environment variables in .env");
}

const telegramAgent = new Agent({
  family: 4,
  keepAlive: false,
  timeout: 30000
});

const bot = new Telegraf(process.env.BOT_TOKEN, {
  telegram: {
    agent: telegramAgent
  }
});

const pendingUsers = new Set();
const pendingFlows = new Map();

// Mini App manzili (https bo'lishi shart). MINI_APP_URL bo'lmasa,
// WEB_APP_URL ro'yxatidagi birinchi manzil olinadi.
const MINI_APP_URL = (
  process.env.MINI_APP_URL ||
  (process.env.WEB_APP_URL || "").split(",")[0] ||
  ""
).trim();

const HAS_MINI_APP = MINI_APP_URL.startsWith("https://");

// Kunlik eslatma soati (Asia/Tashkent bo'yicha).
const REMINDER_HOUR = Number(process.env.REMINDER_HOUR ?? 19);

// AI so'rovlari limiti (Gemini kvotasini himoya qilish uchun).
const AI_REQUESTS_PER_HOUR = Number(process.env.AI_REQUESTS_PER_HOUR) || 30;
const aiUsage = new Map();

function takeAiQuota(id) {
  const now = Date.now();
  const recent = (aiUsage.get(id) || [])
    .filter(time => now - time < 60 * 60 * 1000);

  if (recent.length >= AI_REQUESTS_PER_HOUR) {
    aiUsage.set(id, recent);
    return false;
  }

  recent.push(now);
  aiUsage.set(id, recent);
  return true;
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];

const languageNames = {
  uz: "🇺🇿 O'zbekcha",
  en: "🇬🇧 English",
  ru: "🇷🇺 Русский"
};

const levelNames = {
  A1: "A1 — Beginner",
  A2: "A2 — Elementary",
  B1: "B1 — Intermediate",
  B2: "B2 — Upper-Intermediate",
  C1: "C1 — Advanced"
};

const modeNames = {
  uz: "🇺🇿 O'zbekcha",
  en: "🇬🇧 English",
  ru: "🇷🇺 Русский",
  mix: "🌐 Mix"
};

const mixNames = {
  uz_en: "Uzbek + English",
  uz_ru: "Uzbek + Russian",
  en_ru: "English + Russian",
  random: "Random Mix"
};

// ========================================
// INTERFACE TRANSLATIONS
// ========================================

const languages = {
  uz: {
    welcome: `🌐 MIXLINGO'GA XUSH KELIBSIZ!

MIXLINGO — sizning AI til o'rganish yordamchingiz.

🧠 AI yaratgan challenge'lar
🎯 Haqiqiy hayotdagi suhbatlar
📊 Aqlli javob baholash
📚 Vocabulary
🌍 Uzbek, English, Russian va Mix
🎓 CEFR darajalari
📝 O'zingiz tanlagan mavzular

Til o'rganishni boshlashga tayyormisiz?`,

    start: "🎯 Challenge boshlash",
    skip: "⏭ Challenge o'tkazib yuborish",
    stats: "📊 Statistikam",
    history: "🕘 Tarix",
    profile: "👤 Profilim",
    about: "ℹ️ MIXLINGO haqida",

    chooseLanguage: "🌍 CHALLENGE TILINI TANLANG\n\nQaysi tilda challenge ishlashni xohlaysiz?",
    chooseMix: "🌐 Qaysi tillarni aralashtiramiz?",
    chooseLevel: "🎯 DARAJANGIZNI TANLANG\n\nBu til bo'yicha hozirgi darajangiz qaysi?",
    currentLevel: "Saqlangan darajangiz",
    levelSaved: "Daraja saqlandi!",

    chooseTopic: "📝 CHALLENGE MAVZUSINI TANLANG\n\nQaysi mavzu bo'yicha matn yaratamiz?",
    customTopic: "✍️ O'z mavzumni yozaman",
    customTopicPrompt: `✍️ MAVZUNI YOZING

Masalan:
• Artificial Intelligence
• Life in 2050
• Football and friendship
• Space exploration
• Social media

Mavzuni yuboring. AI aynan shu mavzuda challenge yaratadi.`,

    topicTooShort: "⚠️ Mavzu juda qisqa. Iltimos, batafsilroq yozing.",
    topicTooLong: "⚠️ Mavzu 150 belgidan oshmasin.",
    topicCancelled: "Mavzu kiritish bekor qilindi.",

    aiWorking: "🧠 MIXLINGO AI ishlayapti...\n\nTanlangan mavzu asosida matn yaratilmoqda.",
    challengeError: "⚠️ AI challenge yarata olmadi. Birozdan keyin qayta urinib ko'ring.",
    wait: "⏳ Iltimos, avvalgi so'rov tugashini kuting.",

    noChallenge: "📭 Hozir faol challenge yo'q.",
    skipped: "⏭ Challenge bekor qilindi.",
    startFirst: "Avval /start buyrug'ini bosing.",
    startChallengeFirst: "🎯 Avval Challenge boshlash tugmasini bosing.",
    answerTooLong: "⚠️ Javobingiz 4000 belgidan oshmasin.",

    checking: "🔍 AI javobingizni tekshiryapti...",
    evaluationError: "⚠️ Javobni tekshirishda xatolik. Qayta urinib ko'ring.",
    alreadyFinished: "⚠️ Bu challenge allaqachon tugatilgan.",

    noHistory: "📭 Hali tugatilgan challenge yo'q.",
    historyTitle: "🕘 OXIRGI CHALLENGE'LAR",
    resultTitle: "📊 CHALLENGE NATIJASI",

    score: "Ball",
    topic: "Mavzu",
    difficulty: "Qiyinlik",
    cefr: "CEFR darajasi",

    correctTitle: "TO'G'RI TOPILGANLAR",
    missedTitle: "O'TKAZIB YUBORILGANLAR",
    breakdownTitle: "NATIJA TAQSIMOTI",
    feedbackTitle: "AI IZOHI",
    idealTitle: "IDEAL JAVOB",
    vocabularyTitle: "YANGI SO'ZLAR",

    noVocabulary: "Vocabulary topilmadi.",
    noFeedback: "Izoh mavjud emas.",
    noIdeal: "Mavjud emas.",

    back: "⬅️ Natijaga qaytish",
    nextWord: "Keyingi ➡️",
    prevWord: "⬅️ Oldingi",
    nextChallenge: "🎯 Yangi challenge",

    keepLearning: "MIXLINGO bilan o'rganishda davom eting!",

    chooseInterface: "🌐 BOT TILINI TANLANG",
    languageChanged: "✅ Bot tili o'zgartirildi!",

    profileTitle: "👤 SIZNING PROFILINGIZ",
    levelsTitle: "🎯 TIL DARAJALARINGIZ",
    changeLevels: "⚙️ Darajalarni o'zgartirish",
    chooseLevelLanguage: "Qaysi til darajasini o'zgartirmoqchisiz?",

    completed: "Bajarilgan challenge",
    total: "Umumiy ball",
    average: "O'rtacha natija",
    best: "Eng yaxshi natija",

    username: "Username",
    notSet: "Ko'rsatilmagan",
    registered: "Ro'yxatdan o'tgan sana",

    aboutText: `🌐 MIXLINGO — AI yordamida til o'rganish botidir.

✨ AI challenge'lar
📝 Mavzu asosida matn yaratish
📚 Vocabulary
📊 Statistikalar
🎯 CEFR darajalari

Powered by Gemini AI.`,

    openApp: "📱 Mini App'ni ochish",
    streak: "Streak",
    bestStreak: "Eng uzun streak",
    days: "kun",
    vocabularyCount: "Lug'atdagi so'zlar",
    rateLimited: "⏳ So'rovlar limiti tugadi. Birozdan keyin qayta urinib ko'ring.",
    remindersOn: "🔔 Kunlik eslatmalar yoqildi. O'chirish uchun: /reminders",
    remindersOff: "🔕 Kunlik eslatmalar o'chirildi. Yoqish uchun: /reminders",
    reminderText: streak => streak > 0
      ? `🔥 Sizda ${streak} kunlik streak bor! Bugun bitta challenge bajaring, aks holda u uziladi.`
      : "👋 Bugun hali challenge bajarmadingiz. 2 daqiqa vaqt ajratib, bittasini ishlaymizmi?",

    task: `YOUR TASK:

1. Matnning umumiy ma'nosini tushuntiring.
2. Qaysi tillar ishlatilganini aniqlang.
3. Muhim so'zlar va iboralarni toping.
4. Slang yoki qisqartmalar bo'lsa, izohlang.
5. Suhbatning maqsadi va kontekstini tushuntiring.

Javobingizni o'zbekcha, inglizcha yoki aralash tilda yozishingiz mumkin.

⏭ Challenge'ni tashlab ketish uchun Skip tugmasini bosing.`
  },

  en: {
    welcome: `🌐 WELCOME TO MIXLINGO!

Your AI-powered language coach.

🧠 AI-generated challenges
🎯 Real-life conversations
📊 Intelligent evaluation
📚 Vocabulary
🌍 Uzbek, English, Russian and Mix
🎓 CEFR levels
📝 Your own challenge topics

Ready to improve your language skills?`,

    start: "🎯 Start Challenge",
    skip: "⏭ Skip Challenge",
    stats: "📊 My Statistics",
    history: "🕘 History",
    profile: "👤 My Profile",
    about: "ℹ️ About MIXLINGO",

    chooseLanguage: "🌍 CHOOSE YOUR CHALLENGE LANGUAGE",
    chooseMix: "🌐 Which languages should we mix?",
    chooseLevel: "🎯 CHOOSE YOUR LEVEL\n\nWhat is your current level in this language?",
    currentLevel: "Your saved level",
    levelSaved: "Level saved!",

    chooseTopic: "📝 CHOOSE YOUR CHALLENGE TOPIC\n\nWhat topic should we use?",
    customTopic: "✍️ Write my own topic",
    customTopicPrompt: `✍️ ENTER YOUR TOPIC

Examples:
• Artificial Intelligence
• Life in 2050
• Football and friendship
• Space exploration
• Social media

Send your topic. AI will create a challenge based on it.`,

    topicTooShort: "⚠️ The topic is too short. Please be more specific.",
    topicTooLong: "⚠️ The topic must be under 150 characters.",
    topicCancelled: "Topic input cancelled.",

    aiWorking: "🧠 MIXLINGO AI is working...\n\nCreating a text based on your selected topic.",
    challengeError: "⚠️ AI couldn't create a challenge. Please try again later.",
    wait: "⏳ Please wait for your previous request to finish.",

    noChallenge: "📭 There is no active challenge.",
    skipped: "⏭ Challenge cancelled.",
    startFirst: "Please use /start first.",
    startChallengeFirst: "🎯 Please press Start Challenge first.",
    answerTooLong: "⚠️ Your answer must be under 4000 characters.",

    checking: "🔍 AI is evaluating your answer...",
    evaluationError: "⚠️ An error occurred while evaluating your answer.",
    alreadyFinished: "⚠️ This challenge has already been completed.",

    noHistory: "📭 No completed challenges yet.",
    historyTitle: "🕘 YOUR LAST CHALLENGES",
    resultTitle: "📊 CHALLENGE RESULTS",

    score: "Score",
    topic: "Topic",
    difficulty: "Difficulty",
    cefr: "CEFR level",

    correctTitle: "WHAT YOU GOT RIGHT",
    missedTitle: "WHAT YOU MISSED",
    breakdownTitle: "SCORE BREAKDOWN",
    feedbackTitle: "AI FEEDBACK",
    idealTitle: "IDEAL ANSWER",
    vocabularyTitle: "YOUR VOCABULARY",

    noVocabulary: "No vocabulary found.",
    noFeedback: "No feedback available.",
    noIdeal: "Not available.",

    back: "⬅️ Back to results",
    nextWord: "Next ➡️",
    prevWord: "⬅️ Previous",
    nextChallenge: "🎯 New challenge",

    keepLearning: "Keep learning with MIXLINGO!",

    chooseInterface: "🌐 CHOOSE YOUR INTERFACE LANGUAGE",
    languageChanged: "✅ Interface language updated!",

    profileTitle: "👤 YOUR PROFILE",
    levelsTitle: "🎯 YOUR LANGUAGE LEVELS",
    changeLevels: "⚙️ Change levels",
    chooseLevelLanguage: "Which language level would you like to change?",

    completed: "Completed challenges",
    total: "Total points",
    average: "Average score",
    best: "Best score",

    username: "Username",
    notSet: "Not set",
    registered: "Registration date",

    aboutText: `🌐 MIXLINGO is your AI-powered language coach.

✨ AI challenges
📝 Topic-based text generation
📚 Vocabulary
📊 Statistics
🎯 CEFR levels

Powered by Gemini AI.`,

    openApp: "📱 Open Mini App",
    streak: "Streak",
    bestStreak: "Longest streak",
    days: "days",
    vocabularyCount: "Words in vocabulary",
    rateLimited: "⏳ Request limit reached. Please try again later.",
    remindersOn: "🔔 Daily reminders are on. To turn off: /reminders",
    remindersOff: "🔕 Daily reminders are off. To turn on: /reminders",
    reminderText: streak => streak > 0
      ? `🔥 You have a ${streak}-day streak! Complete one challenge today to keep it.`
      : "👋 You haven't done a challenge today. Got 2 minutes for one?",

    task: `YOUR TASK:

1. Explain the overall meaning.
2. Identify the languages used.
3. Find important words and expressions.
4. Explain slang or abbreviations.
5. Explain the purpose and context.

You may answer in Uzbek, English, Russian or a mixture.

⏭ Press Skip Challenge to skip this task.`
  },

  ru: {
    welcome: `🌐 ДОБРО ПОЖАЛОВАТЬ В MIXLINGO!

Ваш AI-помощник в изучении языков.

🧠 Задания от AI
🎯 Реальные диалоги
📊 Проверка ответов
📚 Словарь
🌍 Узбекский, английский, русский и Mix
🎓 Уровни CEFR
📝 Темы на ваш выбор

Готовы улучшить свои языковые навыки?`,

    start: "🎯 Начать задание",
    skip: "⏭ Пропустить задание",
    stats: "📊 Моя статистика",
    history: "🕘 История",
    profile: "👤 Мой профиль",
    about: "ℹ️ О MIXLINGO",

    chooseLanguage: "🌍 ВЫБЕРИТЕ ЯЗЫК ЗАДАНИЯ",
    chooseMix: "🌐 Какие языки смешать?",
    chooseLevel: "🎯 ВЫБЕРИТЕ УРОВЕНЬ\n\nКакой у вас уровень этого языка?",
    currentLevel: "Сохранённый уровень",
    levelSaved: "Уровень сохранён!",

    chooseTopic: "📝 ВЫБЕРИТЕ ТЕМУ ЗАДАНИЯ\n\nНа какую тему создать текст?",
    customTopic: "✍️ Написать свою тему",
    customTopicPrompt: `✍️ ВВЕДИТЕ СВОЮ ТЕМУ

Примеры:
• Искусственный интеллект
• Жизнь в 2050 году
• Футбол и дружба
• Исследование космоса
• Социальные сети

Отправьте тему, и AI создаст задание на её основе.`,

    topicTooShort: "⚠️ Тема слишком короткая. Уточните её.",
    topicTooLong: "⚠️ Тема не должна превышать 150 символов.",
    topicCancelled: "Ввод темы отменён.",

    aiWorking: "🧠 MIXLINGO AI работает...\n\nСоздаётся текст на выбранную тему.",
    challengeError: "⚠️ AI не смог создать задание. Попробуйте позже.",
    wait: "⏳ Дождитесь завершения предыдущего запроса.",

    noChallenge: "📭 Сейчас нет активного задания.",
    skipped: "⏭ Задание отменено.",
    startFirst: "Сначала выполните команду /start.",
    startChallengeFirst: "🎯 Сначала нажмите «Начать задание».",
    answerTooLong: "⚠️ Ответ не должен превышать 4000 символов.",

    checking: "🔍 AI проверяет ваш ответ...",
    evaluationError: "⚠️ Ошибка при проверке ответа.",
    alreadyFinished: "⚠️ Это задание уже завершено.",

    noHistory: "📭 Пока нет завершённых заданий.",
    historyTitle: "🕘 ПОСЛЕДНИЕ ЗАДАНИЯ",
    resultTitle: "📊 РЕЗУЛЬТАТ ЗАДАНИЯ",

    score: "Баллы",
    topic: "Тема",
    difficulty: "Сложность",
    cefr: "Уровень CEFR",

    correctTitle: "ЧТО ВЫ ПОНЯЛИ ПРАВИЛЬНО",
    missedTitle: "ЧТО БЫЛО ПРОПУЩЕНО",
    breakdownTitle: "РАСПРЕДЕЛЕНИЕ БАЛЛОВ",
    feedbackTitle: "ОТЗЫВ AI",
    idealTitle: "ИДЕАЛЬНЫЙ ОТВЕТ",
    vocabularyTitle: "ВАШ СЛОВАРЬ",

    noVocabulary: "Слова не найдены.",
    noFeedback: "Комментарий отсутствует.",
    noIdeal: "Недоступно.",

    back: "⬅️ К результатам",
    nextWord: "Следующее ➡️",
    prevWord: "⬅️ Предыдущее",
    nextChallenge: "🎯 Новое задание",

    keepLearning: "Продолжайте учиться с MIXLINGO!",

    chooseInterface: "🌐 ВЫБЕРИТЕ ЯЗЫК ИНТЕРФЕЙСА",
    languageChanged: "✅ Язык интерфейса изменён!",

    profileTitle: "👤 ВАШ ПРОФИЛЬ",
    levelsTitle: "🎯 ВАШИ УРОВНИ ЯЗЫКОВ",
    changeLevels: "⚙️ Изменить уровни",
    chooseLevelLanguage: "Уровень какого языка хотите изменить?",

    completed: "Выполнено заданий",
    total: "Всего баллов",
    average: "Средний результат",
    best: "Лучший результат",

    username: "Имя пользователя",
    notSet: "Не указано",
    registered: "Дата регистрации",

    aboutText: `🌐 MIXLINGO — AI-помощник в изучении языков.

✨ Задания AI
📝 Создание текста по теме
📚 Словарь
📊 Статистика
🎯 Уровни CEFR

Powered by Gemini AI.`,

    openApp: "📱 Открыть Mini App",
    streak: "Серия",
    bestStreak: "Лучшая серия",
    days: "дн.",
    vocabularyCount: "Слов в словаре",
    rateLimited: "⏳ Лимит запросов исчерпан. Попробуйте позже.",
    remindersOn: "🔔 Ежедневные напоминания включены. Выключить: /reminders",
    remindersOff: "🔕 Ежедневные напоминания выключены. Включить: /reminders",
    reminderText: streak => streak > 0
      ? `🔥 Ваша серия — ${streak} дн.! Выполните одно задание сегодня, чтобы её сохранить.`
      : "👋 Сегодня вы ещё не выполняли задание. Найдётся 2 минуты?",

    task: `ВАША ЗАДАЧА:

1. Объясните общий смысл текста.
2. Определите используемые языки.
3. Найдите важные слова и выражения.
4. Объясните сленг и сокращения.
5. Объясните цель и контекст.

Вы можете отвечать на узбекском, английском, русском или смешанном языке.

⏭ Нажмите «Пропустить», чтобы пропустить задание.`
  }
};

function getLanguage(ctx) {
  return languages[ctx.userLanguage || "uz"] || languages.uz;
}

// ========================================
// TOPIC LIST
// ========================================

const topics = [
  {
    id: "technology",
    uz: "💻 Texnologiya",
    en: "💻 Technology",
    ru: "💻 Технологии",
    prompt: "Technology and its influence on everyday life"
  },
  {
    id: "gaming",
    uz: "🎮 Gaming",
    en: "🎮 Gaming",
    ru: "🎮 Игры",
    prompt: "Video games, gaming culture and online gaming"
  },
  {
    id: "friendship",
    uz: "🤝 Do'stlik",
    en: "🤝 Friendship",
    ru: "🤝 Дружба",
    prompt: "Friendship, trust and relationships between friends"
  },
  {
    id: "travel",
    uz: "✈️ Sayohat",
    en: "✈️ Travel",
    ru: "✈️ Путешествия",
    prompt: "Travel, tourism and discovering new places"
  },
  {
    id: "school",
    uz: "🏫 Ta'lim",
    en: "🏫 Education",
    ru: "🏫 Образование",
    prompt: "Education, school life and learning"
  },
  {
    id: "sports",
    uz: "⚽ Sport",
    en: "⚽ Sports",
    ru: "⚽ Спорт",
    prompt: "Sports, competitions and teamwork"
  },
  {
    id: "music",
    uz: "🎵 Musiqa",
    en: "🎵 Music",
    ru: "🎵 Музыка",
    prompt: "Music, artists and music culture"
  },
  {
    id: "movies",
    uz: "🎬 Kino va seriallar",
    en: "🎬 Movies and TV",
    ru: "🎬 Кино и сериалы",
    prompt: "Movies, TV series and entertainment"
  },
  {
    id: "social",
    uz: "📱 Ijtimoiy tarmoqlar",
    en: "📱 Social media",
    ru: "📱 Социальные сети",
    prompt: "Social media, online communication and digital life"
  },
  {
    id: "future",
    uz: "🚀 Kelajak",
    en: "🚀 The future",
    ru: "🚀 Будущее",
    prompt: "Future technology, life in the future and predictions"
  },
  {
    id: "science",
    uz: "🔬 Fan",
    en: "🔬 Science",
    ru: "🔬 Наука",
    prompt: "Science, discoveries and innovation"
  },
  {
    id: "business",
    uz: "💼 Biznes",
    en: "💼 Business",
    ru: "💼 Бизнес",
    prompt: "Business, entrepreneurship and startups"
  }
];

function getTopicLabel(topic, language) {
  return topic[language] || topic.uz;
}

function topicKeyboard(language) {
  const rows = [];

  for (let i = 0; i < topics.length; i += 2) {
    const row = [
      Markup.button.callback(
        getTopicLabel(topics[i], language),
        `topic:${topics[i].id}`
      )
    ];

    if (topics[i + 1]) {
      row.push(
        Markup.button.callback(
          getTopicLabel(topics[i + 1], language),
          `topic:${topics[i + 1].id}`
        )
      );
    }

    rows.push(row);
  }

  rows.push([
    Markup.button.callback(
      getLanguageText(language, "customTopic"),
      "topic:custom"
    )
  ]);

  rows.push([
    Markup.button.callback("⬅️ Back", "topic:back")
  ]);

  return Markup.inlineKeyboard(rows);
}

function getLanguageText(language, key) {
  return languages[language]?.[key] || languages.uz[key];
}

// ========================================
// KEYBOARDS
// ========================================

function mainMenu(lang) {
  const rows = [
    [lang.start],
    [lang.skip],
    [lang.stats, lang.history],
    [lang.profile, lang.about]
  ];

  if (HAS_MINI_APP) {
    rows.push([
      Markup.button.webApp(lang.openApp, MINI_APP_URL)
    ]);
  }

  return Markup.keyboard(rows).resize();
}

// Menyu tugmalari barcha interfeys tillarida taniladi —
// til o'zgarganda eski klaviaturadagi tugmalar ham ishlayveradi.
const MENU_KEYS = ["start", "skip", "stats", "history", "profile", "about"];

const menuLookup = new Map(
  Object.values(languages).flatMap(pack =>
    MENU_KEYS.map(key => [pack[key], key])
  )
);

function interfaceKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("🇺🇿 O'zbekcha", "interface:uz"),
      Markup.button.callback("🇬🇧 English", "interface:en")
    ],
    [
      Markup.button.callback("🇷🇺 Русский", "interface:ru")
    ]
  ]);
}

const languageKeyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback("🇺🇿 O'zbekcha", "lang:uz"),
    Markup.button.callback("🇬🇧 English", "lang:en")
  ],
  [
    Markup.button.callback("🇷🇺 Русский", "lang:ru"),
    Markup.button.callback("🌐 Mix", "lang:mix")
  ]
]);

const mixKeyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback("🇺🇿 + 🇬🇧", "mix:uz_en"),
    Markup.button.callback("🇺🇿 + 🇷🇺", "mix:uz_ru")
  ],
  [
    Markup.button.callback("🇬🇧 + 🇷🇺", "mix:en_ru")
  ],
  [
    Markup.button.callback("🌍 Random Mix", "mix:random")
  ],
  [
    Markup.button.callback("⬅️ Back", "back:languages")
  ]
]);

function levelKeyboard(language, currentLevel) {
  const rows = LEVELS.map(level => [
    Markup.button.callback(
      `${level === currentLevel ? "✅ " : ""}${levelNames[level]}`,
      `level:${language}:${level}`
    )
  ]);

  return Markup.inlineKeyboard(rows);
}

function safeAnswer(ctx) {
  return ctx.answerCbQuery().catch(error => {
    console.warn(
      "Callback acknowledgement failed:",
      error.message
    );
  });
}

// ========================================
// DATABASE USER LANGUAGE
// ========================================

bot.use(async (ctx, next) => {
  if (ctx.from) {
    try {
      const user = await getUser(ctx.from.id);
      ctx.userLanguage = user?.interfaceLanguage || "uz";
    } catch {
      ctx.userLanguage = "uz";
    }
  }

  return next();
});

// ========================================
// START
// ========================================

bot.start(async ctx => {
  try {
    const user = await saveUser(ctx);

    if (!user.interfaceLanguage) {
      return ctx.reply(
        `🌐 WELCOME TO MIXLINGO!

Choose your preferred interface language:

Выберите язык интерфейса:

Interfeys tilini tanlang:`,
        interfaceKeyboard()
      );
    }

    ctx.userLanguage = user.interfaceLanguage;

    const lang = getLanguage(ctx);

    await ctx.reply(
      lang.welcome,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Start error:", error);

    await ctx.reply(
      "⚠️ Startup error. Please try again."
    );
  }
});

// ========================================
// INTERFACE LANGUAGE
// ========================================

bot.action(/^interface:(uz|en|ru)$/, async ctx => {
  const selected = ctx.match[1];

  try {
    await safeAnswer(ctx);

    await saveUser(ctx);
    await setInterfaceLanguage(
      ctx.from.id,
      selected
    );

    ctx.userLanguage = selected;

    const lang = getLanguage(ctx);

    await ctx.editMessageText(
      lang.languageChanged
    );

    await ctx.reply(
      lang.welcome,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Interface language error:", error);

    await ctx.reply(
      "⚠️ Could not change language."
    );
  }
});

bot.command("language", async ctx => {
  const lang = getLanguage(ctx);

  await ctx.reply(
    lang.chooseInterface,
    interfaceKeyboard()
  );
});

// ========================================
// CHALLENGE LANGUAGE FLOW
// ========================================

function getSelectedLanguages(mode, mixSelection) {
  if (mode !== "mix") {
    return [mode];
  }

  if (mixSelection === "random") {
    return ["uz", "en", "ru"];
  }

  return mixSelection.split("_");
}

async function askForNextLevel(ctx) {
  const id = String(ctx.from.id);
  const flow = pendingFlows.get(id);

  if (!flow) return;

  const language = flow.languages[flow.index];
  const user = await getUser(ctx.from.id);
  const savedLevel = user?.languageLevels?.[language];

  const lang = getLanguage(ctx);

  await ctx.reply(
    `${lang.chooseLevel}

${languageNames[language]}

${lang.currentLevel}: ${savedLevel || "—"}`,
    levelKeyboard(language, savedLevel)
  );
}

async function beginLevelFlow(
  ctx,
  mode,
  mixSelection = "random"
) {
  const id = String(ctx.from.id);

  const languagesNeeded = getSelectedLanguages(
    mode,
    mixSelection
  );

  pendingFlows.set(id, {
    step: "levels",
    mode,
    mixSelection,
    languages: languagesNeeded,
    index: 0,
    levels: {}
  });

  await askForNextLevel(ctx);
}

bot.action(/^lang:(uz|en|ru)$/, async ctx => {
  await safeAnswer(ctx);

  await beginLevelFlow(
    ctx,
    ctx.match[1]
  );
});

bot.action("lang:mix", async ctx => {
  await safeAnswer(ctx);

  const lang = getLanguage(ctx);

  await ctx.reply(
    lang.chooseMix,
    mixKeyboard
  );
});

bot.action(/^mix:(uz_en|uz_ru|en_ru|random)$/, async ctx => {
  await safeAnswer(ctx);

  await beginLevelFlow(
    ctx,
    "mix",
    ctx.match[1]
  );
});

bot.action("back:languages", async ctx => {
  await safeAnswer(ctx);

  await ctx.reply(
    getLanguage(ctx).chooseLanguage,
    languageKeyboard
  );
});

// ========================================
// TOPIC SELECTION
// ========================================

async function askForTopic(ctx) {
  const id = String(ctx.from.id);
  const flow = pendingFlows.get(id);

  if (!flow) return;

  flow.step = "topic";
  pendingFlows.set(id, flow);

  const lang = getLanguage(ctx);

  await ctx.reply(
    lang.chooseTopic,
    topicKeyboard(ctx.userLanguage || "uz")
  );
}

async function startCustomTopic(ctx) {
  const id = String(ctx.from.id);
  const flow = pendingFlows.get(id);

  if (!flow) {
    return ctx.reply(
      getLanguage(ctx).startChallengeFirst
    );
  }

  flow.step = "customTopic";
  pendingFlows.set(id, flow);

  await ctx.reply(
    getLanguage(ctx).customTopicPrompt
  );
}

async function selectTopic(ctx, selectedTopic) {
  const id = String(ctx.from.id);
  const flow = pendingFlows.get(id);

  if (!flow || flow.step !== "topic") {
    return ctx.reply(
      getLanguage(ctx).startChallengeFirst
    );
  }

  pendingFlows.delete(id);

  await createChallenge(
    ctx,
    flow.mode,
    flow.mixSelection,
    flow.levels,
    selectedTopic
  );
}

bot.action(/^topic:([a-z]+)$/, async ctx => {
  await safeAnswer(ctx);

  const topicId = ctx.match[1];

  if (topicId === "back") {
    pendingFlows.delete(String(ctx.from.id));

    return ctx.reply(
      getLanguage(ctx).chooseLanguage,
      languageKeyboard
    );
  }

  if (topicId === "custom") {
    return startCustomTopic(ctx);
  }

  const selectedTopic = topics.find(
    topic => topic.id === topicId
  );

  if (!selectedTopic) {
    return ctx.reply("⚠️ Topic not found.");
  }

  await selectTopic(
    ctx,
    selectedTopic.prompt
  );
});

// ========================================
// LEVEL SELECTION
// ========================================

bot.action(
  /^level:(uz|en|ru):(A1|A2|B1|B2|C1)$/,
  async ctx => {
    await safeAnswer(ctx);

    const id = String(ctx.from.id);
    const [, language, level] = ctx.match;

    try {
      await setLanguageLevel(
        id,
        language,
        level
      );

      const flow = pendingFlows.get(id);

      // Profil orqali darajani o'zgartirish.
      if (!flow) {
        const lang = getLanguage(ctx);

        await ctx.editMessageText(
          `${lang.levelSaved}\n\n${languageNames[language]}: ${level}`
        );

        return;
      }

      if (flow.step !== "levels") {
        return;
      }

      flow.levels[language] = level;
      flow.index++;

      if (flow.index < flow.languages.length) {
        pendingFlows.set(id, flow);

        await askForNextLevel(ctx);

        return;
      }

      pendingFlows.set(id, flow);

      await ctx.editMessageText(
        `✅ Darajalar saqlandi!

${Object.entries(flow.levels)
          .map(([key, value]) => `${languageNames[key]}: ${value}`)
          .join("\n")}`
      );

      await askForTopic(ctx);
    } catch (error) {
      console.error("Level selection error:", error);

      await ctx.reply(
        "⚠️ Darajani saqlashda xatolik."
      );
    }
  }
);

// ========================================
// CREATE CHALLENGE
// ========================================

async function createChallenge(
  ctx,
  mode,
  mixSelection = "random",
  levels = {},
  selectedTopic = ""
) {
  const id = String(ctx.from.id);
  const lang = getLanguage(ctx);

  if (pendingUsers.has(id)) {
    return ctx.reply(lang.wait);
  }

  if (!takeAiQuota(id)) {
    return ctx.reply(lang.rateLimited, mainMenu(lang));
  }

  pendingUsers.add(id);

  try {
    await saveUser(ctx);

    await setUserLanguage(
      id,
      mode,
      mixSelection
    );

    await ctx.reply(
      `${lang.aiWorking}

📝 ${lang.topic}: ${selectedTopic}`
    );

    const challenge = await generateChallenge(
      mode,
      mixSelection,
      levels,
      selectedTopic
    );

    await saveChallenge(
      id,
      challenge
    );

    const selectedName = mode === "mix"
      ? `🌐 ${mixNames[mixSelection]}`
      : modeNames[mode];

    const levelText = Object.entries(
      challenge.languageLevels || {}
    )
      .map(([key, value]) =>
        `${languageNames[key]}: ${value}`
      )
      .join("\n");

    const difficultyEmoji = {
      Easy: "🟢",
      Medium: "🟡",
      Hard: "🔴"
    };

    await ctx.reply(
      `🎯 MIXLINGO CHALLENGE

🌍 ${selectedName}

📝 ${lang.topic}: ${challenge.topic}

${difficultyEmoji[challenge.difficulty] || "🟡"} ${lang.difficulty}: ${challenge.difficulty}

🎓 ${lang.cefr}:
${levelText}

━━━━━━━━━━━━━━

📖 CHALLENGE TEXT:

${challenge.text}

━━━━━━━━━━━━━━

${lang.task}`,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Challenge error:", error);

    await ctx.reply(
      lang.challengeError,
      mainMenu(lang)
    );
  } finally {
    pendingUsers.delete(id);
  }
}

// ========================================
// SKIP CHALLENGE
// ========================================

async function skipChallenge(ctx) {
  const id = String(ctx.from.id);
  const lang = getLanguage(ctx);

  if (pendingUsers.has(id)) {
    return ctx.reply(lang.wait);
  }

  try {
    const user = await getUser(id);

    if (!user?.currentChallenge?.text) {
      pendingFlows.delete(id);

      return ctx.reply(
        lang.noChallenge,
        mainMenu(lang)
      );
    }

    await cancelChallenge(id);

    await ctx.reply(
      lang.skipped,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Skip error:", error);

    await ctx.reply(
      "⚠️ " + lang.noChallenge
    );
  }
}

bot.command("skip", skipChallenge);

// ========================================
// RESULT KEYBOARD
// ========================================

function resultKeyboard(lang) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(
        "📈 " + lang.breakdownTitle,
        "res:breakdown"
      ),
      Markup.button.callback(
        "✅ " + lang.correctTitle,
        "res:correct"
      )
    ],
    [
      Markup.button.callback(
        "❌ " + lang.missedTitle,
        "res:missed"
      ),
      Markup.button.callback(
        "💡 " + lang.feedbackTitle,
        "res:feedback"
      )
    ],
    [
      Markup.button.callback(
        "📖 " + lang.idealTitle,
        "res:ideal"
      ),
      Markup.button.callback(
        "📚 " + lang.vocabularyTitle,
        "res:vocab:0"
      )
    ],
    [
      Markup.button.callback(
        lang.nextChallenge,
        "res:next"
      )
    ]
  ]);
}

function resultSummary(result, lang) {
  const levels = Object.entries(
    result.languageLevels || {}
  )
    .map(([key, value]) =>
      `${languageNames[key]}: ${value}`
    )
    .join("\n");

  return `${lang.resultTitle}

⭐ ${lang.score.toUpperCase()}: ${result.score}/100

📝 ${lang.topic}: ${result.topic || "Challenge"}

🎯 ${lang.difficulty}: ${result.difficulty || "Medium"}

🎓 ${lang.cefr}:
${levels || result.cefrLevel || "B1"}

━━━━━━━━━━━━━━

${lang.keepLearning}`;
}

function formatList(items, prefix) {
  if (!Array.isArray(items) || !items.length) {
    return "—";
  }

  return items
    .slice(0, 20)
    .map(item => `${prefix} ${String(item)}`)
    .join("\n\n");
}

function formatBreakdown(
  breakdown = {},
  interfaceLanguage = "uz"
) {
  const labels = {
    uz: {
      meaning: "🧠 Mazmunni tushunish",
      languages: "🌍 Tillarni aniqlash",
      expressions: "💬 Iboralar va slang",
      context: "📌 Kontekst va tafsilotlar",
      clarity: "✍️ Javob aniqligi"
    },

    en: {
      meaning: "🧠 Meaning",
      languages: "🌍 Language identification",
      expressions: "💬 Expressions and slang",
      context: "📌 Context and details",
      clarity: "✍️ Answer clarity"
    },

    ru: {
      meaning: "🧠 Понимание смысла",
      languages: "🌍 Определение языков",
      expressions: "💬 Выражения и сленг",
      context: "📌 Контекст и детали",
      clarity: "✍️ Ясность ответа"
    }
  };

  const selected = labels[interfaceLanguage] || labels.uz;

  return Object.keys(selected)
    .map(key =>
      `${selected[key]}: ${Number(breakdown[key]) || 0}`
    )
    .join("\n");
}

function resultSectionText(result, section, lang, interfaceLanguage) {
  switch (section) {
    case "breakdown":
      return `${lang.breakdownTitle}

${formatBreakdown(
        result.breakdown,
        interfaceLanguage
      )}`;

    case "correct":
      return `${lang.correctTitle}

${formatList(result.correct, "✅")}`;

    case "missed":
      return `${lang.missedTitle}

${formatList(result.missed, "❌")}`;

    case "feedback":
      return `${lang.feedbackTitle}

${result.feedback || lang.noFeedback}`;

    case "ideal":
      return `${lang.idealTitle}

${result.idealAnswer || lang.noIdeal}`;

    default:
      return lang.noFeedback;
  }
}

async function showSavedResult(ctx) {
  const user = await getUser(ctx.from.id);
  const result = user?.lastResult;
  const lang = getLanguage(ctx);

  if (!result) {
    return ctx.reply("📭 Natija topilmadi.");
  }

  await ctx.reply(
    resultSummary(result, lang),
    resultKeyboard(lang)
  );
}

// ========================================
// RESULT SECTION CALLBACKS
// ========================================

bot.action(
  /^res:(breakdown|correct|missed|feedback|ideal)$/,
  async ctx => {
    await safeAnswer(ctx);

    const user = await getUser(ctx.from.id);
    const result = user?.lastResult;
    const lang = getLanguage(ctx);

    if (!result) {
      return ctx.reply("📭 Natija topilmadi.");
    }

    const section = ctx.match[1];

    await ctx.editMessageText(
      resultSectionText(
        result,
        section,
        lang,
        ctx.userLanguage || "uz"
      ),

      Markup.inlineKeyboard([
        [
          Markup.button.callback(
            lang.back,
            "res:back"
          )
        ]
      ])
    );
  }
);

bot.action("res:back", async ctx => {
  await safeAnswer(ctx);

  await showSavedResult(ctx);
});

// ========================================
// VOCABULARY PAGINATION
// ========================================

bot.action(/^res:vocab:(\d+)$/, async ctx => {
  await safeAnswer(ctx);

  const user = await getUser(ctx.from.id);
  const result = user?.lastResult;
  const lang = getLanguage(ctx);

  if (!result) {
    return ctx.reply("📭 Natija topilmadi.");
  }

  const vocabulary = result.vocabulary || [];
  const page = Number(ctx.match[1]);

  if (!vocabulary.length) {
    return ctx.editMessageText(
      lang.noVocabulary,

      Markup.inlineKeyboard([
        [
          Markup.button.callback(
            lang.back,
            "res:back"
          )
        ]
      ])
    );
  }

  const item = vocabulary[page];

  if (!item) return;

  const text = `${lang.vocabularyTitle}

${page + 1}/${vocabulary.length}

🔤 ${item.word}

🌍 ${item.language}

📖 ${item.meaningUz}

${item.example ? `💬 ${item.example}` : ""}`;

  const buttons = [];
  const navigation = [];

  if (page > 0) {
    navigation.push(
      Markup.button.callback(
        lang.prevWord,
        `res:vocab:${page - 1}`
      )
    );
  }

  if (page < vocabulary.length - 1) {
    navigation.push(
      Markup.button.callback(
        lang.nextWord,
        `res:vocab:${page + 1}`
      )
    );
  }

  if (navigation.length) {
    buttons.push(navigation);
  }

  buttons.push([
    Markup.button.callback(
      lang.back,
      "res:back"
    )
  ]);

  await ctx.editMessageText(
    text,
    Markup.inlineKeyboard(buttons)
  );
});

// ========================================
// NEXT CHALLENGE
// ========================================

bot.action("res:next", async ctx => {
  await safeAnswer(ctx);

  await ctx.reply(
    getLanguage(ctx).chooseLanguage,
    languageKeyboard
  );
});

// ========================================
// STATISTICS
// ========================================

async function showStatistics(ctx) {
  const lang = getLanguage(ctx);

  try {
    const user = await getUser(ctx.from.id);

    if (!user) {
      return ctx.reply(lang.startFirst);
    }

    const completed = user.completedChallenges || 0;

    const average = completed
      ? Math.round(
          (user.totalScore || 0) / completed
        )
      : 0;

    const bestScore = user.history?.length
      ? Math.max(
          ...user.history.map(item => item.score || 0)
        )
      : 0;

    await ctx.reply(
      `📊 ${lang.stats.toUpperCase()}

🎯 ${lang.completed}: ${completed}

⭐ ${lang.total}: ${user.totalScore || 0}

📈 ${lang.average}: ${average}/100

🏆 ${lang.best}: ${bestScore}/100

🔥 ${lang.streak}: ${activeStreak(user)} ${lang.days}

🥇 ${lang.bestStreak}: ${user.bestStreak || 0} ${lang.days}

📚 ${lang.vocabularyCount}: ${(user.vocabulary || []).length}`,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Statistics error:", error);

    await ctx.reply(
      "⚠️ Error loading statistics."
    );
  }
}

// ========================================
// HISTORY
// ========================================

async function showHistory(ctx) {
  const lang = getLanguage(ctx);

  try {
    const user = await getUser(ctx.from.id);
    const history = user?.history || [];

    if (!history.length) {
      return ctx.reply(
        lang.noHistory,
        mainMenu(lang)
      );
    }

    const latest = history
      .slice(-5)
      .reverse();

    const message = latest
      .map((item, index) =>
        `${index + 1}. ⭐ ${item.score}/100

🌍 ${modeNames[item.languageMode] || "Mix"}

📝 ${item.topic || "Challenge"}

🎓 ${item.cefrLevel || "—"}

📖 ${(item.text || "").slice(0, 100)}`
      )
      .join("\n\n━━━━━━━━━━━━━━\n\n");

    await ctx.reply(
      `${lang.historyTitle}\n\n${message}`,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("History error:", error);

    await ctx.reply(
      "⚠️ Error loading history."
    );
  }
}

// ========================================
// PROFILE
// ========================================

async function showProfile(ctx) {
  const lang = getLanguage(ctx);

  try {
    const user = await getUser(ctx.from.id);

    if (!user) {
      return ctx.reply(lang.startFirst);
    }

    const levels = ["uz", "en", "ru"]
      .map(key =>
        `${languageNames[key]}: ${user.languageLevels?.[key] || "—"}`
      )
      .join("\n");

    const registered = user.createdAt
      ? new Date(user.createdAt).toLocaleDateString()
      : lang.notSet;

    const username = user.username
      ? `@${user.username}`
      : lang.notSet;

    await ctx.reply(
      `${lang.profileTitle}

👤 ${user.firstName || "User"}

${lang.username}: ${username}

📅 ${lang.registered}: ${registered}

${lang.levelsTitle}

${levels}

🎯 ${lang.completed}: ${user.completedChallenges || 0}

⭐ ${lang.total}: ${user.totalScore || 0}`,

      Markup.inlineKeyboard([
        [
          Markup.button.callback(
            lang.changeLevels,
            "profile:levels"
          )
        ]
      ])
    );
  } catch (error) {
    console.error("Profile error:", error);

    await ctx.reply(
      "⚠️ Error loading profile."
    );
  }
}

bot.action("profile:levels", async ctx => {
  await safeAnswer(ctx);

  const lang = getLanguage(ctx);

  await ctx.editMessageText(
    lang.chooseLevelLanguage,

    Markup.inlineKeyboard([
      [
        Markup.button.callback(
          languageNames.uz,
          "profile:lang:uz"
        ),

        Markup.button.callback(
          languageNames.en,
          "profile:lang:en"
        )
      ],

      [
        Markup.button.callback(
          languageNames.ru,
          "profile:lang:ru"
        )
      ]
    ])
  );
});

bot.action(
  /^profile:lang:(uz|en|ru)$/,
  async ctx => {
    await safeAnswer(ctx);

    const language = ctx.match[1];
    const user = await getUser(ctx.from.id);
    const lang = getLanguage(ctx);

    await ctx.editMessageText(
      `${lang.chooseLevel}

${languageNames[language]}

${lang.currentLevel}: ${user?.languageLevels?.[language] || "—"}`,

      levelKeyboard(
        language,
        user?.languageLevels?.[language]
      )
    );
  }
);

// ========================================
// ABOUT
// ========================================

async function showAbout(ctx) {
  const lang = getLanguage(ctx);

  await ctx.reply(
    lang.aboutText,
    mainMenu(lang)
  );
}

// ========================================
// DAILY REMINDERS
// ========================================

bot.command("reminders", async ctx => {
  const lang = getLanguage(ctx);

  try {
    const user = await getUser(ctx.from.id);

    if (!user) {
      return ctx.reply(lang.startFirst);
    }

    const enabled = user.remindersEnabled === false;
    await setReminders(ctx.from.id, enabled);

    await ctx.reply(
      enabled ? lang.remindersOn : lang.remindersOff,
      mainMenu(lang)
    );
  } catch (error) {
    console.error("Reminders toggle error:", error);
  }
});

let reminderRunning = false;

async function sendDailyReminders() {
  if (
    reminderRunning ||
    !Number.isInteger(REMINDER_HOUR) ||
    REMINDER_HOUR < 0 ||
    currentHour() !== REMINDER_HOUR
  ) {
    return;
  }

  reminderRunning = true;
  const today = dateKey();
  let sent = 0;

  try {
    let user;

    // Har bir foydalanuvchi atomar "band qilinadi", shuning uchun
    // bot qayta ishga tushsa ham eslatma ikki marta yuborilmaydi.
    while ((user = await claimReminderTarget(today))) {
      const lang = languages[user.interfaceLanguage] || languages.uz;

      try {
        await bot.telegram.sendMessage(
          user.telegramId,
          lang.reminderText(activeStreak(user)),
          mainMenu(lang)
        );
        sent++;
      } catch (error) {
        // 403: foydalanuvchi botni bloklagan — boshqa yubormaymiz.
        if (error?.response?.error_code === 403) {
          await setReminders(user.telegramId, false);
        } else {
          console.warn("Reminder failed:", error.message);
        }
      }

      // Telegram limiti: sekundiga ~30 xabardan oshmaslik.
      await sleep(50);
    }
  } catch (error) {
    console.error("Daily reminders error:", error);
  } finally {
    reminderRunning = false;

    if (sent) {
      console.log(`🔔 Daily reminders sent: ${sent}`);
    }
  }
}

// ========================================
// TEXT HANDLER
// ========================================

bot.on("text", async ctx => {
  const answer = ctx.message.text;
  const id = String(ctx.from.id);
  const lang = getLanguage(ctx);

  if (answer.startsWith("/")) {
    if (answer === "/cancel") {
      pendingFlows.delete(id);

      return ctx.reply(
        lang.topicCancelled,
        mainMenu(lang)
      );
    }

    return;
  }

  // CUSTOM TOPIC INPUT
  const flow = pendingFlows.get(id);

  if (flow?.step === "customTopic") {
    const selectedTopic = answer.trim();

    if (selectedTopic.length < 3) {
      return ctx.reply(lang.topicTooShort);
    }

    if (selectedTopic.length > 150) {
      return ctx.reply(lang.topicTooLong);
    }

    pendingFlows.delete(id);

    return createChallenge(
      ctx,
      flow.mode,
      flow.mixSelection,
      flow.levels,
      selectedTopic
    );
  }

  // MENU BUTTONS
  const menuActions = {
    start: async () => {
      await ctx.reply(
        lang.chooseLanguage,
        languageKeyboard
      );
    },

    skip: async () => {
      await skipChallenge(ctx);
    },

    stats: async () => {
      await showStatistics(ctx);
    },

    history: async () => {
      await showHistory(ctx);
    },

    profile: async () => {
      await showProfile(ctx);
    },

    about: async () => {
      await showAbout(ctx);
    }
  };

  const menuKey = menuLookup.get(answer);

  if (menuKey) {
    return menuActions[menuKey]();
  }

  if (pendingUsers.has(id)) {
    return ctx.reply(lang.wait);
  }

  if (answer.length > 4000) {
    return ctx.reply(lang.answerTooLong);
  }

  // ANSWER EVALUATION
  pendingUsers.add(id);

  try {
    const user = await getUser(id);

    if (!user) {
      return ctx.reply(lang.startFirst);
    }

    if (!user.currentChallenge?.text) {
      return ctx.reply(
        lang.startChallengeFirst,
        mainMenu(lang)
      );
    }

    if (!takeAiQuota(id)) {
      return ctx.reply(lang.rateLimited);
    }

    await ctx.reply(lang.checking);

    const challenge = user.currentChallenge;

    const result = await checkAnswer(
      challenge,
      answer
    );

    result.challengeText = challenge.text;
    result.languageMode = challenge.languageMode || "mix";
    result.topic = challenge.topic || "";
    result.difficulty = challenge.difficulty || "Medium";
    result.cefrLevel = challenge.cefrLevel || "B1";
    result.languageLevels = challenge.languageLevels || {};

    const saved = await finishChallenge(
      id,
      answer,
      result
    );

    if (!saved) {
      return ctx.reply(
        lang.alreadyFinished,
        mainMenu(lang)
      );
    }

    await ctx.reply(
      `${resultSummary(result, lang)}

🔥 ${lang.streak}: ${saved.streak || 1} ${lang.days}`,
      resultKeyboard(lang)
    );
  } catch (error) {
    console.error(
      "Answer evaluation error:",
      error
    );

    await ctx.reply(
      lang.evaluationError,
      mainMenu(lang)
    );
  } finally {
    pendingUsers.delete(id);
  }
});

// ========================================
// TELEGRAM ERRORS
// ========================================

bot.catch(error => {
  console.error(
    "Telegram update error:",
    error
  );
});

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function getErrorCode(error) {
  return error?.code ||
    error?.cause?.code ||
    error?.response?.error_code ||
    null;
}

function isRetryable(error) {
  const code = getErrorCode(error);
  const message = String(error?.message || "");

  if (
    code === 409 ||
    message.includes("409 Conflict")
  ) {
    return false;
  }

  return [
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNREFUSED",
    "EAI_AGAIN",
    "ENOTFOUND",
    "EHOSTUNREACH"
  ].includes(code) ||
    message.includes("ECONNRESET") ||
    message.includes("ETIMEDOUT") ||
    message.includes("FetchError");
}

// ========================================
// START BOT
// ========================================

async function start() {
  await connectDB();

  console.log("🔄 Connecting to Telegram...");
  console.log(`🤖 AI model: ${ACTIVE_MODEL}`);

  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      console.log(
        `📡 Telegram connection attempt ${attempt}/5`
      );

      // Telegraf 4.16: launch() bot to'xtaguncha tugamaydi,
      // shuning uchun ishga tushganini onLaunch callback bildiradi.
      await bot.launch(
        { dropPendingUpdates: true },
        () => {
          console.log("✅ MIXLINGO is running!");
          onLaunched().catch(error =>
            console.error("Post-launch setup error:", error)
          );
        }
      );

      return;
    } catch (error) {
      console.error(
        "Telegram startup error:",
        error.message
      );

      if (
        !isRetryable(error) ||
        attempt === 5
      ) {
        throw error;
      }

      const delay = Math.min(
        2000 * attempt,
        10000
      );

      console.log(
        `⏳ Retrying in ${delay / 1000} seconds...`
      );

      await sleep(delay);
    }
  }
}

async function onLaunched() {
  await bot.telegram.setMyCommands([
    { command: "start", description: "Start / Boshlash" },
    { command: "skip", description: "Skip challenge" },
    { command: "language", description: "Interface language" },
    { command: "reminders", description: "Daily reminders on/off" }
  ]);

  if (HAS_MINI_APP) {
    await bot.telegram.setChatMenuButton({
      menuButton: {
        type: "web_app",
        text: "MIXLINGO",
        web_app: { url: MINI_APP_URL }
      }
    });
    console.log(`📱 Mini App: ${MINI_APP_URL}`);
  } else {
    console.warn(
      "⚠️ MINI_APP_URL (https) berilmagan — Mini App tugmasi ko'rsatilmaydi."
    );
  }

  setInterval(sendDailyReminders, 10 * 60 * 1000).unref();
  sendDailyReminders();
}

start().catch(error => {
  console.error(
    "❌ MIXLINGO startup failed:",
    error
  );

  process.exit(1);
});

process.once("SIGINT", () => {
  bot.stop("SIGINT");
});

process.once("SIGTERM", () => {
  bot.stop("SIGTERM");
});
