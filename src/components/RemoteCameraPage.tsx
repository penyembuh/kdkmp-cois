import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Smartphone,
  Wifi,
} from 'lucide-react';

interface RemoteCameraPageProps {
  sessionCode: string;
}

async function compressPhotoForRelay(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat foto dari kamera HP.'));
      el.src = url;
    });

    const maxW = 1400;
    const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const RemoteCameraPage: React.FC<RemoteCameraPageProps> = ({
  sessionCode,
}) => {
  const [sending, setSending] = useState(false);
  const [lastSentType, setLastSentType] = useState<'ktp' | 'kk' | null>(null);
  const [sentCount, setSentCount] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ktpInputRef = useRef<HTMLInputElement>(null);
  const kkInputRef = useRef<HTMLInputElement>(null);

  const handleCapture = async (
    docType: 'ktp' | 'kk',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSending(true);

    try {
      const compressed = await compressPhotoForRelay(file);
      setPreviewUrl(compressed);

      const res = await fetch(
        `/api/remote-scan?session=${encodeURIComponent(sessionCode)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            docType,
            imageDataUrl: compressed,
          }),
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.error ||
            `Gagal mengirim foto ke laptop (HTTP ${res.status}). Pastikan dibuka di link online Netlify.`
        );
      }

      setLastSentType(docType);
      setSentCount((c) => c + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim foto. Periksa koneksi internet HP Anda.'
      );
    } finally {
      setSending(false);
      if (ktpInputRef.current) ktpInputRef.current.value = '';
      if (kkInputRef.current) kkInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="h-1.5 w-full bg-linear-to-r from-red-700 via-red-600 to-red-500" />

      <div className="mx-auto flex min-h-[calc(100vh-6px)] max-w-md flex-col justify-between p-5">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-xs font-extrabold text-white">
                KMP
              </div>
              <div>
                <h1 className="text-sm font-extrabold text-white">
                  Kamera HP — Koperasi Merah Putih
                </h1>
                <p className="text-xs text-slate-400">
                  Foto KTP/KK langsung masuk ke layar laptop
                </p>
              </div>
            </div>
          </div>

          {/* Session Status Pill */}
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-2 font-bold text-emerald-300">
              <Wifi className="h-4 w-4 animate-pulse" />
              Terhubung ke Sesi Laptop
            </span>
            <span className="font-mono-nik rounded-lg bg-emerald-500/20 px-2.5 py-1 font-extrabold text-emerald-200">
              {sessionCode}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => ktpInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-3 rounded-2xl bg-red-600 px-6 py-5 text-base font-extrabold text-white shadow-lg shadow-red-900/40 transition active:scale-[0.98] hover:bg-red-700 disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <Camera className="h-6 w-6" />
              )}
              <span>Foto KTP &amp; Kirim ke Laptop</span>
            </button>
            <input
              ref={ktpInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleCapture('ktp', e)}
              className="hidden"
            />

            <button
              type="button"
              disabled={sending}
              onClick={() => kkInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 px-6 py-5 text-base font-extrabold text-white shadow-lg transition active:scale-[0.98] hover:bg-slate-700 disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <FileText className="h-6 w-6" />
              )}
              <span>Foto KK &amp; Kirim ke Laptop</span>
            </button>
            <input
              ref={kkInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleCapture('kk', e)}
              className="hidden"
            />
          </div>

          {/* Feedback */}
          {sending && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs font-bold text-sky-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              Mengirim foto ke layar laptop...
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-xs font-semibold text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!sending && lastSentType && !error && (
            <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  Foto {lastSentType === 'kk' ? 'KK' : 'KTP'} terkirim ke
                  Laptop! ({sentCount}x)
                </span>
              </div>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Foto terakhir terkirim"
                  className="max-h-40 w-full rounded-xl border border-slate-700 object-contain bg-slate-900"
                />
              )}
              <p className="text-xs text-slate-300">
                Biarkan halaman ini tetap terbuka — Anda bisa langsung memfoto
                KTP/KK pembeli berikutnya tanpa scan QR lagi.
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-800 pt-4 text-[11px] text-slate-500">
          <Smartphone className="h-3.5 w-3.5" />
          <span>Foto dihapus otomatis dari server begitu diterima laptop</span>
        </div>
      </div>
    </div>
  );
};
