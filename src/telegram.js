// Telegram Expert Escalation Notifier
// Sends real Telegram messages when TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID are set,
// and stores a local log so the web UI can display notifications for testing.

const notificationLogs = [];

export async function notifyExpertInTelegram({ userQuestion, chatHistory = [], reason }) {
  const timestamp = new Date().toISOString();
  const recentChat = chatHistory
    .slice(-4)
    .map((m) => `${m.role === 'user' ? '👤 Візуалізатор' : '🤖 Бот'}: ${m.text}`)
    .join('\n');

  const text =
    `🚨 *Нове питання по 3ds Max (потрібна допомога експерта)*\n` +
    `📌 *Причина:* ${reason}\n` +
    `❓ *Питання:* ${userQuestion}\n\n` +
    (recentChat ? `💬 *Контекст переписки:*\n${recentChat}\n` : '');

  const entry = {
    id: `tg-${Date.now()}`,
    timestamp,
    userQuestion,
    reason,
    deliveredToTelegram: false,
    previewText: text
  };

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (token && chatId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'Markdown'
        })
      });
      if (res.ok) {
        entry.deliveredToTelegram = true;
      }
    } catch (err) {
      console.warn('Telegram send failed:', err.message);
    }
  }

  notificationLogs.unshift(entry);
  if (notificationLogs.length > 30) notificationLogs.pop();

  return entry;
}

export function getTelegramLogs() {
  return notificationLogs;
}
