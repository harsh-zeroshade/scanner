import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, QrCode } from 'lucide-react';
import * as QRCode from 'qrcode';
import type { Settings } from '../../lib/types';

export default function AdminQR({ settings, storeSlug }: { settings: Settings | null; storeSlug?: string }) {
  const storeName = settings?.store_name || 'Medora Pharmacy';
  const tagline = settings?.tagline || 'Scan. Pick. Collect at the counter.';

  const defaultUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/';
    return window.location.origin + (storeSlug ? `/s/${storeSlug}` : '/');
  }, [storeSlug]);
  const [url, setUrl] = useState(defaultUrl);
  const [dataUrl, setDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const target = url.trim() || defaultUrl;
    QRCode.toDataURL(target, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: 'var(--brand-dark)FF', light: '#FFFFFFFF' },
    })
      .then((result) => {
        if (!cancelled) {
          setDataUrl(result);
          setQrError('');
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setDataUrl('');
          setQrError(err?.message || 'Could not create the QR code');
        }
      });
    return () => { cancelled = true; };
  }, [url, defaultUrl]);

  const download = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-order-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url.trim() || defaultUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setQrError('Could not copy the link');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
        <div className="flex items-center gap-2 text-[15px] font-extrabold text-[#123A32]">
          <QrCode size={18} className="text-[var(--brand)]" /> Customer QR code
        </div>
        <p className="mt-1 text-[11px] font-medium text-[#7C948D]">
          Print this QR and put it at the counter or on a shelf. Customers scan it, see your catalog and place an order for counter pickup.
        </p>

        <label className="mt-4 block">
          <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">Storefront link in the QR</span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={defaultUrl}
            className="w-full rounded-xl border border-[var(--brand-light)] bg-[#FAFCFB] px-3 py-2.5 text-[12px] font-semibold text-[#173B34] outline-none focus:border-[var(--brand)]"
          />
        </label>

        {qrError && <p className="mt-2 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{qrError}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={download}
            disabled={!dataUrl}
            className="flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2.5 text-[11.5px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20 disabled:opacity-50"
          >
            <Download size={14} /> Download QR poster (PNG)
          </button>
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 rounded-full border border-[var(--brand-light)] px-4 py-2.5 text-[11.5px] font-extrabold text-[#3C5A52]"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy link'}
          </button>
          <a
            href={url.trim() || defaultUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-full border border-[var(--brand-light)] px-4 py-2.5 text-[11.5px] font-extrabold text-[#3C5A52]"
          >
            <ExternalLink size={14} /> Open store
          </a>
        </div>

        <div className="mt-5 rounded-[18px] bg-[var(--brand-light)] p-3.5">
          <div className="text-[11px] font-extrabold text-[#123A32]">How customers use it</div>
          <ol className="mt-2 space-y-1.5 text-[10.5px] leading-relaxed font-medium text-[#5F7B72]">
            <li><b className="text-[var(--brand)]">1.</b> Customer scans the QR with the phone camera.</li>
            <li><b className="text-[var(--brand)]">2.</b> Catalog opens in the browser — no app install.</li>
            <li><b className="text-[var(--brand)]">3.</b> Customer adds items to the bucket and enters name + WhatsApp number.</li>
            <li><b className="text-[var(--brand)]">4.</b> Order is placed — customer gets a token number to show at the counter.</li>
            <li><b className="text-[var(--brand)]">5.</b> Staff confirms, prepares and marks the order collected in this dashboard.</li>
            <li><b className="text-[var(--brand)]">6.</b> On collection, the customer gets the digital receipt and a greeting on WhatsApp.</li>
          </ol>
        </div>
      </div>

      {/* Poster preview */}
      <div className="flex items-start justify-center rounded-[22px] border border-[var(--brand-light)] bg-[var(--brand-light)] p-5">
        <div className="w-full max-w-[340px] overflow-hidden rounded-[26px] bg-white shadow-[0_20px_50px_rgba(11,60,50,0.18)]">
          <div className="bg-gradient-to-br from-[var(--brand-dark)] to-[var(--brand-dark)] px-6 py-5 text-center text-white">
            <div className="text-[10px] font-extrabold tracking-[0.2em] text-[#FFC85A] uppercase">In-store ordering</div>
            <div className="mt-1 text-[20px] leading-tight font-extrabold">{storeName}</div>
            <div className="mt-1 text-[10.5px] font-medium text-white/75">{tagline}</div>
          </div>
          <div className="px-6 py-5 text-center">
            <div className="mx-auto flex h-[220px] w-[220px] items-center justify-center rounded-[22px] border-2 border-dashed border-[var(--brand-light)] bg-white p-2">
              {dataUrl ? (
                <img src={dataUrl} alt="Store order QR code" className="h-full w-full" />
              ) : (
                <QrCode size={52} className="text-[#B9C9C3]" />
              )}
            </div>
            <div className="mt-4 text-[14px] font-extrabold text-[#123A32]">Scan to order from your phone</div>
            <div className="mt-1 text-[10.5px] font-semibold text-[#7C948D]">
              See the catalog · Add to bucket · Collect &amp; pay at the counter
            </div>
            <div className="mt-4 flex items-center justify-center gap-1.5 rounded-full bg-[var(--brand-light)] px-3 py-2 text-[10px] font-extrabold text-[var(--brand)]">
              Receipt on WhatsApp after collection
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
