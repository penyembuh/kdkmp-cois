import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  KdkmpAccount,
  loadAccounts,
  normalizeUsername,
  registerAccount,
  sanitizePin,
  setActiveSessionUsername,
  verifyLogin,
} from '../utils/auth';

interface AuthGateProps {
  onAuthenticated: (account: KdkmpAccount, isNewAccount: boolean) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated }) => {
  const [accounts, setAccounts] = useState<KdkmpAccount[]>(() =>
    loadAccounts()
  );
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    loadAccounts().length > 0 ? 'login' : 'register'
  );

  const [username, setUsername] = useState(() => {
    const existing = loadAccounts();
    return existing.length === 1 ? existing[0].username : '';
  });
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setPin('');
    setConfirmPin('');
    setError(null);
    if (next === 'register') {
      setUsername('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (pin.length !== 6) {
        setError('PIN wajib 6 digit angka.');
        return;
      }
      if (pin !== confirmPin) {
        setError('Konfirmasi PIN tidak sama dengan PIN yang dimasukkan.');
        return;
      }
      setSubmitting(true);
      const res = await registerAccount(username, pin);
      setSubmitting(false);

      if (!res.ok || !res.account) {
        setError(res.error || 'Gagal membuat akun KDKMP.');
        return;
      }

      setAccounts(loadAccounts());
      setActiveSessionUsername(res.account.username, rememberDevice);
      onAuthenticated(res.account, true);
      return;
    }

    // Login mode
    setSubmitting(true);
    const res = await verifyLogin(username, pin);
    setSubmitting(false);

    if (!res.ok || !res.account) {
      setError(res.error || 'Username atau PIN salah.');
      return;
    }

    setActiveSessionUsername(res.account.username, rememberDevice);
    onAuthenticated(res.account, false);
  };

  return (
    <div
      className="relative min-h-screen bg-slate-900 bg-cover bg-center bg-no-repeat text-slate-900"
      style={{ backgroundImage: "url('/kmp-bg.jpg')" }}
    >
      {/* Soft Merah-Putih atmospheric overlay so card & header stay super crisp */}
      <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-red-950/60 via-slate-900/45 to-red-950/65 backdrop-blur-[1.5px]" />

      <div className="relative z-10 h-1.5 w-full bg-linear-to-r from-red-700 via-red-500 to-white" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-6px)] max-w-md flex-col justify-center px-4 py-10">
        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-15 w-15 items-center justify-center rounded-2xl bg-red-600 text-lg font-extrabold text-white ring-4 ring-white/30 shadow-xl shadow-red-950/40">
            KMP
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow-sm">
            Koperasi Merah Putih
          </h1>
          <p className="mt-1 text-sm font-medium text-white/90 drop-shadow-xs">
            Sistem Cek NIK, Scan KTP/KK &amp; Kuota Sembako
          </p>
        </div>

        {/* Auth Card */}
        <div className="overflow-hidden rounded-3xl border border-white/60 bg-white/95 shadow-2xl shadow-slate-950/40 backdrop-blur-md">
          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70 p-1.5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold transition ${
                mode === 'login'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Masuk KDKMP
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold transition ${
                mode === 'register'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Buat Akun KDKMP
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {mode === 'register'
                  ? 'Buat Username & PIN KDKMP'
                  : 'Masuk ke Kasir KDKMP'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {mode === 'register'
                  ? 'Gunakan nama desa/KDKMP sebagai username (contoh: salira) dan buat PIN 6 digit.'
                  : 'Masukkan username KDKMP dan PIN 6 digit Anda.'}
              </p>
            </div>

            {/* Quick pick registered accounts in login mode */}
            {mode === 'login' && accounts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400">
                  Akun tersimpan:
                </span>
                {accounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setError(null);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      normalizeUsername(username) === acc.username
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    @{acc.username}
                  </button>
                ))}
              </div>
            )}

            {/* Username */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Username (Nama KDKMP)
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder="Contoh: salira"
                  autoComplete="username"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pr-4 pl-10 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
                />
              </div>
              {mode === 'register' && username.trim() && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Username login:{' '}
                  <strong className="font-mono text-slate-800">
                    {normalizeUsername(username) || '—'}
                  </strong>
                </p>
              )}
            </div>

            {/* 6-Digit PIN */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  PIN (6 Digit Angka)
                </label>
                <span className="text-[11px] font-semibold text-slate-400">
                  {pin.length}/6 digit
                </span>
              </div>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => {
                    setPin(sanitizePin(e.target.value));
                    setError(null);
                  }}
                  placeholder="••••••"
                  autoComplete={
                    mode === 'register' ? 'new-password' : 'current-password'
                  }
                  required
                  className="font-mono-nik w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pr-11 pl-10 text-lg font-extrabold tracking-[0.35em] text-slate-900 placeholder:tracking-[0.25em] placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan/sembunyikan PIN"
                >
                  {showPin ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm PIN in Register Mode */}
            {mode === 'register' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Konfirmasi PIN (6 Digit)
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {confirmPin.length}/6 digit
                  </span>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(sanitizePin(e.target.value));
                      setError(null);
                    }}
                    placeholder="Ulangi 6 digit PIN"
                    autoComplete="new-password"
                    required
                    className="font-mono-nik w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pr-4 pl-10 text-lg font-extrabold tracking-[0.35em] text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Remember device */}
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              Tetap masuk di perangkat ini
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || pin.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {mode === 'register' ? (
                <>
                  <UserPlus className="h-4.5 w-4.5" />
                  Buat Akun &amp; Masuk
                </>
              ) : (
                <>
                  <LogIn className="h-4.5 w-4.5" />
                  Masuk ke Aplikasi
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 rounded-full bg-slate-950/45 px-4 py-2 text-center text-xs font-medium text-white/90 backdrop-blur-xs">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          PIN diamankan dengan enkripsi SHA-256 lokal &amp; data terpisah per
          akun KDKMP
        </p>
      </div>
    </div>
  );
};
