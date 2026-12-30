// WhatsApp messaging via Sent (https://sent.dm).
// Configure SENT_API_KEY and SENT_PROJECT_ID in Vercel to send automatically.
// Optional: SENT_TEMPLATE_COLLECTED — a pre-approved template name. When set,
// messages are sent with that template and a {{message}} variable.

const SENT_ENDPOINT = 'https://api.sent.dm/v1/messages';

export function buildGreetingMessage(customerName, storeName) {
  const first = String(customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    '',
    `Thank you for shopping at ${storeName}. We hope to see you again soon.`,
    'Wishing you good health.',
  ].join('\n');
}

function toInternational(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  return digits;
}

export function whatsappConfigured() {
  return Boolean(process.env.SENT_API_KEY);
}

export async function sendWhatsAppMessages(phone, messages) {
  const apiKey = process.env.SENT_API_KEY;
  const projectId = process.env.SENT_PROJECT_ID || '';
  const template = process.env.SENT_TEMPLATE_COLLECTED || '';

  if (!apiKey) {
    return { attempted: false, sent: false, reason: 'not_configured' };
  }

  const to = toInternational(phone);
  if (!to) {
    return { attempted: true, sent: false, error: 'Customer phone number is missing' };
  }

  let delivered = 0;
  let lastError = null;

  for (const message of messages) {
    if (!message) continue;
    try {
      const payload = template
        ? { to, channel: 'whatsapp', template, variables: { message } }
        : { to, channel: 'whatsapp', text: message };
      const res = await fetch(SENT_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(projectId ? { 'X-Project-Id': projectId } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        lastError = `WhatsApp API ${res.status}: ${detail.slice(0, 200)}`;
      } else {
        delivered += 1;
      }
    } catch (err) {
      lastError = err?.message || 'WhatsApp request failed';
    }
  }

  return {
    attempted: true,
    sent: delivered > 0 && !lastError,
    delivered,
    ...(lastError ? { error: lastError } : {}),
  };
}
