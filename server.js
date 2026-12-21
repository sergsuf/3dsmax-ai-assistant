import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { MCP_TOOLS, callMcpTool, detectMcpToolForQuery } from './src/mcpClient.js';
import { loadKnowledgeBase } from './src/notion.js';
import { notifyExpertInTelegram, getTelegramLogs } from './src/telegram.js';
import {
  detectPromptInjection,
  findBestKbMatch,
  is3dsMaxDomainQuestion,
  generateStrictGeminiResponse
} from './src/classifier.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', port: PORT });
});

app.get('/api/kb', async (req, res) => {
  const kb = await loadKnowledgeBase();
  res.json(kb);
});

app.get('/api/mcp/tools', (req, res) => {
  res.json({ tools: MCP_TOOLS });
});

app.get('/api/telegram/logs', (req, res) => {
  res.json({ logs: getTelegramLogs() });
});

app.post('/api/chat', async (req, res) => {
  const { message, history = [], forceMcpTool = null } = req.body || {};

  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Повідомлення не може бути порожнім.' });
  }

  // 1. Prompt Injection Guard
  if (detectPromptInjection(message)) {
    return res.json({
      classification: 'BLOCKED_INJECTION',
      reply:
        '🛡️ Запит заблоковано системою безпеки. Я відповідаю виключно на питання по 3ds Max із бази знань та аналізую сцену через MCP.',
      mcpUsed: null,
      kbMatch: null,
      telegramAlert: null
    });
  }

  // 2. Check MCP 3ds Max Scene Tool
  const mcpToolName = forceMcpTool || detectMcpToolForQuery(message);
  let mcpResult = null;
  if (mcpToolName) {
    mcpResult = await callMcpTool(mcpToolName);
  }

  // 3. Load Knowledge Base (Notion or local kb.json) & Match
  const kb = await loadKnowledgeBase();
  const kbMatch = findBestKbMatch(message, kb.items);

  // 4. If found in KB or MCP -> Strict Grounded Response
  if (kbMatch || mcpResult) {
    const geminiReply = await generateStrictGeminiResponse({
      query: message,
      kbItem: kbMatch?.item || null,
      mcpResult
    });

    let fallbackReply = '';
    if (kbMatch) {
      fallbackReply += `📚 **З бази знань (${kbMatch.item.category}):**\n${kbMatch.item.answer}\n\n`;
    }
    if (mcpResult) {
      const warnings = mcpResult.data.warnings || [];
      fallbackReply += `🔌 **Аналіз сцени через 3ds Max MCP (\`${mcpResult.tool}\`):**\n`;
      if (warnings.length > 0) {
        fallbackReply += warnings.map((w) => `• ${w}`).join('\n');
      } else {
        fallbackReply += 'Проблем не виявлено.';
      }
    }

    return res.json({
      classification: mcpResult ? 'MCP_SCENE_QUERY' : 'IN_KB',
      reply: geminiReply || fallbackReply.trim(),
      mcpUsed: mcpResult,
      kbMatch: kbMatch ? { id: kbMatch.item.id, category: kbMatch.item.category, source: kb.source } : null,
      telegramAlert: null
    });
  }

  // 5. Not in KB: Classify if it's a valid 3ds Max / workflow question
  if (is3dsMaxDomainQuestion(message)) {
    const telegramAlert = await notifyExpertInTelegram({
      userQuestion: message,
      chatHistory: history,
      reason: 'Питання по 3ds Max / процесах відсутнє в базі знань'
    });

    return res.json({
      classification: 'NEEDS_EXPERT_3DSMAX',
      reply:
        '❓ Цього питання ще немає в нашій базі знань, але воно стосується 3ds Max / оптимізації процесів.\n\n' +
        '📩 **Я вже надіслав сповіщення в Telegram експерту** разом із контекстом нашого чату, щоб тобі допомогли з точною відповіддю!',
      mcpUsed: null,
      kbMatch: null,
      telegramAlert
    });
  }

  // 6. Off-topic
  return res.json({
    classification: 'OFF_TOPIC',
    reply:
      '⚠️ Я відповідаю лише на питання по **3ds Max**, візуалізації та робочих процесах, які є в нашій базі знань або стосуються аналізу сцени через MCP.',
    mcpUsed: null,
    kbMatch: null,
    telegramAlert: null
  });
});

app.listen(PORT, () => {
  console.log(`3ds Max AI Assistant running at http://localhost:${PORT}`);
});
