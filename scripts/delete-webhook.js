import "dotenv/config";

// Lokal polling rejimiga qaytish uchun webhook'ni o'chiradi.
const res = await fetch(
  `https://api.telegram.org/bot${process.env.BOT_TOKEN}/deleteWebhook`
).then(r => r.json());

console.log("deleteWebhook:", res);
