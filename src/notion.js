import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KB_PATH = path.join(__dirname, '..', 'data', 'kb.json');

export async function loadKnowledgeBase() {
  const notionToken = process.env.NOTION_TOKEN;
  const notionDbId = process.env.NOTION_DATABASE_ID;

  if (notionToken && notionDbId) {
    try {
      const res = await fetch(`https://api.notion.com/v1/databases/${notionDbId}/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${notionToken}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json'
        }
      });
      if (res.ok) {
        const json = await res.json();
        const items = (json.results || []).map((page, idx) => {
          const props = page.properties || {};
          const question = props.Question?.title?.[0]?.plain_text || `Питання #${idx + 1}`;
          const answer = props.Answer?.rich_text?.[0]?.plain_text || '';
          const category = props.Category?.select?.name || 'Загальне';
          const keywords = (props.Keywords?.multi_select || []).map((k) => k.name.toLowerCase());
          return { id: page.id, category, question, keywords, answer };
        });
        if (items.length > 0) {
          return { source: 'notion', items };
        }
      }
    } catch (err) {
      console.warn(`Notion API error (${err.message}), falling back to local kb.json`);
    }
  }

  const raw = fs.readFileSync(KB_PATH, 'utf-8');
  return { source: 'local-test-kb', items: JSON.parse(raw) };
}
