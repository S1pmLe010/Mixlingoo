
import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const tg = window.Telegram?.WebApp;

const translations = {
  uz: {
    home: "Home",
    challenge: "Challenge",
    vocabulary: "So‘zlar",
    statistics: "Statistika",
    profile: "Profil",
    greeting: "Xush kelibsan",
    subtitle: "Bugun yangi narsa o‘rganishga tayyormisan?",
    start: "Challenge boshlash",
    progress: "Umumiy natija",
    completed: "Yakunlangan challenge",
    average: "O‘rtacha ball",
    best: "Eng yaxshi ball",
    streak: "Streak (kun)",
    bestStreak: "Eng uzun streak",
    recent: "So‘nggi natijalar",
    noHistory: "Hozircha natijalar yo‘q.",
    generate: "Yangi challenge yaratish",
    topic: "Mavzu",
    topicPlaceholder: "Masalan: Friends, Technology...",
    mode: "Til rejimi",
    mixed: "Mix",
    answer: "Javobing",
    answerPlaceholder: "Challenge mazmunini o‘z so‘zlaring bilan tushuntir...",
    submit: "Javobni tekshirish",
    cancel: "Bekor qilish",
    result: "Natija",
    feedback: "AI izohi",
    correct: "To‘g‘ri tushunilgan",
    missed: "O‘tkazib yuborilgan",
    ideal: "To‘liq mazmuni",
    words: "Lug‘at",
    noWords: "Hozircha so‘zlar yo‘q.",
    level: "Til darajalari",
    interface: "Interfeys tili",
    settings: "Sozlamalar",
    save: "Saqlash",
    loading: "Yuklanmoqda...",
    error: "Xatolik yuz berdi.",
    telegramOnly: "MIXLINGO faqat Telegram ichida ishlaydi.",
    openTelegram: "Bot orqali Mini App'ni oching.",
    retry: "Qayta urinish",
    easy: "Oson",
    medium: "O‘rtacha",
    hard: "Qiyin",
    noChallenge: "Hozircha faol challenge yo‘q.",
    chooseLevel: "Darajani tanlang",
    total: "Jami ball",
    history: "Challenge tarixi",
    noVocabulary: "Yangi so‘zlarni o‘rganishni boshlang.",
    account: "Telegram akkaunt",
    languageMode: "O‘rganish rejimi",
    singleUz: "Uzbek",
    singleEn: "English",
    singleRu: "Russian",
    mixedMode: "Mixed languages",
    mixPair: "Aralash tillar",
    random: "Random",
    saved: "Saqlandi",
    generating: "Challenge yaratilmoqda...",
    checking: "Javob tekshirilmoqda...",
    wordsLearned: "O‘rganilgan so‘zlar",
    challengeInfo: "Matnni o‘qi va mazmunini tushuntir.",
    logout: "Telegram orqali kirilgan",
    back: "Ortga",
    emptyAnswer: "Javob yozishing kerak.",
    topicOptional: "Ixtiyoriy"
  },
  en: {
    home: "Home",
    challenge: "Challenge",
    vocabulary: "Vocabulary",
    statistics: "Statistics",
    profile: "Profile",
    greeting: "Welcome",
    subtitle: "Ready to learn something new today?",
    start: "Start challenge",
    progress: "Overall progress",
    completed: "Completed challenges",
    average: "Average score",
    best: "Best score",
    streak: "Streak (days)",
    bestStreak: "Longest streak",
    recent: "Recent results",
    noHistory: "No results yet.",
    generate: "Generate challenge",
    topic: "Topic",
    topicPlaceholder: "For example: Friends, Technology...",
    mode: "Language mode",
    mixed: "Mix",
    answer: "Your answer",
    answerPlaceholder: "Explain the meaning in your own words...",
    submit: "Check answer",
    cancel: "Cancel",
    result: "Result",
    feedback: "AI feedback",
    correct: "Understood correctly",
    missed: "Missed details",
    ideal: "Full meaning",
    words: "Vocabulary",
    noWords: "No vocabulary yet.",
    level: "Language levels",
    interface: "Interface language",
    settings: "Settings",
    save: "Save",
    loading: "Loading...",
    error: "Something went wrong.",
    telegramOnly: "MIXLINGO works inside Telegram only.",
    openTelegram: "Open the Mini App through the bot.",
    retry: "Try again",
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    noChallenge: "No active challenge.",
    chooseLevel: "Choose level",
    total: "Total score",
    history: "Challenge history",
    noVocabulary: "Start learning new words.",
    account: "Telegram account",
    languageMode: "Learning mode",
    singleUz: "Uzbek",
    singleEn: "English",
    singleRu: "Russian",
    mixedMode: "Mixed languages",
    mixPair: "Language combination",
    random: "Random",
    saved: "Saved",
    generating: "Generating challenge...",
    checking: "Checking answer...",
    wordsLearned: "Words learned",
    challengeInfo: "Read the text and explain its meaning.",
    logout: "Connected with Telegram",
    back: "Back",
    emptyAnswer: "Please write an answer.",
    topicOptional: "Optional"
  },
  ru: {
    home: "Главная",
    challenge: "Задание",
    vocabulary: "Слова",
    statistics: "Статистика",
    profile: "Профиль",
    greeting: "Добро пожаловать",
    subtitle: "Готов изучать что-то новое сегодня?",
    start: "Начать задание",
    progress: "Общий прогресс",
    completed: "Завершённые задания",
    average: "Средний балл",
    best: "Лучший результат",
    streak: "Серия (дни)",
    bestStreak: "Лучшая серия",
    recent: "Последние результаты",
    noHistory: "Результатов пока нет.",
    generate: "Создать задание",
    topic: "Тема",
    topicPlaceholder: "Например: Friends, Technology...",
    mode: "Языковой режим",
    mixed: "Mix",
    answer: "Твой ответ",
    answerPlaceholder: "Объясни смысл своими словами...",
    submit: "Проверить ответ",
    cancel: "Отменить",
    result: "Результат",
    feedback: "Комментарий AI",
    correct: "Правильно понято",
    missed: "Пропущенные детали",
    ideal: "Полный смысл",
    words: "Словарь",
    noWords: "Пока нет слов.",
    level: "Уровни языков",
    interface: "Язык интерфейса",
    settings: "Настройки",
    save: "Сохранить",
    loading: "Загрузка...",
    error: "Произошла ошибка.",
    telegramOnly: "MIXLINGO работает только в Telegram.",
    openTelegram: "Открой Mini App через бота.",
    retry: "Повторить",
    easy: "Легко",
    medium: "Средне",
    hard: "Сложно",
    noChallenge: "Нет активного задания.",
    chooseLevel: "Выбери уровень",
    total: "Всего баллов",
    history: "История заданий",
    noVocabulary: "Начни изучать новые слова.",
    account: "Аккаунт Telegram",
    languageMode: "Режим обучения",
    singleUz: "Узбекский",
    singleEn: "Английский",
    singleRu: "Русский",
    mixedMode: "Смешанные языки",
    mixPair: "Комбинация языков",
    random: "Случайно",
    saved: "Сохранено",
    generating: "Создаём задание...",
    checking: "Проверяем ответ...",
    wordsLearned: "Изученные слова",
    challengeInfo: "Прочитай текст и объясни его смысл.",
    logout: "Подключено через Telegram",
    back: "Назад",
    emptyAnswer: "Напиши ответ.",
    topicOptional: "Необязательно"
  }
};

const Icon = ({ name, size = 20 }) => {
  const paths = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9"/><path d="M9 21v-7h6v7"/></>,
    challenge: <><path d="M12 3v18"/><path d="M3 12h18"/><circle cx="12" cy="12" r="9"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 17h16"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m8 14 4-4 4 3 5-7"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    arrow: <><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1z"/></>,
    check: <><path d="m5 12 4 4L19 6"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18"/><path d="M12 3a15 15 0 0 0 0 18"/></>,
    close: <><path d="m18 6-12 12"/><path d="m6 6 12 12"/></>
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
};

function App() {
  const [page, setPage] = useState("home");
  const [profile, setProfile] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [history, setHistory] = useState([]);
  const [vocabulary, setVocabulary] = useState([]);
  const [challenge, setChallenge] = useState(null);
  const [result, setResult] = useState(null);

  const [topic, setTopic] = useState("");
  const [answer, setAnswer] = useState("");
  const [mode, setMode] = useState("mix");
  const [mixSelection, setMixSelection] = useState("random");
  const [levels, setLevels] = useState({});

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [telegramMissing, setTelegramMissing] = useState(false);

  const language = profile?.interfaceLanguage || "uz";
  const t = key => translations[language]?.[key] || translations.uz[key] || key;

  const request = useCallback(async (path, options = {}) => {
    if (!tg?.initData) {
      throw new Error("Telegram authentication topilmadi.");
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `tma ${tg.initData}`,
        ...options.headers
      }
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "API error");
    }

    return data;
  }, []);

  const loadDashboard = useCallback(async () => {
    const data = await request("/api/dashboard");
    setProfile(data.profile);
    setStatistics(data.statistics);
    setHistory(data.recentHistory || []);
    setChallenge(data.profile.currentChallenge || null);
    setMode(data.profile.selectedMode || "mix");
    setMixSelection(data.profile.selectedMix || "random");
    setLevels(data.profile.languageLevels || {});
  }, [request]);

  useEffect(() => {
    tg?.ready();
    tg?.expand();

    if (!tg?.initData) {
      setTelegramMissing(true);
      setLoading(false);
      return;
    }

    loadDashboard()
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [loadDashboard]);

  const loadVocabulary = async () => {
    const data = await request("/api/vocabulary");
    setVocabulary(data.vocabulary || []);
  };

  const loadStatistics = async () => {
    const [stats, historyData] = await Promise.all([
      request("/api/statistics"),
      request("/api/history")
    ]);

    setStatistics(stats.statistics);
    setHistory(historyData.history || []);
  };

  const navigate = async nextPage => {
    setPage(nextPage);
    setError("");

    try {
      if (nextPage === "vocabulary") await loadVocabulary();
      if (nextPage === "statistics") await loadStatistics();
      if (nextPage === "profile") {
        const data = await request("/api/profile");
        setProfile(data.profile);
        setLevels(data.profile.languageLevels || {});
        setMode(data.profile.selectedMode || "mix");
        setMixSelection(data.profile.selectedMix || "random");
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const generate = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    setAnswer("");

    try {
      const data = await request("/api/challenges/generate", {
        method: "POST",
        body: JSON.stringify({
          mode,
          mixSelection,
          topic
        })
      });

      setChallenge(data.challenge);
      setPage("challenge");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async () => {
    if (!answer.trim()) {
      setError(t("emptyAnswer"));
      return;
    }

    setBusy(true);
    setError("");

    try {
      const data = await request("/api/challenges/submit", {
        method: "POST",
        body: JSON.stringify({ answer })
      });

      setResult(data.result);
      setStatistics(data.statistics);
      setChallenge(null);
      setAnswer("");
      setPage("challenge");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const cancelCurrent = async () => {
    try {
      await request("/api/challenges/current", { method: "DELETE" });
      setChallenge(null);
      setResult(null);
      setAnswer("");
    } catch (err) {
      setError(err.message);
    }
  };

  const updateInterface = async value => {
    try {
      const data = await request("/api/profile/interface-language", {
        method: "PATCH",
        body: JSON.stringify({ language: value })
      });
      setProfile(data.profile);
    } catch (err) {
      setError(err.message);
    }
  };

  const updateLevel = async (lang, value) => {
    const updated = { ...levels, [lang]: value };
    setLevels(updated);

    try {
      const data = await request("/api/profile/language-level", {
        method: "PATCH",
        body: JSON.stringify({ language: lang, level: value })
      });
      setProfile(data.profile);
    } catch (err) {
      setError(err.message);
    }
  };

  const updateMode = async value => {
    setMode(value);

    try {
      await request("/api/profile/language-mode", {
        method: "PATCH",
        body: JSON.stringify({ mode: value, mixSelection })
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const updateMix = async value => {
    setMixSelection(value);

    try {
      await request("/api/profile/language-mode", {
        method: "PATCH",
        body: JSON.stringify({ mode, mixSelection: value })
      });
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return <div className="screen-center"><div className="loader" /><p>{t("loading")}</p></div>;
  }

  if (telegramMissing) {
    return (
      <div className="screen-center">
        <div className="empty-icon"><Icon name="globe" size={30} /></div>
        <h2>{t("telegramOnly")}</h2>
        <p>{t("openTelegram")}</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="screen-center">
        <h2>{t("error")}</h2>
        <p>{error}</p>
        <button className="primary-btn" onClick={() => location.reload()}>{t("retry")}</button>
      </div>
    );
  }

  const navItems = [
    ["home", "home"],
    ["challenge", "challenge"],
    ["vocabulary", "book"],
    ["statistics", "chart"],
    ["profile", "user"]
  ];

  const scorePercent = Math.min(100, statistics?.averageScore || 0);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">M</div>
          <span>MIXLINGO</span>
        </div>
        <div className="user-mini">
          <div className="avatar">
            {(profile.firstName || "U").charAt(0).toUpperCase()}
          </div>
          <span>{profile.firstName}</span>
        </div>
      </header>

      <main className="main-content">
        {error && (
          <div className="error-banner">
            <span>{error}</span>
            <button onClick={() => setError("")}><Icon name="close" size={16} /></button>
          </div>
        )}

        {page === "home" && (
          <section className="page">
            <div className="welcome">
              <p className="eyebrow">MIXLINGO · AI LANGUAGE LEARNING</p>
              <h1>{t("greeting")}, {profile.firstName}.</h1>
              <p className="muted">{t("subtitle")}</p>
            </div>

            <div className="hero-card">
              <div className="hero-copy">
                <span className="hero-tag"><Icon name="spark" size={14} /> AI POWERED</span>
                <h2>Learn languages.<br />Think differently.</h2>
                <p>{t("challengeInfo")}</p>
                <button className="hero-btn" onClick={() => navigate("challenge")}>
                  {t("start")} <Icon name="arrow" size={17} />
                </button>
              </div>
              <div className="hero-decoration">M</div>
            </div>

            <div className="section-heading">
              <h2>{t("progress")}</h2>
              <button className="text-btn" onClick={() => navigate("statistics")}>
                {t("statistics")} <Icon name="arrow" size={15} />
              </button>
            </div>

            <div className="stats-grid">
              <StatCard label={t("completed")} value={statistics?.completedChallenges || 0} icon="check" />
              <StatCard label={t("average")} value={`${statistics?.averageScore || 0}%`} icon="chart" />
              <StatCard label={t("best")} value={`${statistics?.bestScore || 0}%`} icon="spark" />
              <StatCard label={t("streak")} value={`🔥 ${statistics?.streak || 0}`} icon="spark" />
            </div>

            <div className="section-heading">
              <h2>{t("recent")}</h2>
            </div>

            {history.length ? (
              <div className="history-list">
                {history.slice(0, 5).map((item, index) => (
                  <HistoryItem key={item._id || index} item={item} />
                ))}
              </div>
            ) : (
              <EmptyState text={t("noHistory")} />
            )}
          </section>
        )}

        {page === "challenge" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">YOUR LEARNING SPACE</p>
              <h1>{t("challenge")}</h1>
              <p className="muted">{t("challengeInfo")}</p>
            </div>

            {result ? (
              <div className="result-card">
                <div className="score-circle">
                  <strong>{result.score}</strong>
                  <span>/ 100</span>
                </div>
                <h2>{t("result")}</h2>
                <p className="muted">{result.feedback}</p>

                <div className="breakdown">
                  {Object.entries(result.breakdown || {}).map(([key, value]) => (
                    <div className="breakdown-row" key={key}>
                      <span>{key}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>

                <InfoBlock title={t("correct")} items={result.correct} />
                <InfoBlock title={t("missed")} items={result.missed} />
                <div className="info-block">
                  <h3>{t("ideal")}</h3>
                  <p>{result.idealAnswer}</p>
                </div>

                <div className="info-block">
                  <h3>{t("words")}</h3>
                  {(result.vocabulary || []).map((word, i) => (
                    <div className="word-row" key={i}>
                      <strong>{word.word}</strong>
                      <span>{word.meaningUz}</span>
                    </div>
                  ))}
                </div>

                <button className="primary-btn full-btn" onClick={() => {
                  setResult(null);
                  setPage("home");
                }}>
                  {t("back")}
                </button>
                <button className="secondary-btn full-btn" onClick={() => setResult(null)}>
                  {t("generate")}
                </button>
              </div>
            ) : challenge ? (
              <div className="challenge-card">
                <div className="challenge-meta">
                  <span className="tag">{challenge.topic}</span>
                  <span className="tag">{challenge.cefrLevel}</span>
                  <span className="tag">{challenge.difficulty}</span>
                </div>
                <div className="challenge-text">{challenge.text}</div>
                <p className="muted small">{t("challengeInfo")}</p>

                <label>{t("answer")}</label>
                <textarea
                  value={answer}
                  onChange={e => setAnswer(e.target.value)}
                  placeholder={t("answerPlaceholder")}
                  rows={5}
                  maxLength={3500}
                />
                <div className="character-count">{answer.length}/3500</div>

                <button className="primary-btn full-btn" onClick={submitAnswer} disabled={busy}>
                  {busy ? t("checking") : t("submit")}
                </button>
                <button className="secondary-btn full-btn" onClick={cancelCurrent} disabled={busy}>
                  {t("cancel")}
                </button>
              </div>
            ) : (
              <div className="generator-card">
                <div className="generator-icon"><Icon name="spark" size={25} /></div>
                <h2>{t("generate")}</h2>
                <p className="muted">AI will create a challenge based on your language level.</p>

                <label>{t("mode")}</label>
                <select value={mode} onChange={e => updateMode(e.target.value)}>
                  <option value="mix">{t("mixedMode")}</option>
                  <option value="uz">{t("singleUz")}</option>
                  <option value="en">{t("singleEn")}</option>
                  <option value="ru">{t("singleRu")}</option>
                </select>

                {mode === "mix" && (
                  <>
                    <label>{t("mixPair")}</label>
                    <select value={mixSelection} onChange={e => updateMix(e.target.value)}>
                      <option value="random">{t("random")}</option>
                      <option value="uz_en">Uzbek + English</option>
                      <option value="uz_ru">Uzbek + Russian</option>
                      <option value="en_ru">English + Russian</option>
                    </select>
                  </>
                )}

                <label>{t("topic")} <span className="muted">({t("topicOptional")})</span></label>
                <input
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                  placeholder={t("topicPlaceholder")}
                  maxLength={100}
                />

                <div className="level-preview">
                  {["uz", "en", "ru"].map(lang => (
                    <span key={lang}>{lang.toUpperCase()} · {levels[lang] || "B1"}</span>
                  ))}
                </div>

                <button className="primary-btn full-btn" onClick={generate} disabled={busy}>
                  {busy ? t("generating") : t("generate")} <Icon name="arrow" size={17} />
                </button>
              </div>
            )}
          </section>
        )}

        {page === "vocabulary" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">YOUR WORD COLLECTION</p>
              <h1>{t("vocabulary")}</h1>
              <p className="muted">{t("wordsLearned")}: {vocabulary.length}</p>
            </div>

            {vocabulary.length ? (
              <div className="vocabulary-list">
                {vocabulary.map((word, index) => (
                  <div className="vocabulary-card" key={word.word + index}>
                    <div className="word-top">
                      <strong>{word.word}</strong>
                      <span className="tag">{word.language}</span>
                    </div>
                    <p>{word.meaningUz}</p>
                    {word.example && <small>{word.example}</small>}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text={t("noVocabulary")} />
            )}
          </section>
        )}

        {page === "statistics" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">YOUR LEARNING ANALYTICS</p>
              <h1>{t("statistics")}</h1>
              <p className="muted">{t("progress")}</p>
            </div>

            <div className="stats-grid">
              <StatCard label={t("completed")} value={statistics?.completedChallenges || 0} icon="check" />
              <StatCard label={t("total")} value={statistics?.totalScore || 0} icon="chart" />
              <StatCard label={t("average")} value={`${statistics?.averageScore || 0}%`} icon="spark" />
              <StatCard label={t("best")} value={`${statistics?.bestScore || 0}%`} icon="check" />
              <StatCard label={t("streak")} value={`🔥 ${statistics?.streak || 0}`} icon="spark" />
              <StatCard label={t("bestStreak")} value={statistics?.bestStreak || 0} icon="chart" />
            </div>

            <div className="progress-card">
              <div className="progress-heading">
                <strong>{t("average")}</strong>
                <strong>{scorePercent}%</strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${scorePercent}%` }} />
              </div>
            </div>

            <div className="section-heading"><h2>{t("history")}</h2></div>
            {history.length ? (
              <div className="history-list">
                {history.map((item, index) => (
                  <HistoryItem key={item._id || index} item={item} />
                ))}
              </div>
            ) : (
              <EmptyState text={t("noHistory")} />
            )}
          </section>
        )}

        {page === "profile" && (
          <section className="page">
            <div className="page-heading">
              <p className="eyebrow">YOUR ACCOUNT</p>
              <h1>{t("profile")}</h1>
            </div>

            <div className="profile-card">
              <div className="profile-avatar">
                {(profile.firstName || "U").charAt(0).toUpperCase()}
              </div>
              <h2>{profile.firstName}</h2>
              <p className="muted">{profile.username ? `@${profile.username}` : t("account")}</p>
              <span className="connected"><span /> {t("logout")}</span>
            </div>

            <div className="settings-card">
              <h2>{t("settings")}</h2>

              <label>{t("interface")}</label>
              <select value={language} onChange={e => updateInterface(e.target.value)}>
                <option value="uz">O‘zbekcha</option>
                <option value="en">English</option>
                <option value="ru">Русский</option>
              </select>

              <div className="section-heading settings-heading">
                <h3>{t("level")}</h3>
              </div>

              {[
                ["uz", "Uzbek"],
                ["en", "English"],
                ["ru", "Russian"]
              ].map(([lang, name]) => (
                <div className="level-row" key={lang}>
                  <div>
                    <strong>{name}</strong>
                    <small>{t("chooseLevel")}</small>
                  </div>
                  <select
                    value={levels[lang] || "B1"}
                    onChange={e => updateLevel(lang, e.target.value)}
                  >
                    {["A1", "A2", "B1", "B2", "C1"].map(level => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <nav className="bottom-nav">
        {navItems.map(([key, icon]) => (
          <button
            key={key}
            className={`nav-item ${page === key ? "active" : ""}`}
            onClick={() => navigate(key)}
          >
            <Icon name={icon} size={21} />
            <span>{t(key)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-icon"><Icon name={icon} size={18} /></div>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function HistoryItem({ item }) {
  return (
    <div className="history-item">
      <div className="history-icon"><Icon name="clock" size={18} /></div>
      <div className="history-info">
        <strong>{item.topic || "Challenge"}</strong>
        <span>{item.cefrLevel || "B1"} · {item.difficulty || "Medium"}</span>
      </div>
      <div className="history-score">{item.score ?? 0}<small>/100</small></div>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon name="book" size={25} /></div>
      <p>{text}</p>
    </div>
  );
}

function InfoBlock({ title, items }) {
  return (
    <div className="info-block">
      <h3>{title}</h3>
      {items?.length ? (
        <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
      ) : (
        <p className="muted">—</p>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
