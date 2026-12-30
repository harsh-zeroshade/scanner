// Calls the server-side AI endpoint (api/ai.js). When no AI key is configured on
// the server, these calls throw and the caller uses the built-in local helpers.

import type { Product } from './types';

export type AiChatResult = { reply: string; productIds: number[] };

const catalogForAi = (products: Product[]) =>
  products.slice(0, 60).map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    price: p.price,
    unit: p.unit,
    in_stock: p.in_stock,
  }));

async function askAi<T>(body: unknown): Promise<T> {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `AI request failed (${res.status})`);
  return data as T;
}

export function aiChat(
  message: string,
  products: Product[],
  history: { role: 'user' | 'assistant'; content: string }[] = [],
  businessType?: string,
): Promise<AiChatResult> {
  return askAi<AiChatResult>({
    action: 'chat',
    message,
    history: history.slice(-6),
    products: catalogForAi(products),
    business_type: businessType,
  });
}

export function aiReadPrescription(image: string, products: Product[]): Promise<AiChatResult> {
  return askAi<AiChatResult>({
    action: 'prescription',
    image,
    products: catalogForAi(products),
  });
}

export async function aiDescribeProduct(input: {
  name: string;
  brand: string;
  category: string;
  unit: string;
  price: number;
}, businessType?: string): Promise<string> {
  const data = await askAi<{ description: string }>({ action: 'describe', product: input, business_type: businessType });
  return String(data.description || '').trim();
}

export async function aiDailySummary(stats: unknown): Promise<string> {
  const data = await askAi<{ summary: string }>({ action: 'summary', stats });
  return String(data.summary || '').trim();
}
