// AI automations for the pharmacy app (BytePlus ModelArk, OpenAI-compatible API).
// Configure these env vars in Vercel:
//   ARK_API_KEY   — API key
//   ARK_BASE_URL  — e.g. https://ark.ap-southeast.bytepluses.com/api/v3
//   ARK_MODEL     — a chat model id (use a vision-capable model for prescriptions)
// Without keys this endpoint returns 503 and the frontend uses its built-in
// helpers instead (catalog matching, template descriptions and summaries).

const ARK_BASE_URL = process.env.ARK_BASE_URL || '';
const ARK_API_KEY = process.env.ARK_API_KEY || '';
const ARK_MODEL = process.env.ARK_MODEL || '';

function aiConfigured() {
  return Boolean(ARK_API_KEY && ARK_BASE_URL && ARK_MODEL);
}

async function arkChat(messages, opts = {}) {
  const base = ARK_BASE_URL.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ARK_API_KEY}`,
    },
    body: JSON.stringify({
      model: ARK_MODEL,
      messages,
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 700,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`AI API ${res.status}: ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

function parseJsonReply(raw) {
  if (!raw) return {};
  const cleaned = String(raw).replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return {};
      }
    }
    return {};
  }
}

function catalogText(products) {
  const list = Array.isArray(products) ? products.slice(0, 60) : [];
  return list
    .map((p) => `${p.id}|${String(p.name || '').slice(0, 80)}|${String(p.brand || '').slice(0, 40)}|${String(p.category || '').slice(0, 40)}|${p.price}|${p.in_stock ? 'in_stock' : 'out_of_stock'}`)
    .join('\n');
}

function validProductIds(ids, products) {
  const valid = new Set((Array.isArray(products) ? products : []).map((p) => Number(p.id)));
  if (!Array.isArray(ids)) return [];
  const out = [];
  for (const raw of ids) {
    const id = Number(raw);
    if (valid.has(id) && !out.includes(id)) out.push(id);
    if (out.length >= 4) break;
  }
  return out;
}

const SAFETY = 'Never give a medical diagnosis or exact dosage. For serious symptoms, tell the customer to speak with the store staff.';

function staffFor(type) {
  const t = String(type || '').toLowerCase();
  return t === 'cafe' ? 'barista' : t === 'restaurant' ? 'chef' : 'pharmacist';
}
function storeLabel(type) {
  const t = String(type || '').toLowerCase();
  return t === 'cafe' ? 'cafe' : t === 'restaurant' ? 'restaurant' : 'pharmacy';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  if (!aiConfigured()) {
    return res.status(503).json({ error: 'AI is not configured. Add ARK_API_KEY, ARK_BASE_URL and ARK_MODEL.' });
  }

  try {
    const body = req.body ?? {};
    const action = String(body.action || '');

    if (action === 'chat') {
      const message = String(body.message || '').trim().slice(0, 1000);
      if (!message) return res.status(400).json({ error: 'Message is required' });
      const products = Array.isArray(body.products) ? body.products : [];
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
      const businessType = body.business_type;
      const staff = staffFor(businessType);

      const system = [
        `You are a friendly helper for a ${storeLabel(businessType)} store that uses in-store self pickup.`,
        'Recommend ONLY products from the CATALOG list below, using their numeric ids.',
        SAFETY,
        'Reply in the same language as the customer. Keep the reply short (max 45 words).',
        'Return ONLY JSON in this shape: {"reply": "text", "productIds": [ids from catalog]}',
        `If nothing in the catalog fits, return an empty productIds list and ask the customer to speak with the ${staff}.`,
        '',
        'CATALOG (id|name|brand|category|price|stock):',
        catalogText(products),
      ].join('\n');

      const messages = [
        { role: 'system', content: system },
        ...history
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
          .map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 600) })),
        { role: 'user', content: message },
      ];

      const raw = await arkChat(messages);
      const parsed = parseJsonReply(raw);
      const reply = String(parsed.reply || '').trim() || `Please ask the ${staff} for help with this item.`;
      return res.status(200).json({ reply, productIds: validProductIds(parsed.productIds, products) });
    }

    if (action === 'prescription') {
      const image = body.image;
      if (typeof image !== 'string' || !image.startsWith('data:image/')) {
        return res.status(400).json({ error: 'Prescription image is required' });
      }
      if (image.length > 1500000) {
        return res.status(413).json({ error: 'Image is too large' });
      }
      const products = Array.isArray(body.products) ? body.products : [];
      const staff = staffFor(body.business_type);

      const instruction = [
        'You help a pharmacy counter read a doctor prescription photo.',
        'List the medicine names you can read. Match a medicine to the CATALOG only when you are confident.',
        'Never invent a medicine or a product id. If the photo is unclear, say so and suggest the pharmacist check it.',
        SAFETY,
        'Return ONLY JSON: {"reply": "short summary for the customer", "productIds": [matching catalog ids]}',
        '',
        'CATALOG (id|name|brand|category|price|stock):',
        catalogText(products),
      ].join('\n');

      const raw = await arkChat([
        {
          role: 'user',
          content: [
            { type: 'text', text: instruction },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ]);
      const parsed = parseJsonReply(raw);
      const reply = String(parsed.reply || '').trim()
        || `I could not read the prescription clearly. The ${staff} will check the photo at the counter.`;
      return res.status(200).json({ reply, productIds: validProductIds(parsed.productIds, products) });
    }

    if (action === 'describe') {
      const product = body.product || {};
      const name = String(product.name || '').trim().slice(0, 120);
      const staff = staffFor(body.business_type);
      if (!name) return res.status(400).json({ error: 'Product name is required' });
      const prompt = [
        `Write a short catalog description for this ${storeLabel(body.business_type)} product.`,
        'Use 1 or 2 simple sentences, under 35 words, plain text only.',
        'Do not give dosage, medical claims or cures. Do not use emojis.',
        'Return ONLY JSON: {"description": "..."}',
        '',
        `Name: ${name}`,
        `Brand: ${String(product.brand || '').slice(0, 60)}`,
        `Category: ${String(product.category || '').slice(0, 60)}`,
        `Unit: ${String(product.unit || '').slice(0, 60)}`,
        `Price: ${Number(product.price) || 0}`,
      ].join('\n');
      const raw = await arkChat([{ role: 'user', content: prompt }], { maxTokens: 200 });
      const parsed = parseJsonReply(raw);
      const description = String(parsed.description || raw || '').replace(/^\{.*"description"\s*:\s*"/s, '').replace(/"\}$/s, '').trim();
      if (!description) return res.status(502).json({ error: 'AI returned an empty description' });
      return res.status(200).json({ description: description.slice(0, 400) });
    }

    if (action === 'summary') {
      const stats = body.stats || {};
      const prompt = [
        `You write a short end-of-day summary for a ${storeLabel(body.business_type)} store owner.`,
        'Use simple English, under 90 words, plain text with short lines or bullets.',
        'Use only the numbers in the data. Add 1 or 2 practical suggestions (for example restock or follow up).',
        'Return ONLY JSON: {"summary": "..."}',
        '',
        `DATA: ${JSON.stringify(stats).slice(0, 3000)}`,
      ].join('\n');
      const raw = await arkChat([{ role: 'user', content: prompt }], { maxTokens: 350 });
      const parsed = parseJsonReply(raw);
      const summary = String(parsed.summary || raw || '').trim();
      if (!summary) return res.status(502).json({ error: 'AI returned an empty summary' });
      return res.status(200).json({ summary: summary.slice(0, 1500) });
    }

    return res.status(400).json({ error: 'Unknown AI action' });
  } catch (err) {
    console.error('AI API error:', err);
    return res.status(502).json({ error: err.message || 'AI request failed' });
  }
}
