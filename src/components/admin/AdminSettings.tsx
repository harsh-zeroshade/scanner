import { useState } from 'react';
import type { FormEvent } from 'react';
import { MessageCircle, RotateCcw, Save, ShieldCheck, Sparkles } from 'lucide-react';
import type { Settings, Store } from '../../lib/types';
import { getActiveStoreId, saveStoreSettings } from '../../lib/admin';
import { resetDemoData } from '../../lib/localDb';
import { daysLeft, formatDateShort, formatMoney, storeStatus } from '../../lib/stores';

const inputClass =
  'w-full rounded-xl border border-[var(--brand-light)] bg-[#FAFCFB] px-3 py-2.5 text-[12px] font-semibold text-[#173B34] outline-none transition placeholder:font-medium placeholder:text-[#B9C9C3] focus:border-[var(--brand)]';

export default function AdminSettings({
  settings,
  adminStore,
  demo,
  onSaved,
  onReloadAll,
}: {
  settings: Settings | null;
  adminStore: Store | null;
  demo: boolean;
  onSaved: (settings: Settings) => void;
  onReloadAll: () => void;
}) {
  const [form, setForm] = useState({
    store_name: settings?.store_name || '',
    tagline: settings?.tagline || '',
    whatsapp_number: settings?.whatsapp_number || '',
    discount_percent: String(settings?.discount_percent ?? 0),
    theme_color: settings?.theme_color || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const name = form.store_name.trim();
    const discount = Number(form.discount_percent);
    if (!name) { setError('Store name is required'); return; }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError('Discount must be between 0 and 100%');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveStoreSettings(demo, {
        store_name: name,
        tagline: form.tagline.trim(),
        whatsapp_number: form.whatsapp_number.trim(),
        discount_percent: discount,
        theme_color: form.theme_color.trim() || undefined,
      });
      onSaved(saved);
      setNotice('Store settings saved.');
    } catch (err) {
      setError((err as Error).message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!window.confirm('Reset demo products, orders and settings of this store? This cannot be undone.')) return;
    resetDemoData(getActiveStoreId());
    setNotice('Demo data reset for this store.');
    onReloadAll();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <form onSubmit={save} className="rounded-[22px] border border-[var(--brand-light)] bg-white p-5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
        <h2 className="text-[15px] font-extrabold text-[#123A32]">Store settings</h2>
        <p className="mt-1 text-[11px] font-medium text-[#7C948D]">
          These details show on the customer catalog, receipt and greeting message.
        </p>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Store name *</span>
            <input value={form.store_name} onChange={(e) => setForm((f) => ({ ...f, store_name: e.target.value }))} placeholder="Medora Pharmacy" className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Tagline</span>
            <input value={form.tagline} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} placeholder="In-store self ordering — scan, pick, collect" className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Store WhatsApp number</span>
            <input value={form.whatsapp_number} onChange={(e) => setForm((f) => ({ ...f, whatsapp_number: e.target.value }))} placeholder="e.g. 919876543210" className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Brand color</span>
            <div className="flex items-center gap-2">
              <input type="color" value={form.theme_color || '#0B7A5C'} onChange={(e) => setForm((f) => ({ ...f, theme_color: e.target.value }))} className="h-10 w-12 rounded-lg border border-[var(--brand-light)] bg-white" />
              <input value={form.theme_color} onChange={(e) => setForm((f) => ({ ...f, theme_color: e.target.value }))} placeholder="#0B7A5C" className={inputClass} />
            </div>
            <span className="mt-1 block text-[10px] text-[#8AA19A]">Changes the color of buttons and highlights for this store.</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Automatic store discount (%)</span>
            <input value={form.discount_percent} onChange={(e) => setForm((f) => ({ ...f, discount_percent: e.target.value }))} type="number" min="0" max="100" step="0.5" className={inputClass} />
            <span className="mt-1 block text-[10px] text-[#8AA19A]">Applied to every order at billing, in addition to coupons.</span>
          </label>
        </div>

        {error && <p className="mt-3 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{error}</p>}
        {notice && <p className="mt-3 rounded-xl bg-[var(--brand-light)] px-3 py-2 text-[11px] font-bold text-[var(--brand)]">{notice}</p>}

        <button type="submit" disabled={saving} className="mt-4 flex items-center gap-2 rounded-full bg-[var(--brand)] px-5 py-2.5 text-[12px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20 disabled:opacity-60">
          <Save size={14} /> {saving ? 'Saving…' : 'Save settings'}
        </button>
      </form>

      <div className="space-y-4">
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#123A32]">
            <MessageCircle size={16} className="text-[#25A85A]" /> WhatsApp receipt &amp; greeting
          </div>
          <p className="mt-2 text-[11px] leading-relaxed font-medium text-[#5F7B72]">
            When you mark an order <b>collected</b>, the customer gets the digital receipt and a greeting message on WhatsApp.
          </p>
          <ul className="mt-2 space-y-1 text-[10.5px] font-medium text-[#5F7B72]">
            <li>• Automatic sending: add <code className="rounded bg-[var(--brand-light)] px-1 font-bold">SENT_API_KEY</code> and <code className="rounded bg-[var(--brand-light)] px-1 font-bold">SENT_PROJECT_ID</code> in Vercel (Sent WhatsApp API).</li>
            <li>• Optional template mode: set <code className="rounded bg-[var(--brand-light)] px-1 font-bold">SENT_TEMPLATE_COLLECTED</code>.</li>
            <li>• No API keys? Each collected order shows one-tap “Send on WhatsApp” buttons.</li>
          </ul>
        </div>

        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#123A32]">
            <ShieldCheck size={16} className="text-[var(--brand)]" /> Store plan
          </div>
          {adminStore ? (
            <>
              <p className="mt-2 text-[11px] leading-relaxed font-medium text-[#5F7B72]">
                Plan <b className="text-[#123A32]">{adminStore.plan_label || adminStore.plan}</b>.{' '}
                {storeStatus(adminStore) === 'active'
                  ? <>Valid until <b className="text-[#123A32]">{formatDateShort(adminStore.expires_at)}</b> ({daysLeft(adminStore)} days left).</>
                  : storeStatus(adminStore) === 'expired'
                  ? <>Ended on <b className="text-[#C2542C]">{formatDateShort(adminStore.expires_at)}</b>. Ask the owner to renew it.</>
                  : 'This store is suspended. Ask the owner to activate it.'}
              </p>
              <p className="mt-2 text-[10.5px] font-medium text-[#8AA19A]">
                Paid so far: {formatMoney(adminStore.paid_total)}. The store owner manages plans and renewals from the owner console.
              </p>
            </>
          ) : (
            <p className="mt-2 text-[11px] font-medium text-[#5F7B72]">Plan details load with the store.</p>
          )}
        </div>

        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#123A32]">
            <Sparkles size={16} className="text-[var(--brand)]" /> AI automations
          </div>
          <p className="mt-2 text-[11px] leading-relaxed font-medium text-[#5F7B72]">
            The assistant, prescription reader, daily summary and product description writer use an AI model when keys are set. Without keys, built-in helpers keep them working with catalog matching and template text.
          </p>
          <ul className="mt-2 space-y-1 text-[10.5px] font-medium text-[#5F7B72]">
            <li>• Add <code className="rounded bg-[var(--brand-light)] px-1 font-bold">ARK_API_KEY</code>, <code className="rounded bg-[var(--brand-light)] px-1 font-bold">ARK_BASE_URL</code> and <code className="rounded bg-[var(--brand-light)] px-1 font-bold">ARK_MODEL</code> in Vercel (BytePlus ModelArk).</li>
            <li>• Run <code className="rounded bg-[var(--brand-light)] px-1 font-bold">supabase/upgrade.sql</code> once to add the new order and stock columns.</li>
            <li>• Order placed / ready / collected WhatsApp messages send through Sent when <code className="rounded bg-[var(--brand-light)] px-1 font-bold">SENT_API_KEY</code> is set.</li>
          </ul>
        </div>

        {demo && (
          <div className="rounded-[22px] border border-[#F1C9BC] bg-white p-5">
            <div className="text-[13px] font-extrabold text-[#123A32]">Demo data</div>
            <p className="mt-1 text-[11px] font-medium text-[#7C948D]">
              Demo mode stores products, orders and settings in this browser only.
            </p>
            <button onClick={handleReset} className="mt-3 flex items-center gap-2 rounded-full border border-[#F1C9BC] px-4 py-2.5 text-[11.5px] font-extrabold text-[#C2542C]">
              <RotateCcw size={14} /> Reset demo data
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
