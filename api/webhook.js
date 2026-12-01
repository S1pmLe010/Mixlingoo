import { bot } from "../bot.js";
import { connectDB } from "../database.js";

// Vercel serverless funksiyasi: Telegram har bir update'ni shu yerga POST qiladi.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).send("MIXLINGO webhook is alive ✅");
  }

  const secret = process.env.WEBHOOK_SECRET;

  if (
    secret &&
    req.headers["x-telegram-bot-api-secret-token"] !== secret
  ) {
    return res.status(401).send("Unauthorized");
  }

  try {
    await connectDB();

    const update =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body;

    // Javob qaytarishdan OLDIN update to'liq qayta ishlanishi shart,
    // aks holda Vercel funksiyani to'xtatib qo'yadi.
    await bot.handleUpdate(update);
  } catch (error) {
    console.error("Webhook error:", error);
  }

  // Har doim 200 qaytaramiz, aks holda Telegram update'ni qayta-qayta yuboradi.
  return res.status(200).send("OK");
}
