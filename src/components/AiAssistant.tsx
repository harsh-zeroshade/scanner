import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, MessageCircle, Plus, Send, X } from 'lucide-react';
import { useShop } from '../contexts/ShopContext';
import { aiChat } from '../lib/ai';
import { localAssistantReply } from '../lib/insights';
import { rupee } from '../lib/api';
import { storeTypeKey, STORE_TYPE_META } from '../lib/storeType';

type Msg = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  productIds?: number[];
  source?: 'ai' | 'helper';
};

const QUICK_BY_TYPE: Record<string, string[]> = {
  pharmacy: ['Fever and headache', 'Cough and cold', 'Acidity or gas', 'Vitamins and energy', 'Baby care'],
  cafe: ['Coffee', 'Tea', 'Snacks', 'Cold drinks', 'Dessert'],
  restaurant: ['Main course', 'Starters', 'Beverages', 'Dessert', 'Combos'],
};

export default function AiAssistant({ onClose }: { onClose: () => void }) {
  const { products, addToCart, busy, store } = useShop();
  const typeKey = storeTypeKey(store?.business_type);
  const typeMeta = STORE_TYPE_META[typeKey];
  const quick = QUICK_BY_TYPE[typeKey] || QUICK_BY_TYPE.pharmacy;

  const welcome =
    typeKey === 'pharmacy'
      ? 'Tell me what you need, for example fever and headache or vitamins. I will show matching items from this store. For serious problems, please talk to the pharmacist.'
      : `Tell me what you want, for example ${quick[0].toLowerCase()} or ${quick[1].toLowerCase()}. I will show matching items from this store. For questions, please talk to the ${typeMeta.staff}.`;

  const placeholder =
    typeKey === 'pharmacy'
      ? 'e.g. I have fever and headache'
      : typeKey === 'cafe'
      ? 'e.g. I want a cold coffee'
      : 'e.g. I want a paneer dish';

  const footer =
    typeKey === 'pharmacy'
      ? 'Suggestions only, not medical advice. The pharmacist confirms every medicine at the counter.'
      : `Suggestions only. The ${typeMeta.staff} confirms every order at the counter.`;

  const [messages, setMessages] = useState<Msg[]>([
    { id: 1, role: 'assistant', text: welcome },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [added, setAdded] = useState<number[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, thinking]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;
    const history = messages
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));
    setMessages((prev) => [...prev, { id: Date.now(), role: 'user', text }]);
    setInput('');
    setThinking(true);
    try {
      let reply = '';
      let productIds: number[] = [];
      let source: 'ai' | 'helper' = 'ai';
      try {
        const res = await aiChat(text, products, history, store?.business_type);
        reply = String(res.reply || '').trim();
        productIds = Array.isArray(res.productIds) ? res.productIds : [];
      } catch {
        const local = localAssistantReply(text, products, store?.business_type);
        reply = local.reply;
        productIds = local.productIds;
        source = 'helper';
      }
      if (!reply) {
        const local = localAssistantReply(text, products, store?.business_type);
        reply = local.reply;
        productIds = local.productIds;
        source = 'helper';
      }
      const validIds = productIds.filter((id) => products.some((p) => p.id === id));
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', text: reply, productIds: validIds, source },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input).catch(() => {});
  };

  const handleAdd = async (id: number) => {
    try {
      await addToCart(id);
      setAdded((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } catch {
      /* error shown by the shop context */
    }
  };

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col justify-end bg-[var(--brand-dark)]/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88%] flex-col rounded-t-[28px] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--brand-light)] px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-dark)] text-[#FFC85A]">
            <MessageCircle size={17} />
          </span>
          <div className="flex-1">
            <div className="text-[13px] font-extrabold text-[#123A32]">Store assistant</div>
            <div className="text-[10px] font-semibold text-[#8AA19A]">Helps you find items in this store</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-light)] text-[#5F7B72]"
          >
            <X size={15} />
          </button>
        </div>

        <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div className={`max-w-[88%] ${m.role === 'user' ? '' : 'w-full'}`}>
                <div
                  className={`rounded-[18px] px-3.5 py-2.5 text-[11.5px] leading-[17px] font-medium ${
                    m.role === 'user'
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-[var(--brand-light)] text-[#2F4F46]'
                  }`}
                >
                  {m.role === 'assistant' && m.source === 'helper' && (
                    <span className="mr-1.5 rounded-full bg-[var(--brand-light)] px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide text-[#5F7B72] uppercase">
                      Store helper
                    </span>
                  )}
                  {m.role === 'assistant' && m.source === 'ai' && (
                    <span className="mr-1.5 rounded-full bg-[var(--brand)]/12 px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide text-[var(--brand)] uppercase">
                      AI
                    </span>
                  )}
                  {m.text}
                </div>

                {m.productIds && m.productIds.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {m.productIds.map((id) => {
                      const p = products.find((item) => item.id === id);
                      if (!p) return null;
                      const isAdded = added.includes(id);
                      return (
                        <div key={id} className="flex items-center gap-2 rounded-[16px] border border-[var(--brand-light)] bg-white p-2">
                          <img src={p.image_url} alt={p.name} className="h-11 w-11 shrink-0 rounded-xl bg-[var(--brand-light)] object-cover" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11.5px] font-bold text-[#173B34]">{p.name}</div>
                            <div className="text-[10px] font-semibold text-[#8AA19A]">{p.unit} · {p.brand}</div>
                            <div className="text-[11.5px] font-extrabold text-[var(--brand)]">{rupee(p.price)}</div>
                          </div>
                          <button
                            type="button"
                            disabled={!p.in_stock || busy}
                            onClick={() => handleAdd(p.id).catch(() => {})}
                            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand)] px-2.5 py-2 text-[10px] font-extrabold text-white disabled:bg-[#B9C9C3]"
                          >
                            {isAdded ? <><Check size={11} /> Added</> : <><Plus size={11} /> Add</>}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}

          {thinking && (
            <div className="flex justify-start">
              <div className="rounded-[18px] bg-[var(--brand-light)] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#5F7B72]">
                Looking in the catalog…
              </div>
            </div>
          )}

          {messages.length <= 1 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {quick.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q).catch(() => {})}
                  className="rounded-full border border-[var(--brand-light)] bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-[#3C5A52]"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={onSubmit} className="border-t border-[var(--brand-light)] px-4 pt-2.5 pb-4">
          <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={placeholder}
              maxLength={300}
              className="flex-1 rounded-2xl border border-[var(--brand-light)] bg-[#FAFCFB] px-3.5 py-3 text-[12px] font-semibold text-[#173B34] outline-none placeholder:font-medium placeholder:text-[#A9BAB4] focus:border-[var(--brand)]"
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand)] text-white disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          </div>
          <p className="mt-2 text-center text-[9.5px] leading-[14px] font-medium text-[#8AA19A]">
            {footer}
          </p>
        </form>
      </div>
    </div>
  );
}
