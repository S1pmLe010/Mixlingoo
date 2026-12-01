import "dotenv/config";

// Foydalanish: npm run set-webhook -- https://your-project.vercel.app
const baseUrl = (process.argv[2] || process.env.WEBHOOK_URL || "").replace(/\/+$/, "");

if (!process.env.BOT_TOKEN || !baseUrl) {
  console.error("BOT_TOKEN va URL kerak: npm run set-webhook -- https://your-project.vercel.app");
  process.exit(1);
}

const api = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;

const params = new URLSearchParams({
  url: `${baseUrl}/api/webhook`,
  drop_pending_updates: "true",
  allowed_updates: JSON.stringify(["message", "callback_query"])
});

if (process.env.WEBHOOK_SECRET) {
  params.set("secret_token", process.env.WEBHOOK_SECRET);
}

const set = await fetch(`${api}/setWebhook?${params}`).then(r => r.json());
console.log("setWebhook:", set);

const info = await fetch(`${api}/getWebhookInfo`).then(r => r.json());
console.log("getWebhookInfo:", info.result);
