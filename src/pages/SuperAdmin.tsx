import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban, Building2, CalendarDays, Check, Copy, ExternalLink, IndianRupee, KeyRound,
  Pencil, Plus, Power, RefreshCw, ShieldCheck, Trash2, X,
} from 'lucide-react';
import { useShop } from '../contexts/ShopContext';
import {
  DEMO_SUPER_KEY, PLANS, clearSuperKey, createStore, daysLeft, deleteStore, fetchStores,
  formatDateShort, formatMoney, makePasscode, planByKey, renewStore, setStoreStatus,
  storeStatus, superCheck, superLogin, updateStore,
} from '../lib/stores';
import type { Store, StoreInput } from '../lib/types';

const inputClass =
  'w-full rounded-xl border border-[#E5E0D5] bg-[#FBFAF7] px-3 py-2.5 text-[12px] font-semibold text-[#173B34] outline-none transition placeholder:font-medium placeholder:text-[#B9C2BC] focus:border-[var(--brand-dark)]';

function PlanOptions({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-3">
      {PLANS.map((p) => (
        <button
          type="button"
          key={p.key}
          onClick={() => onChange(p.key)}
          className={`rounded-2xl border p-3 text-left transition ${value === p.key ? 'border-[var(--brand-dark)] bg-[var(--brand-light)]' : 'border-[#E5E0D5] bg-white'}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-extrabold text-[#123A32]">{p.label}</span>
            {value === p.key && <Check size={13} className="text-[var(--brand-dark)]" />}
          </div>
          <div className="mt-1 text-[15px] font-extrabold text-[var(--brand-dark)]">{formatMoney(p.price)}</div>
          <div className="text-[10px] font-medium text-[#7C948D]">{p.blurb}</div>
        </button>
      ))}
    </div>
  );
}

const EMPTY_FORM: StoreInput = { name: '', business_type: 'pharmacy', owner_name: '', phone: '', passcode: '', plan: 'growth', notes: '' };

export default function SuperAdmin() {
  const { loading, demoMode } = useShop();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [stores, setStores] = useState<Store[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showPass, setShowPass] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [modal, setModal] = useState<'new' | 'edit' | 'renew' | null>(null);
  const [target, setTarget] = useState<Store | null>(null);
  const [form, setForm] = useState<StoreInput>(EMPTY_FORM);
  const [renewPlan, setRenewPlan] = useState('growth');
  const [renewNow, setRenewNow] = useState(0);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async (quiet = false) => {
    if (!quiet) setDataLoading(true);
    try {
      const list = await fetchStores(demoMode);
      setStores(list);
      setLoadError('');
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401) {
        clearSuperKey();
        setAuthed(false);
        setLoginError('Owner passcode is wrong or the session ended.');
      } else if (!quiet) {
        setLoadError(e.message || 'Could not load stores');
      }
    } finally {
      if (!quiet) setDataLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    if (loading) return;
    let active = true;
    superCheck(demoMode)
      .then((ok) => { if (active) setAuthed(ok); })
      .catch(() => { if (active) setAuthed(false); });
    return () => { active = false; };
  }, [loading, demoMode]);

  useEffect(() => {
    if (authed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load stores after sign-in
      loadAll().catch(() => {});
    }
  }, [authed, loadAll]);

  useEffect(() => {
    if (!authed) return;
    const id = window.setInterval(() => {
      if (!document.hidden) loadAll(true).catch(() => {});
    }, 15000);
    return () => window.clearInterval(id);
  }, [authed, loadAll]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      await superLogin(demoMode, keyInput);
      setKeyInput('');
      setAuthed(true);
    } catch (err) {
      setLoginError((err as Error).message || 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    clearSuperKey();
    setAuthed(false);
    setStores([]);
    setKeyInput('');
    setLoginError('');
    setNotice('');
  };

  const openNew = () => {
    setTarget(null);
    setForm({ ...EMPTY_FORM, passcode: makePasscode() });
    setFormError('');
    setModal('new');
  };

  const openEdit = (store: Store) => {
    setTarget(store);
    setForm({
      name: store.name,
      business_type: store.business_type,
      owner_name: store.owner_name || '',
      phone: store.phone || '',
      passcode: store.passcode,
      plan: store.plan,
      notes: store.notes || '',
    });
    setFormError('');
    setModal('edit');
  };

  const openRenew = (store: Store) => {
    setTarget(store);
    setRenewPlan(planByKey(store.plan)?.key || 'growth');
    setRenewNow(Date.now());
    setFormError('');
    setModal('renew');
  };

  const setField = (key: keyof StoreInput, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFormError('');
  };

  const submitNew = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const store = await createStore(demoMode, form);
      setModal(null);
      setNotice(`Store "${store.name}" created. Store link /s/${store.slug}. Staff passcode ${store.passcode}. Plan valid till ${formatDateShort(store.expires_at)} (${formatMoney(store.price)} collected).`);
      await loadAll(true);
    } catch (err) {
      setFormError((err as Error).message || 'Could not create the store');
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    setFormError('');
    try {
      const updated = await updateStore(demoMode, target.id, {
        name: form.name,
        owner_name: form.owner_name,
        phone: form.phone,
        passcode: form.passcode,
        notes: form.notes,
      });
      setModal(null);
      setNotice(`Store "${updated.name}" updated. Link stays /s/${updated.slug}.`);
      await loadAll(true);
    } catch (err) {
      setFormError((err as Error).message || 'Could not update the store');
    } finally {
      setSaving(false);
    }
  };

  const submitRenew = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const plan = planByKey(renewPlan);
    if (!plan) { setFormError('Choose a plan.'); return; }
    setSaving(true);
    setFormError('');
    try {
      const updated = await renewStore(demoMode, target.id, renewPlan);
      setModal(null);
      setNotice(`Store "${updated.name}" renewed on ${plan.label} till ${formatDateShort(updated.expires_at)}. ${formatMoney(plan.price)} collected.`);
      await loadAll(true);
    } catch (err) {
      setFormError((err as Error).message || 'Could not renew the store');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (store: Store) => {
    setBusyId(store.id);
    setLoadError('');
    try {
      const next = store.status === 'suspended' ? 'active' : 'suspended';
      const updated = await setStoreStatus(demoMode, store.id, next);
      setNotice(next === 'suspended'
        ? `Store "${updated.name}" suspended. Customers cannot order and staff cannot log in.`
        : `Store "${updated.name}" activated again.`);
      await loadAll(true);
    } catch (err) {
      setLoadError((err as Error).message || 'Could not change the store status');
    } finally {
      setBusyId(null);
    }
  };

  const removeStore = async (store: Store) => {
    if (!window.confirm(`Delete "${store.name}" and all of its products, orders and settings? This cannot be undone.`)) return;
    setBusyId(store.id);
    setLoadError('');
    try {
      await deleteStore(demoMode, store.id);
      setNotice(`Store "${store.name}" deleted.`);
      await loadAll(true);
    } catch (err) {
      setLoadError((err as Error).message || 'Could not delete the store');
    } finally {
      setBusyId(null);
    }
  };

  const copyLink = async (store: Store) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/s/${store.slug}`);
      setCopiedId(store.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setLoadError('Could not copy the link.');
    }
  };

  const toggleShowPass = (id: number) => {
    setShowPass((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const activeStores = stores.filter((s) => storeStatus(s) === 'active');
  const expiredCount = stores.filter((s) => storeStatus(s) === 'expired').length;
  const suspendedCount = stores.filter((s) => storeStatus(s) === 'suspended').length;
  const collected = stores.reduce((sum, s) => sum + Number(s.paid_total || 0), 0);

  if (loading || authed === null) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F6F4EF]">
        <RefreshCw size={26} className="animate-spin text-[var(--brand-dark)]" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#2A2416] px-5 py-10">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-black/5 bg-white p-7 shadow-[0_30px_80px_rgba(20,16,4,0.4)]"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2A2416] text-[#FFC85A]">
            <ShieldCheck size={26} />
          </div>
          <h1 className="text-center text-[20px] font-extrabold text-[#123A32]">Owner console</h1>
          <p className="mt-1 text-center text-[11.5px] font-medium text-[#7C948D]">
            Create stores, set staff passcodes and manage subscriptions.
          </p>

          <label className="mt-6 block">
            <span className="mb-1.5 block text-[10.5px] font-bold text-[#7C948D]">Owner passcode</span>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Enter owner passcode"
              autoFocus
              className={inputClass}
            />
          </label>
          {loginError && (
            <p className="mt-2 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{loginError}</p>
          )}
          {demoMode && (
            <p className="mt-3 rounded-xl bg-[#F6F3EC] px-3 py-2 text-[10.5px] font-semibold text-[#6B5A33]">
              Demo owner passcode: <b className="tracking-wider">{DEMO_SUPER_KEY}</b>. New stores you create here live in this browser.
            </p>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="mt-5 w-full rounded-2xl bg-[var(--brand-dark)] py-3.5 text-[13px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
          >
            {loggingIn ? 'Checking…' : 'Open owner console'}
          </button>
          <div className="mt-4 flex items-center justify-between text-[11px] font-bold">
            <Link to="/" className="text-[var(--brand)]">Back to store app</Link>
            <Link to="/admin" className="text-[#8A5A0B]">Store staff login</Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F4EF] text-[#123A32]">
      <header className="sticky top-0 z-10 border-b border-[#E5E0D5] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2A2416] text-[#FFC85A]">
              <ShieldCheck size={19} />
            </span>
            <div>
              <div className="text-[15px] font-extrabold">Owner console</div>
              <div className="text-[10.5px] font-semibold text-[#7C948D]">Stores, passcodes and paid subscriptions</div>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {demoMode && (
              <span className="rounded-full bg-[#F6F3EC] px-2.5 py-1 text-[10px] font-extrabold text-[#6B5A33]">DEMO DATA</span>
            )}
            <button
              onClick={() => loadAll().catch(() => {})}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3 py-2 text-[11px] font-bold text-[#3C5A52]"
            >
              <RefreshCw size={13} className={dataLoading ? 'animate-spin' : ''} /> Refresh
            </button>
            <Link to="/" className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3 py-2 text-[11px] font-bold text-[#3C5A52]">
              <ExternalLink size={13} /> Store app
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
        {loadError && (
          <div className="flex items-center justify-between rounded-2xl bg-[#FDECE6] px-4 py-3 text-[12px] font-bold text-[#C2542C]">
            {loadError}
            <button onClick={() => setLoadError('')} className="underline">Dismiss</button>
          </div>
        )}
        {notice && (
          <div className="flex items-start justify-between gap-3 rounded-2xl bg-[var(--brand-light)] px-4 py-3 text-[11.5px] font-bold text-[var(--brand-dark)]">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="shrink-0 underline">Dismiss</button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-[22px] border border-[#E5E0D5] bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F1EEE7] text-[var(--brand-dark)]"><Building2 size={17} /></span>
            <div className="mt-3 text-[22px] leading-none font-extrabold">{stores.length}</div>
            <div className="mt-1.5 text-[11.5px] font-bold text-[#3C5A52]">Stores</div>
            <div className="text-[10px] font-medium text-[#8AA19A]">Total created by you</div>
          </div>
          <div className="rounded-[22px] border border-[#E5E0D5] bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-light)] text-[var(--brand-dark)]"><Check size={17} /></span>
            <div className="mt-3 text-[22px] leading-none font-extrabold">{activeStores.length}</div>
            <div className="mt-1.5 text-[11.5px] font-bold text-[#3C5A52]">Active now</div>
            <div className="text-[10px] font-medium text-[#8AA19A]">Can take orders</div>
          </div>
          <div className="rounded-[22px] border border-[#E5E0D5] bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDECE6] text-[#C2542C]"><CalendarDays size={17} /></span>
            <div className="mt-3 text-[22px] leading-none font-extrabold">{expiredCount} / {suspendedCount}</div>
            <div className="mt-1.5 text-[11.5px] font-bold text-[#3C5A52]">Expired / suspended</div>
            <div className="text-[10px] font-medium text-[#8AA19A]">Blocked until renewed</div>
          </div>
          <div className="rounded-[22px] border border-[#E5E0D5] bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3FF] text-[#2B62A8]"><IndianRupee size={17} /></span>
            <div className="mt-3 text-[22px] leading-none font-extrabold">{formatMoney(collected)}</div>
            <div className="mt-1.5 text-[11.5px] font-bold text-[#3C5A52]">Collected</div>
            <div className="text-[10px] font-medium text-[#8AA19A]">Plan payments so far</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#123A32]">Your stores</h2>
            <p className="text-[11px] font-medium text-[#7C948D]">
              Every store has its own products, orders, settings and QR link. Each store needs a paid plan. There is no free plan.
            </p>
          </div>
          <button
            onClick={openNew}
            className="flex items-center gap-1.5 rounded-full bg-[var(--brand-dark)] px-4 py-2.5 text-[12px] font-extrabold text-white"
          >
            <Plus size={15} /> New store
          </button>
        </div>

        {stores.length === 0 ? (
          <div className="rounded-[22px] border border-[#E5E0D5] bg-white px-6 py-12 text-center">
            <Building2 size={26} className="mx-auto text-[var(--brand-dark)]" />
            <p className="mt-3 text-[13px] font-extrabold">No stores yet</p>
            <p className="mt-1 text-[11px] text-[#8AA19A]">Create your first store to start a paid subscription.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {stores.map((store) => {
              const state = storeStatus(store);
              const left = daysLeft(store);
              const busy = busyId === store.id;
              return (
                <div key={store.id} className="rounded-[22px] border border-[#E5E0D5] bg-white p-4 shadow-[0_4px_18px_rgba(60,50,20,0.04)]">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F1EEE7] text-[var(--brand-dark)]">
                      <Building2 size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-extrabold text-[#123A32]">{store.name}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                          state === 'active'
                            ? 'bg-[var(--brand-light)] text-[var(--brand-dark)]'
                            : state === 'expired'
                            ? 'bg-[#FFF1CC] text-[#8A5A0B]'
                            : 'bg-[#FDECE6] text-[#C2542C]'
                        }`}>
                          {state === 'active' ? `ACTIVE · ${left} ${left === 1 ? 'DAY' : 'DAYS'} LEFT` : state === 'expired' ? 'EXPIRED' : 'SUSPENDED'}
                        </span>
                      </div>
                      <div className="mt-1 text-[10.5px] font-semibold text-[#7C948D]">
                        {store.plan_label || store.plan} · Ends {formatDateShort(store.expires_at)} · Paid {formatMoney(store.paid_total)}
                      </div>
                      <div className="mt-1 text-[10.5px] font-medium text-[#8AA19A]">
                        {store.owner_name || 'Owner name not set'}{store.phone ? ` · ${store.phone}` : ''}
                        {store.notes ? ` · ${store.notes}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FBFAF7] px-3 py-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--brand-dark)]">
                      <ExternalLink size={12} /> /s/{store.slug}
                    </span>
                    <button onClick={() => copyLink(store)} className="flex items-center gap-1 rounded-full border border-[#E5E0D5] bg-white px-2.5 py-1 text-[10px] font-bold text-[#3C5A52]">
                      {copiedId === store.id ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy link</>}
                    </button>
                    <a href={`/s/${store.slug}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-[#E5E0D5] bg-white px-2.5 py-1 text-[10px] font-bold text-[#3C5A52]">
                      Open store
                    </a>
                    <span className="ml-auto flex items-center gap-1.5 text-[11px] font-bold text-[#3C5A52]">
                      <KeyRound size={12} className="text-[#8A5A0B]" />
                      Passcode:
                      <b className="tracking-wider">{showPass.includes(store.id) ? store.passcode : '••••••'}</b>
                      <button onClick={() => toggleShowPass(store.id)} className="text-[10px] font-bold text-[var(--brand)] underline">
                        {showPass.includes(store.id) ? 'Hide' : 'Show'}
                      </button>
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => openRenew(store)}
                      className="flex items-center gap-1.5 rounded-full bg-[var(--brand-dark)] px-4 py-2 text-[11px] font-extrabold text-white"
                    >
                      <CalendarDays size={13} /> Renew plan
                    </button>
                    <button
                      onClick={() => openEdit(store)}
                      className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] px-4 py-2 text-[11px] font-extrabold text-[#3C5A52]"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      onClick={() => toggleStatus(store)}
                      disabled={busy}
                      className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-[11px] font-extrabold disabled:opacity-60 ${
                        store.status === 'suspended'
                          ? 'border-[var(--brand-light)] text-[var(--brand-dark)]'
                          : 'border-[#F1C9BC] text-[#C2542C]'
                      }`}
                    >
                      {store.status === 'suspended' ? <><Power size={13} /> Activate</> : <><Ban size={13} /> Suspend</>}
                    </button>
                    {store.id !== 1 && (
                      <button
                        onClick={() => removeStore(store)}
                        disabled={busy}
                        className="flex items-center gap-1.5 rounded-full border border-[#F1C9BC] px-4 py-2 text-[11px] font-extrabold text-[#C2542C] disabled:opacity-60"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {modal && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-[#2A2416]/55 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-[26px] border border-[#E5E0D5] bg-white p-5 shadow-2xl sm:p-6">
            {modal === 'new' && (
              <form onSubmit={submitNew}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#123A32]">Create a store</h2>
                    <p className="mt-1 text-[11px] font-medium text-[#7C948D]">Pick a paid plan. The store opens as soon as you save.</p>
                  </div>
                  <button type="button" onClick={() => setModal(null)} aria-label="Close" className="rounded-full bg-[#F1EEE7] p-2 text-[#5F7B72]"><X size={15} /></button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Store name *</span>
                    <input value={form.name} onChange={(e) => setField('name', e.target.value)} placeholder="e.g. Sharma Medical Store" autoFocus className={inputClass} />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Business type</span>
                    <select value={form.business_type} onChange={(e) => setField('business_type', e.target.value)} className={inputClass}>
                      <option value="pharmacy">Pharmacy</option>
                      <option value="cafe">Cafe</option>
                      <option value="restaurant">Restaurant</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Owner name</span>
                    <input value={form.owner_name} onChange={(e) => setField('owner_name', e.target.value)} placeholder="e.g. Rakesh Sharma" className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Phone</span>
                    <input value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="10-digit number" className={inputClass} />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Staff login passcode *</span>
                    <div className="flex gap-2">
                      <input value={form.passcode} onChange={(e) => setField('passcode', e.target.value)} placeholder="4 to 24 letters or numbers" className={inputClass} />
                      <button type="button" onClick={() => setField('passcode', makePasscode())} className="shrink-0 rounded-xl border border-[#E5E0D5] px-3 text-[11px] font-extrabold text-[var(--brand-dark)]">
                        Generate
                      </button>
                    </div>
                  </label>
                </div>

                <div className="mt-4">
                  <div className="text-[10.5px] font-bold text-[#7C948D]">Plan *</div>
                  <PlanOptions value={form.plan} onChange={(key) => setField('plan', key)} />
                </div>

                <label className="mt-3 block">
                  <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Notes (optional)</span>
                  <input value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder="e.g. Paid by UPI on 30 Dec" className={inputClass} />
                </label>

                {formError && <p className="mt-3 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{formError}</p>}

                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => setModal(null)} className="rounded-full border border-[#E5E0D5] px-5 py-2.5 text-[12px] font-bold text-[#3C5A52]">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded-full bg-[var(--brand-dark)] px-5 py-2.5 text-[12px] font-extrabold text-white disabled:opacity-60">
                    {saving ? 'Creating…' : 'Create store'}
                  </button>
                </div>
              </form>
            )}

            {modal === 'edit' && target && (
              <form onSubmit={submitEdit}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#123A32]">Edit store</h2>
                    <p className="mt-1 text-[11px] font-medium text-[#7C948D]">The store link stays /s/{target.slug} so printed QR codes keep working.</p>
                  </div>
                  <button type="button" onClick={() => setModal(null)} aria-label="Close" className="rounded-full bg-[#F1EEE7] p-2 text-[#5F7B72]"><X size={15} /></button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Store name *</span>
                    <input value={form.name} onChange={(e) => setField('name', e.target.value)} className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Owner name</span>
                    <input value={form.owner_name} onChange={(e) => setField('owner_name', e.target.value)} className={inputClass} />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Phone</span>
                    <input value={form.phone} onChange={(e) => setField('phone', e.target.value)} className={inputClass} />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Staff login passcode *</span>
                    <div className="flex gap-2">
                      <input value={form.passcode} onChange={(e) => setField('passcode', e.target.value)} className={inputClass} />
                      <button type="button" onClick={() => setField('passcode', makePasscode())} className="shrink-0 rounded-xl border border-[#E5E0D5] px-3 text-[11px] font-extrabold text-[var(--brand-dark)]">
                        Generate
                      </button>
                    </div>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Notes</span>
                    <input value={form.notes} onChange={(e) => setField('notes', e.target.value)} className={inputClass} />
                  </label>
                </div>

                {formError && <p className="mt-3 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{formError}</p>}

                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => setModal(null)} className="rounded-full border border-[#E5E0D5] px-5 py-2.5 text-[12px] font-bold text-[#3C5A52]">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded-full bg-[var(--brand-dark)] px-5 py-2.5 text-[12px] font-extrabold text-white disabled:opacity-60">
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            )}

            {modal === 'renew' && target && (
              <form onSubmit={submitRenew}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#123A32]">Renew plan</h2>
                    <p className="mt-1 text-[11px] font-medium text-[#7C948D]">
                      {target.name} · {storeStatus(target) === 'expired' ? `ended ${formatDateShort(target.expires_at)}` : `valid till ${formatDateShort(target.expires_at)}`}. New days are added after the current end date.
                    </p>
                  </div>
                  <button type="button" onClick={() => setModal(null)} aria-label="Close" className="rounded-full bg-[#F1EEE7] p-2 text-[#5F7B72]"><X size={15} /></button>
                </div>

                <div className="mt-4">
                  <div className="text-[10.5px] font-bold text-[#7C948D]">Choose a plan *</div>
                  <PlanOptions value={renewPlan} onChange={(key) => { setRenewPlan(key); setFormError(''); }} />
                </div>

                {(() => {
                  const plan = planByKey(renewPlan);
                  if (!plan) return null;
                  const base = Math.max(renewNow, new Date(target.expires_at).getTime() || 0);
                  const newEnd = new Date(base + plan.days * 86400000).toISOString();
                  return (
                    <p className="mt-3 rounded-xl bg-[var(--brand-light)] px-3 py-2 text-[11px] font-semibold text-[var(--brand-dark)]">
                      Collect {formatMoney(plan.price)} from {target.owner_name || target.name}. New end date: {formatDateShort(newEnd)}.
                    </p>
                  );
                })()}

                {formError && <p className="mt-3 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{formError}</p>}

                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => setModal(null)} className="rounded-full border border-[#E5E0D5] px-5 py-2.5 text-[12px] font-bold text-[#3C5A52]">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded-full bg-[var(--brand-dark)] px-5 py-2.5 text-[12px] font-extrabold text-white disabled:opacity-60">
                    {saving ? 'Renewing…' : 'Renew & record payment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
