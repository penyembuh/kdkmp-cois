export interface KdkmpAccount {
  username: string; // normalized lowercase, e.g. "salira"
  displayName: string; // e.g. "Salira"
  pinHash: string;
  createdAt: string;
}

const ACCOUNTS_KEY = 'kmp_accounts_v1';
const ACTIVE_SESSION_KEY = 'kmp_active_session_v1';
const REMEMBER_ACCOUNT_KEY = 'kmp_remembered_account_v1';

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function sanitizePin(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

export function capitalizeDisplay(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export async function hashPin(username: string, pin: string): Promise<string> {
  const input = `kmp-pin-v1:${normalizeUsername(username)}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash if SubtleCrypto unavailable in non-HTTPS context
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export function loadAccounts(): KdkmpAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: KdkmpAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export async function registerAccount(
  rawUsername: string,
  pin: string
): Promise<{ ok: boolean; account?: KdkmpAccount; error?: string }> {
  const username = normalizeUsername(rawUsername);
  if (username.length < 3) {
    return {
      ok: false,
      error: 'Username (nama KDKMP) minimal 3 huruf/angka, contoh: salira',
    };
  }
  if (!/^\d{6}$/.test(pin)) {
    return { ok: false, error: 'PIN wajib terdiri dari tepat 6 digit angka.' };
  }

  const accounts = loadAccounts();
  if (accounts.some((a) => a.username === username)) {
    return {
      ok: false,
      error: `Username "${username}" sudah terdaftar. Silakan masuk di tab Masuk.`,
    };
  }

  const pinHash = await hashPin(username, pin);
  const newAcc: KdkmpAccount = {
    username,
    displayName: capitalizeDisplay(rawUsername) || username,
    pinHash,
    createdAt: new Date().toISOString(),
  };

  saveAccounts([...accounts, newAcc]);
  return { ok: true, account: newAcc };
}

export async function verifyLogin(
  rawUsername: string,
  pin: string
): Promise<{ ok: boolean; account?: KdkmpAccount; error?: string }> {
  const username = normalizeUsername(rawUsername);
  if (!username) {
    return { ok: false, error: 'Masukkan username KDKMP Anda.' };
  }
  if (!/^\d{6}$/.test(pin)) {
    return { ok: false, error: 'PIN harus 6 digit angka.' };
  }

  const accounts = loadAccounts();
  const acc = accounts.find((a) => a.username === username);
  if (!acc) {
    return {
      ok: false,
      error: `Username "${username}" belum terdaftar. Buat akun terlebih dahulu di tab Daftar KDKMP.`,
    };
  }

  const pinHash = await hashPin(username, pin);
  if (pinHash !== acc.pinHash) {
    return { ok: false, error: 'PIN 6 digit salah. Silakan periksa kembali.' };
  }

  return { ok: true, account: acc };
}

export async function changeAccountPin(
  username: string,
  oldPin: string,
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  if (!/^\d{6}$/.test(newPin)) {
    return { ok: false, error: 'PIN baru harus tepat 6 digit angka.' };
  }
  const check = await verifyLogin(username, oldPin);
  if (!check.ok || !check.account) {
    return { ok: false, error: 'PIN lama tidak cocok.' };
  }
  const nextHash = await hashPin(username, newPin);
  const accounts = loadAccounts().map((a) =>
    a.username === check.account!.username ? { ...a, pinHash: nextHash } : a
  );
  saveAccounts(accounts);
  return { ok: true };
}

export function getActiveSessionUsername(): string | null {
  try {
    const sessionUser = sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (sessionUser) return sessionUser;
    const remembered = localStorage.getItem(REMEMBER_ACCOUNT_KEY);
    if (remembered) return remembered;
    return null;
  } catch {
    return null;
  }
}

export function setActiveSessionUsername(
  username: string,
  rememberDevice: boolean
): void {
  try {
    sessionStorage.setItem(ACTIVE_SESSION_KEY, username);
    if (rememberDevice) {
      localStorage.setItem(REMEMBER_ACCOUNT_KEY, username);
    } else {
      localStorage.removeItem(REMEMBER_ACCOUNT_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearActiveSession(): void {
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    localStorage.removeItem(REMEMBER_ACCOUNT_KEY);
  } catch {
    // ignore
  }
}
