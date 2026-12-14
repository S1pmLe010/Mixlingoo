# Mixlingoo

MIXLINGO — Telegram'da AI yordamida til o'rganish boti (o'zbek, ingliz, rus va aralash "Mix" rejimi) va unga ulangan Telegram Mini App.

## Tuzilishi

| Fayl | Vazifasi |
|---|---|
| `bot.js` | Telegram bot (Telegraf) |
| `server.js` | Mini App uchun REST API (Express) |
| `ai.js` | Gemini orqali challenge yaratish va javobni baholash |
| `database.js` | MongoDB (Mongoose) modeli va funksiyalar |
| `miniapp/` | React Mini App (Vite) |

## Ishga tushirish

```bash
npm install
cp .env.example .env   # qiymatlarni to'ldiring
npm start              # bot
npm run start:api      # API server
```

Mini App'ni build qilish (API manzili build paytida kodga yoziladi):

```bash
VITE_API_URL=https://your-api.example.com npm run build
```

`miniapp/dist` papkasini https hosting'ga joylang va o'sha manzilni `.env` dagi `MINI_APP_URL` va `WEB_APP_URL` ga yozing.

## Imkoniyatlar

- AI challenge'lar: tanlangan mavzu, til va CEFR darajasi bo'yicha
- Javobni AI baholaydi: ball, taqsimot, izoh, ideal javob, lug'at
- 🔥 Kunlik streak va kunlik eslatma (`/reminders` bilan yoqish yoki o'chirish)
- Doimiy lug'at (500 tagacha so'z)
- Mini App: botdagi tugma va chat menyusi orqali ochiladi
- AI so'rovlariga limit (`AI_REQUESTS_PER_HOUR`)

## Bot buyruqlari

- `/start` — boshlash
- `/skip` — challenge'ni o'tkazib yuborish
- `/language` — interfeys tili
- `/reminders` — kunlik eslatmalarni yoqish yoki o'chirish
- `/cancel` — mavzu kiritishni bekor qilish
