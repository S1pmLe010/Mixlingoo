# Mixlingoo

AI yordamida til o'rganish Telegram boti (Telegraf + MongoDB + Gemini).

## Lokal ishga tushirish (polling)

```bash
npm install
npm run delete-webhook   # agar oldin webhook o'rnatilgan bo'lsa
npm start
```

## Vercel'ga deploy (webhook)

Vercel serverless bo'lgani uchun `bot.launch()` (polling) u yerda ishlamaydi.
Vercel'da bot `api/webhook.js` orqali **webhook** rejimida ishlaydi.

1. Repo'ni Vercel'ga import qiling (Framework: **Other**, build buyrug'i kerak emas).
2. Vercel → Project → Settings → Environment Variables:
   `BOT_TOKEN`, `MONGO_URI`, `AI_API_KEY`, `WEBHOOK_SECRET` (ixtiyoriy, tasodifiy satr).
3. MongoDB Atlas → Network Access → `0.0.0.0/0` ga ruxsat bering (Vercel IP'lari o'zgaruvchan).
4. Deploy qiling, so'ng webhook'ni o'rnating (lokal `.env` da ham shu `BOT_TOKEN` va `WEBHOOK_SECRET` bo'lsin):

```bash
npm run set-webhook -- https://<project>.vercel.app
```

`https://<project>.vercel.app/api/webhook` brauzerda ochilsa "webhook is alive" chiqishi kerak.

> Eslatma: webhook o'rnatilgan paytda lokal `npm start` ishlamaydi (409 Conflict).
> Lokalga qaytish uchun `npm run delete-webhook`.
