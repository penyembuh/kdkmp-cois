import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crop,
  FileText,
  FlipHorizontal2,
  KeyRound,
  Loader2,
  MessageCircle,
  RefreshCw,
  ScanLine,
  Smartphone,
  Sparkles,
  Upload,
  UserCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { Citizen, FamilyCard } from '../types';
import { checkAddressEligibility } from '../utils/address';
import {
  checkLocalOcrHealth,
  KkMember,
  KkScanResult,
  KtpScanResult,
  NormalizedRect,
  scanKkWithGemini,
  scanKkWithLocalAi,
  scanKkWithTesseract,
  scanKtpWithGemini,
  scanKtpWithLocalAi,
  scanKtpWithTesseract,
  sourceToDataUrl,
  testGeminiApiKey,
} from '../utils/ktpOcr';
import { formatNik, parseAndValidateNik, sanitizeNik } from '../utils/nik';

export type ScanDocType = 'ktp' | 'kk';

interface KtpScannerModalProps {
  open: boolean;
  initialDocType?: ScanDocType;
  citizens?: Citizen[];
  familyCards?: FamilyCard[];
  addressFilterEnabled?: boolean;
  allowedAddresses?: string;
  geminiApiKey?: string;
  onSaveApiKey?: (key: string) => void;
  onSaveFamilyCard?: (card: FamilyCard) => void;
  onSaveKkMembers?: (citizens: Citizen[]) => number;
  onClose: () => void;
  onApplyScan: (data: {
    nik: string;
    nama?: string;
    alamat?: string;
  }) => void;
}

function nikHammingDistance(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 16;
  let diff = 0;
  for (let i = 0; i < 16; i++) {
    if (a[i] !== b[i]) diff++;
  }
  return diff;
}

function namesLookSimilar(a: string, b: string): boolean {
  const wordsA = a
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const wordsB = b
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (wordsA.length === 0 || wordsB.length === 0) return false;
  const setB = new Set(wordsB);
  const overlap = wordsA.filter((w) => setB.has(w)).length;
  return overlap >= Math.min(2, wordsA.length, wordsB.length);
}

type InputMode = 'camera' | 'phone' | 'upload';
type FocusMode = 'nik-only' | 'full-ktp';

function getOrCreateRemoteSession(): string {
  try {
    const existing = sessionStorage.getItem('kmp_remote_session_v1');
    if (existing && existing.length >= 6) return existing;
    const rand = Math.floor(1000 + Math.random() * 9000);
    const code = `KMP-${rand}`;
    sessionStorage.setItem('kmp_remote_session_v1', code);
    return code;
  } catch {
    return `KMP-${Math.floor(1000 + Math.random() * 9000)}`;
  }
}

const DEFAULT_FULL_RECT: NormalizedRect = { x: 0.04, y: 0.06, w: 0.92, h: 0.88 };
const DEFAULT_NIK_RECT: NormalizedRect = { x: 0.16, y: 0.16, w: 0.58, h: 0.14 };

export const KtpScannerModal: React.FC<KtpScannerModalProps> = ({
  open,
  initialDocType = 'ktp',
  citizens = [],
  familyCards = [],
  addressFilterEnabled = false,
  allowedAddresses = '',
  geminiApiKey = '',
  onSaveApiKey,
  onSaveFamilyCard,
  onSaveKkMembers,
  onClose,
  onApplyScan,
}) => {
  const [docType, setDocType] = useState<ScanDocType>(initialDocType);
  const [inputMode, setInputMode] = useState<InputMode>('camera');
  const [focusMode, setFocusMode] = useState<FocusMode>('full-ktp');
  const [remoteSession] = useState<string>(() => getOrCreateRemoteSession());
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const lastRemotePhotoIdRef = useRef<string>('');
  const [useAiVision, setUseAiVision] = useState(Boolean(geminiApiKey));
  const [localAiOnline, setLocalAiOnline] = useState(false);
  const [localApiKey, setLocalApiKey] = useState(geminiApiKey);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestMsg, setKeyTestMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [flipCamera, setFlipCamera] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kmp_camera_flip_v1') === 'true';
    } catch {
      return false;
    }
  });

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [cropRect, setCropRect] = useState<NormalizedRect>(DEFAULT_FULL_RECT);

  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);

  const [result, setResult] = useState<KtpScanResult | null>(null);
  const [kkResult, setKkResult] = useState<KkScanResult | null>(null);
  const [kkMembers, setKkMembers] = useState<KkMember[]>([]);
  const [selectedMemberIdx, setSelectedMemberIdx] = useState<number>(0);
  const [kkNoKk, setKkNoKk] = useState('');
  const [kkSavedMsg, setKkSavedMsg] = useState<string | null>(null);
  const [editedNik, setEditedNik] = useState('');
  const [editedNama, setEditedNama] = useState('');
  const [editedAlamat, setEditedAlamat] = useState('');
  const [showRaw, setShowRaw] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cropContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    type: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    orig: NormalizedRect;
  } | null>(null);

  useEffect(() => {
    setLocalApiKey(geminiApiKey);
    if (geminiApiKey) setUseAiVision(true);
  }, [geminiApiKey]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraReady(false);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser tidak mendukung kamera langsung di halaman ini. Gunakan tab "Unggah / Foto KTP".'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        'Kamera tidak dapat diakses. Gunakan tab "Unggah / Foto KTP" untuk memilih foto atau memotret dari HP.'
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    if (open) {
      setDocType(initialDocType);
      setFocusMode('full-ktp');
    }
  }, [open, initialDocType]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setImageUrl(null);
      setResult(null);
      setKkResult(null);
      setKkMembers([]);
      setKkNoKk('');
      setKkSavedMsg(null);
      setScanError(null);
      setScanning(false);
      return;
    }

    checkLocalOcrHealth().then(setLocalAiOnline);

    if (inputMode === 'camera' && !imageUrl) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [open, inputMode, imageUrl, startCamera, stopCamera]);

  const remotePhoneUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?remote=${encodeURIComponent(remoteSession)}`;
  }, [remoteSession]);

  // Generate QR code when switching to phone mode
  useEffect(() => {
    if (!open || inputMode !== 'phone' || !remotePhoneUrl) return;
    QRCode.toDataURL(remotePhoneUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [open, inputMode, remotePhoneUrl]);

  // Poll /api/remote-scan every 1.5s while in 'phone' mode waiting for photo from phone
  useEffect(() => {
    if (!open || inputMode !== 'phone' || imageUrl) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(
          `/api/remote-scan?session=${encodeURIComponent(
            remoteSession
          )}&afterId=${encodeURIComponent(lastRemotePhotoIdRef.current)}`
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data?.hasPhoto && data.imageDataUrl && !cancelled) {
          lastRemotePhotoIdRef.current = String(data.id || Date.now());
          const incomingDoc: ScanDocType = data.docType === 'kk' ? 'kk' : 'ktp';
          setDocType(incomingDoc);
          const initialRect = DEFAULT_FULL_RECT;
          setFocusMode('full-ktp');
          setImageUrl(data.imageDataUrl);
          setCropRect(initialRect);
          await runScan(
            data.imageDataUrl,
            initialRect,
            'full-ktp',
            useAiVision,
            incomingDoc
          );
        }
      } catch {
        // ignore transient network errors while polling
      }
    };

    const timer = setInterval(poll, 1500);
    poll();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, inputMode, imageUrl, remoteSession, useAiVision]);

  // Drag / resize handlers for interactive crop box
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      const container = cropContainerRef.current;
      if (!drag || !container) return;

      const bounds = container.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const dx = (e.clientX - drag.startX) / bounds.width;
      const dy = (e.clientY - drag.startY) / bounds.height;
      const o = drag.orig;
      const minW = 0.12;
      const minH = 0.06;

      let next: NormalizedRect = { ...o };
      if (drag.type === 'move') {
        next.x = Math.max(0, Math.min(1 - o.w, o.x + dx));
        next.y = Math.max(0, Math.min(1 - o.h, o.y + dy));
      } else if (drag.type === 'se') {
        next.w = Math.max(minW, Math.min(1 - o.x, o.w + dx));
        next.h = Math.max(minH, Math.min(1 - o.y, o.h + dy));
      } else if (drag.type === 'nw') {
        const newX = Math.max(0, Math.min(o.x + o.w - minW, o.x + dx));
        const newY = Math.max(0, Math.min(o.y + o.h - minH, o.y + dy));
        next.w = o.w + (o.x - newX);
        next.h = o.h + (o.y - newY);
        next.x = newX;
        next.y = newY;
      } else if (drag.type === 'ne') {
        const newY = Math.max(0, Math.min(o.y + o.h - minH, o.y + dy));
        next.w = Math.max(minW, Math.min(1 - o.x, o.w + dx));
        next.h = o.h + (o.y - newY);
        next.y = newY;
      } else if (drag.type === 'sw') {
        const newX = Math.max(0, Math.min(o.x + o.w - minW, o.x + dx));
        next.w = o.w + (o.x - newX);
        next.x = newX;
        next.h = Math.max(minH, Math.min(1 - o.y, o.h + dy));
      }

      setCropRect(next);
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  // Check exact match or near-match (1-2 digit typo or same name) against registered citizens
  const citizenMatchInfo = useMemo(() => {
    const clean = sanitizeNik(editedNik);
    if (clean.length === 16) {
      const exact = citizens.find((c) => c.nik === clean);
      if (exact) return { type: 'exact' as const, citizen: exact, diffDigits: 0 };

      let closest: { citizen: Citizen; diff: number } | null = null;
      for (const c of citizens) {
        const diff = nikHammingDistance(clean, c.nik);
        if (diff >= 1 && diff <= 2 && (!closest || diff < closest.diff)) {
          closest = { citizen: c, diff };
        }
      }
      if (closest) {
        return {
          type: 'similar-nik' as const,
          citizen: closest.citizen,
          diffDigits: closest.diff,
        };
      }
    }

    if (editedNama.trim().length >= 4) {
      const byName = citizens.find((c) => namesLookSimilar(editedNama, c.nama));
      if (byName && byName.nik !== clean) {
        return {
          type: 'similar-name' as const,
          citizen: byName,
          diffDigits: nikHammingDistance(clean, byName.nik),
        };
      }
    }

    return null;
  }, [editedNik, editedNama, citizens]);

  if (!open) return null;

  const startDrag = (
    type: 'move' | 'nw' | 'ne' | 'sw' | 'se',
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...cropRect },
    };
  };

  const runScan = async (
    imgUrl: string,
    rect: NormalizedRect,
    fMode: FocusMode,
    aiMode: boolean,
    targetDoc: ScanDocType = docType
  ) => {
    setScanning(true);
    setScanError(null);
    setResult(null);
    setKkResult(null);
    setKkMembers([]);
    setKkSavedMsg(null);
    setScanProgress(5);
    setScanStatus(
      targetDoc === 'kk'
        ? 'Memulai pemindaian Kartu Keluarga...'
        : 'Memulai pemindaian KTP...'
    );

    try {
      if (targetDoc === 'kk') {
        let res: KkScanResult;
        if (aiMode && localApiKey.trim()) {
          res = await scanKkWithGemini(
            imgUrl,
            rect,
            localApiKey.trim(),
            (status, progress) => {
              setScanStatus(status);
              setScanProgress(progress);
            }
          );
        } else if (localAiOnline) {
          res = await scanKkWithLocalAi(imgUrl, rect, (status, progress) => {
            setScanStatus(status);
            setScanProgress(progress);
          });
        } else {
          res = await scanKkWithTesseract(imgUrl, rect, (status, progress) => {
            setScanStatus(status);
            setScanProgress(progress);
          });
        }

        setKkResult(res);
        setKkNoKk(res.noKk || '');
        setKkMembers(res.members);
        setEditedAlamat(
          res.alamat && res.rtRw
            ? `${res.alamat} (RT/RW ${res.rtRw})`
            : res.alamat || ''
        );

        const firstValidIdx = res.members.findIndex((m) => m.nikValid);
        const pickIdx = firstValidIdx >= 0 ? firstValidIdx : 0;
        setSelectedMemberIdx(pickIdx);
        if (res.members[pickIdx]) {
          setEditedNik(sanitizeNik(res.members[pickIdx].nik));
          setEditedNama(res.members[pickIdx].nama);
        } else {
          setEditedNik('');
          setEditedNama(res.kepalaKeluarga || '');
          setScanError(
            'Belum ada NIK 16 digit yang terbaca dari KK. Pastikan foto KK terang & tajam, atau aktifkan Mode AI Vision (Google AI Studio).'
          );
        }
        return;
      }

      let res: KtpScanResult;
      if (aiMode && localApiKey.trim()) {
        res = await scanKtpWithGemini(
          imgUrl,
          rect,
          localApiKey.trim(),
          (status, progress) => {
            setScanStatus(status);
            setScanProgress(progress);
          }
        );
      } else if (localAiOnline) {
        res = await scanKtpWithLocalAi(
          imgUrl,
          rect,
          (status, progress) => {
            setScanStatus(status);
            setScanProgress(progress);
          }
        );
      } else {
        res = await scanKtpWithTesseract(
          imgUrl,
          rect,
          fMode,
          (status, progress) => {
            setScanStatus(status);
            setScanProgress(progress);
          }
        );
      }

      setResult(res);
      setEditedNik(res.nik ? sanitizeNik(res.nik) : '');
      setEditedNama(res.nama || '');
      setEditedAlamat(
        res.alamat && res.rtRw
          ? `${res.alamat} (RT/RW ${res.rtRw})`
          : res.alamat || ''
      );

      if (!res.nik || !res.nikValid) {
        setScanError(
          res.engine === 'tesseract'
            ? 'Hasil OCR lokal belum akurat. Geser kotak merah agar pas menutupi BARIS ANGKA NIK saja lalu klik "Mode Fokus NIK" & "Scan Area Ini", atau aktifkan AI Vision.'
            : 'NIK belum terbaca valid. Pastikan foto KTP jelas dan tidak buram.'
        );
      }
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Gagal memindai gambar.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleCaptureCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const dataUrl = await sourceToDataUrl(video, {
      flipHorizontal: flipCamera,
    });
    stopCamera();
    const initialRect =
      focusMode === 'nik-only' ? DEFAULT_NIK_RECT : DEFAULT_FULL_RECT;
    setImageUrl(dataUrl);
    setCropRect(initialRect);
    await runScan(dataUrl, initialRect, focusMode, useAiVision);
  };

  const toggleFlipCamera = () => {
    setFlipCamera((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kmp_camera_flip_v1', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    try {
      const dataUrl = await sourceToDataUrl(file);
      const initialRect =
        focusMode === 'nik-only' ? DEFAULT_NIK_RECT : DEFAULT_FULL_RECT;
      setImageUrl(dataUrl);
      setCropRect(initialRect);
      await runScan(dataUrl, initialRect, focusMode, useAiVision);
    } catch {
      setScanError('File gambar tidak dapat dibaca.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSwitchFocusMode = (next: FocusMode) => {
    setFocusMode(next);
    setCropRect(next === 'nik-only' ? DEFAULT_NIK_RECT : DEFAULT_FULL_RECT);
  };

  const handleRetake = () => {
    setImageUrl(null);
    setResult(null);
    setKkResult(null);
    setKkMembers([]);
    setKkNoKk('');
    setKkSavedMsg(null);
    setScanError(null);
    setEditedNik('');
    setEditedNama('');
    setEditedAlamat('');
    setShowRaw(false);
  };

  const handleSelectKkMember = (idx: number) => {
    setSelectedMemberIdx(idx);
    const m = kkMembers[idx];
    if (m) {
      setEditedNik(sanitizeNik(m.nik));
      setEditedNama(m.nama);
    }
  };

  const buildCurrentFamilyCard = (): FamilyCard | null => {
    const cleanKk = sanitizeNik(kkNoKk);
    if (cleanKk.length !== 16) return null;

    const rtMatch = editedAlamat.match(/\(RT\/RW\s*([0-9/]+)\)/i);
    const parsedRtRw = rtMatch ? rtMatch[1].trim() : kkResult?.rtRw || '';
    const parsedAlamatOnly = rtMatch
      ? editedAlamat.replace(rtMatch[0], '').trim()
      : editedAlamat.trim();

    const existing = familyCards.find((f) => f.noKk === cleanKk);
    const now = new Date().toISOString();

    return {
      noKk: cleanKk,
      kepalaKeluarga:
        kkResult?.kepalaKeluarga ||
        kkMembers[0]?.nama ||
        editedNama.trim() ||
        'Kepala Keluarga',
      alamat: parsedAlamatOnly,
      rtRw: parsedRtRw,
      members: kkMembers.map((m) => ({
        nama: m.nama.trim(),
        nik: sanitizeNik(m.nik),
      })),
      catatan: existing?.catatan || '',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleSaveFamilyCardOnly = (closeAfter = false) => {
    if (!onSaveFamilyCard) return;
    const card = buildCurrentFamilyCard();
    if (!card) {
      setScanError('No. KK harus tepat 16 digit angka untuk disimpan ke Daftar KK.');
      return;
    }
    onSaveFamilyCard(card);
    setScanError(null);
    setKkSavedMsg(
      `KK No. ${formatNik(card.noKk)} berhasil disimpan ke menu Daftar KK (terpisah dari KTP)!`
    );
    if (closeAfter) {
      onClose();
    }
  };

  const handleSaveAllKkMembers = () => {
    if (!onSaveKkMembers) return;
    const validMembers = kkMembers.filter(
      (m) => parseAndValidateNik(m.nik).isValid
    );
    if (validMembers.length === 0) return;

    const rtMatch = editedAlamat.match(/\(RT\/RW\s*([0-9/]+)\)/i);
    const parsedRtRw = rtMatch ? rtMatch[1].trim() : kkResult?.rtRw || '';
    const parsedAlamatOnly = rtMatch
      ? editedAlamat.replace(rtMatch[0], '').trim()
      : editedAlamat.trim();

    const citizensToSave: Citizen[] = validMembers.map((m) => ({
      nik: sanitizeNik(m.nik),
      nama: m.nama.trim() || 'Warga',
      alamat: parsedAlamatOnly,
      rtRw: parsedRtRw,
      noHp: '',
      kategori: 'Warga Umum',
      catatan: kkNoKk ? `No. KK: ${kkNoKk}` : 'Dari Scan Kartu Keluarga',
      createdAt: new Date().toISOString(),
    }));

    const count = onSaveKkMembers(citizensToSave);
    setKkSavedMsg(
      `Berhasil menyimpan ${count} anggota keluarga ke Daftar Warga!`
    );
  };

  const handleSaveInlineKey = () => {
    const trimmed = localApiKey.trim();
    onSaveApiKey?.(trimmed);
    setUseAiVision(Boolean(trimmed));
    setKeyTestMsg(null);
    setShowKeyInput(false);
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyTestMsg(null);
    const res = await testGeminiApiKey(localApiKey);
    setTestingKey(false);
    if (res.ok) {
      const trimmed = localApiKey.trim();
      onSaveApiKey?.(trimmed);
      setUseAiVision(true);
      setKeyTestMsg({
        ok: true,
        text: `Berhasil terhubung & disimpan! Model aktif: ${res.model}`,
      });
    } else {
      setKeyTestMsg({
        ok: false,
        text: res.error || 'Gagal menguji API Key.',
      });
    }
  };

  const nikValidation = parseAndValidateNik(editedNik);
  const addressCheck = checkAddressEligibility(
    editedAlamat,
    addressFilterEnabled,
    allowedAddresses
  );

  const handleApply = () => {
    if (!nikValidation.isValid) return;
    // Also save KK automatically to Daftar KK when scanning KK and No. KK is 16 digits
    if (docType === 'kk' && onSaveFamilyCard) {
      const card = buildCurrentFamilyCard();
      if (card) onSaveFamilyCard(card);
    }
    onApplyScan({
      nik: nikValidation.raw,
      nama: editedNama.trim() || undefined,
      alamat: editedAlamat.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {docType === 'kk' ? 'Scan KK (Kartu Keluarga)' : 'Scan KTP'}
              </h3>
              <p className="text-xs text-slate-500">
                {useAiVision && localApiKey.trim()
                  ? 'Mode AI Vision Gemini (Akurasi Tinggi)'
                  : localAiOnline
                  ? 'AI OCR Lokal Aktif (RapidOCR — Gratis & Offline)'
                  : 'Mode OCR Browser (Bisa Crop Area NIK)'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyInput((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                useAiVision && localApiKey.trim()
                  ? 'border-violet-200 bg-violet-50 text-violet-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Aktifkan AI Vision Gemini untuk akurasi KTP jauh lebih tinggi"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {useAiVision && localApiKey.trim()
                ? 'AI Vision Aktif'
                : 'Mode AI Vision'}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Optional Gemini AI Vision Setup Bar */}
        {showKeyInput && (
          <div className="border-b border-violet-100 bg-violet-50/70 px-5 py-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-violet-900">
                <KeyRound className="h-3.5 w-3.5" />
                Google AI Studio API Key (Gratis)
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-violet-700 underline hover:text-violet-900"
              >
                Ambil API Key Gratis →
              </a>
            </div>
            <p className="mt-1 text-violet-700">
              Tempel API Key dari Google AI Studio untuk akurasi scan KTP ~99%
              (NIK, Nama, Alamat, Desa, Kecamatan, RT/RW) di HP maupun laptop.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                type="password"
                value={localApiKey}
                onChange={(e) => {
                  setLocalApiKey(e.target.value);
                  setKeyTestMsg(null);
                }}
                placeholder="Tempel AIza... (kosongkan untuk matikan AI Vision)"
                className="min-w-[200px] flex-1 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={testingKey || !localApiKey.trim()}
                onClick={handleTestKey}
                className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white px-3 py-1.5 font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-40"
              >
                {testingKey && <Loader2 className="h-3 w-3 animate-spin" />}
                Tes &amp; Simpan
              </button>
              <button
                type="button"
                onClick={handleSaveInlineKey}
                className="rounded-lg bg-violet-600 px-3.5 py-1.5 font-bold text-white hover:bg-violet-700"
              >
                Simpan
              </button>
            </div>
            {keyTestMsg && (
              <p
                className={`mt-2 rounded-lg px-2.5 py-1.5 font-semibold ${
                  keyTestMsg.ok
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {keyTestMsg.text}
              </p>
            )}
          </div>
        )}

        {/* Document Type Switcher: KTP vs KK */}
        <div className="border-b border-slate-100 bg-white px-5 py-2">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                if (docType !== 'ktp') {
                  setDocType('ktp');
                  handleRetake();
                }
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                docType === 'ktp'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Scan KTP
            </button>
            <button
              type="button"
              onClick={() => {
                if (docType !== 'kk') {
                  setDocType('kk');
                  setFocusMode('full-ktp');
                  handleRetake();
                }
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                docType === 'kk'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Scan KK (Kartu Keluarga)
            </button>
          </div>
        </div>

        {/* Source Switcher (before photo taken) */}
        {!imageUrl && (
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setInputMode('camera')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  inputMode === 'camera'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="h-4 w-4" />
                <span>Webcam</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('phone')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  inputMode === 'phone'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span>Kamera HP</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  inputMode === 'upload'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="h-4 w-4" />
                <span>Unggah Foto</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Camera Mode */}
          {!imageUrl && inputMode === 'camera' && (
            <div className="space-y-3">
              {cameraError ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-semibold">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => setInputMode('upload')}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Buka Unggah / Foto KTP
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative overflow-hidden rounded-2xl bg-slate-950 aspect-[16/10]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${
                        flipCamera ? '-scale-x-100' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={toggleFlipCamera}
                      className={`absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold shadow transition ${
                        flipCamera
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-900/80 text-white hover:bg-slate-900'
                      }`}
                      title="Balik tampilan kamera secara horizontal jika gambar terlihat mirror/terbalik"
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                      {flipCamera ? 'Mirror Dibalik' : 'Balik Mirror'}
                    </button>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                      <div className="h-[86%] w-[90%] rounded-xl border-2 border-dashed border-white/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]">
                        <div className="flex h-full items-end justify-center pb-2">
                          <span className="rounded-full bg-slate-900/75 px-3 py-1 text-[11px] font-semibold text-white">
                            Penuhi kotak dengan KTP • Hindari pantulan cahaya
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleCaptureCamera}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:bg-slate-300"
                  >
                    <Camera className="h-5 w-5" />
                    {cameraReady
                      ? 'Ambil Foto & Scan KTP'
                      : 'Menyiapkan kamera...'}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Phone Companion Mode (QR Code + Link) */}
          {!imageUrl && inputMode === 'phone' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <Wifi className="h-3.5 w-3.5 animate-pulse" />
                Menunggu foto dari HP (Sesi: {remoteSession})...
              </div>

              <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Kamera HP"
                    className="h-44 w-44"
                  />
                ) : (
                  <div className="flex h-44 w-44 items-center justify-center text-xs text-slate-400">
                    Menyiapkan QR...
                  </div>
                )}
                <p className="mt-2 text-xs font-bold text-slate-700">
                  Scan QR ini pakai kamera HP Anda
                </p>
              </div>

              <div className="space-y-2 text-left">
                <p className="text-center text-xs text-slate-500">
                  Atau buka link ini di browser HP (bisa kirim ke WA Anda):
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={remotePhoneUrl}
                    className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(remotePhoneUrl);
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 2000);
                      } catch {
                        // ignore
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    {linkCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {linkCopied ? 'Disalin' : 'Salin Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `Link Kamera HP Koperasi Merah Putih (Sesi ${remoteSession}):\n${remotePhoneUrl}`;
                      window.open(
                        `https://wa.me/?text=${encodeURIComponent(msg)}`,
                        '_blank',
                        'noopener,noreferrer'
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Kirim WA
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Begitu Anda memfoto KTP atau KK dari HP, foto langsung masuk ke
                layar ini dan dipindai otomatis! *(Berfungsi aktif di versi
                online Netlify).*
              </p>
            </div>
          )}

          {/* Upload Mode */}
          {!imageUrl && inputMode === 'upload' && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-red-400 hover:bg-red-50/40"
            >
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
                <Upload className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-slate-900">
                Klik untuk pilih foto KTP atau potret dari kamera HP
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Setelah foto muncul, Anda bisa menggeser kotak crop tepat ke
                area NIK agar jauh lebih akurat
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          )}

          {/* Interactive Crop + Preview */}
          {imageUrl && (
            <div className="space-y-3">
              {/* Crop Mode Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {docType === 'ktp' ? (
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => handleSwitchFocusMode('full-ktp')}
                      className={`rounded-lg px-2.5 py-1.5 transition ${
                        focusMode === 'full-ktp'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Seluruh KTP
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchFocusMode('nik-only')}
                      className={`rounded-lg px-2.5 py-1.5 transition ${
                        focusMode === 'nik-only'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Fokus Baris NIK Saja
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-600">
                    Pas-kan kotak merah pada seluruh lembar KK
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() =>
                      runScan(imageUrl, cropRect, focusMode, useAiVision)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Scan Area Kotak
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Ganti Foto
                  </button>
                </div>
              </div>

              {/* Image with Draggable/Resizable Crop Box (exact 1:1 image wrapper, no letterbox offset) */}
              <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <div
                  ref={cropContainerRef}
                  className="relative inline-block max-w-full select-none overflow-hidden touch-none"
                >
                  <img
                    src={imageUrl}
                    alt="Foto KTP"
                    draggable={false}
                    className="block max-h-72 w-auto max-w-full"
                  />

                  {/* Crop Box Overlay */}
                  <div
                    onPointerDown={(e) => startDrag('move', e)}
                    style={{
                      left: `${cropRect.x * 100}%`,
                      top: `${cropRect.y * 100}%`,
                      width: `${cropRect.w * 100}%`,
                      height: `${cropRect.h * 100}%`,
                    }}
                    className="absolute cursor-move border-2 border-red-500 bg-red-500/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
                  >
                    <span className="pointer-events-none absolute -top-5 left-0 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                      {focusMode === 'nik-only'
                        ? 'Pas-kan di angka 16 digit NIK'
                        : 'Pas-kan di kartu KTP'}
                    </span>

                    {/* 4 corner resize handles */}
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                      <div
                        key={corner}
                        onPointerDown={(e) => startDrag(corner, e)}
                        className={`absolute h-3.5 w-3.5 rounded-full border-2 border-white bg-red-600 shadow ${
                          corner === 'nw'
                            ? '-top-2 -left-2 cursor-nwse-resize'
                            : corner === 'ne'
                            ? '-top-2 -right-2 cursor-nesw-resize'
                            : corner === 'sw'
                            ? '-bottom-2 -left-2 cursor-nesw-resize'
                            : '-bottom-2 -right-2 cursor-nwse-resize'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Tips: Geser kotak merah &amp; tarik sudutnya agar pas pada{' '}
                <strong>
                  {focusMode === 'nik-only'
                    ? 'baris 16 digit angka NIK saja'
                    : 'tepi kartu KTP'}
                </strong>
                , lalu klik <strong>Scan Area Kotak</strong>.
              </p>

              {/* Progress */}
              {scanning && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                      {scanStatus}
                    </span>
                    <span>{scanProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-red-600 transition-all duration-300"
                      style={{ width: `${scanProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {scanError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Editable Result */}
              {!scanning && result && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      Hasil Scan (
                      {result.engine === 'gemini'
                        ? 'AI Vision Gemini'
                        : result.engine === 'rapidocr'
                        ? 'AI OCR Lokal (RapidOCR)'
                        : 'OCR Browser'}
                      )
                    </span>
                    {nikValidation.isValid ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        NIK Valid
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                        Perlu Koreksi
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-600">
                        NIK (16 Digit) — Cocokkan dengan potongan foto di bawah
                      </label>
                      {typeof result.nikConfidence === 'number' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            result.nikConfidence >= 0.95
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Keyakinan {Math.round(result.nikConfidence * 100)}%
                          {result.nikConfidence < 0.95
                            ? ' — Periksa Ulang'
                            : ''}
                        </span>
                      )}
                    </div>

                    {result.nikCropUrl && (
                      <div className="mb-2 overflow-hidden rounded-xl border border-slate-300 bg-white p-1.5">
                        <img
                          src={result.nikCropUrl}
                          alt="Potongan Zoom NIK KTP"
                          className="mx-auto max-h-14 w-auto object-contain"
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNik(editedNik)}
                      onChange={(e) => setEditedNik(sanitizeNik(e.target.value))}
                      placeholder="Masukkan / perbaiki 16 digit NIK"
                      className="font-mono-nik w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                    />
                    {editedNik.length > 0 && !nikValidation.isValid && (
                      <p className="mt-1 text-xs text-red-600">
                        {nikValidation.error}
                      </p>
                    )}

                    {/* Exact match badge */}
                    {citizenMatchInfo?.type === 'exact' && (
                      <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                        <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>
                          Cocok 100% dengan warga terdaftar:{' '}
                          <strong>{citizenMatchInfo.citizen.nama}</strong>
                        </span>
                      </div>
                    )}

                    {/* Near-match safeguard warning */}
                    {(citizenMatchInfo?.type === 'similar-nik' ||
                      citizenMatchInfo?.type === 'similar-name') && (
                      <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <div className="flex-1">
                            <p className="font-bold">
                              {citizenMatchInfo.type === 'similar-nik'
                                ? `Peringatan: NIK ini hanya beda ${citizenMatchInfo.diffDigits} digit dari warga terdaftar!`
                                : 'Peringatan: Nama ini mirip dengan warga yang sudah terdaftar dengan NIK berbeda!'}
                            </p>
                            <p className="mt-0.5 text-amber-800">
                              Warga terdaftar:{' '}
                              <strong>{citizenMatchInfo.citizen.nama}</strong> (
                              <span className="font-mono-nik font-bold">
                                {formatNik(citizenMatchInfo.citizen.nik)}
                              </span>
                              )
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setEditedNik(citizenMatchInfo.citizen.nik);
                                setEditedNama(citizenMatchInfo.citizen.nama);
                                if (citizenMatchInfo.citizen.alamat) {
                                  setEditedAlamat(
                                    citizenMatchInfo.citizen.rtRw
                                      ? `${citizenMatchInfo.citizen.alamat} (RT/RW ${citizenMatchInfo.citizen.rtRw})`
                                      : citizenMatchInfo.citizen.alamat
                                  );
                                }
                              }}
                              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                            >
                              Koreksi ke NIK Terdaftar Ini
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Nama (Terdeteksi)
                      </label>
                      <input
                        type="text"
                        value={editedNama}
                        onChange={(e) => setEditedNama(e.target.value)}
                        placeholder="Opsional"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Alamat (Terdeteksi)
                      </label>
                      <input
                        type="text"
                        value={editedAlamat}
                        onChange={(e) => setEditedAlamat(e.target.value)}
                        placeholder="Opsional"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {addressCheck.enabled && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                        addressCheck.isMatch
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {addressCheck.isMatch ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span>
                            Alamat Cocok Wilayah ({addressCheck.matchedKeyword})
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                          <span>
                            Alamat Belum Cocok Wilayah (Wajib memuat:{' '}
                            {addressCheck.allowedKeywords.join(', ')})
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowRaw((v) => !v)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    {showRaw
                      ? 'Sembunyikan teks mentah OCR'
                      : 'Lihat teks mentah hasil OCR'}
                  </button>
                  {showRaw && (
                    <pre className="max-h-28 overflow-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-200">
                      {result.rawText || '(Kosong)'}
                    </pre>
                  )}
                </div>
              )}

              {/* KK Result Card */}
              {!scanning && kkResult && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      Hasil Scan KK (
                      {kkResult.engine === 'gemini'
                        ? 'AI Vision Gemini'
                        : kkResult.engine === 'rapidocr'
                        ? 'AI OCR Lokal (RapidOCR)'
                        : 'OCR Browser'}
                      )
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                      <Users className="h-3 w-3" />
                      {kkMembers.length} Anggota Terdeteksi
                    </span>
                  </div>

                  {/* No. KK & Alamat */}
                  {sanitizeNik(kkNoKk).length === 16 &&
                    familyCards.some((f) => f.noKk === sanitizeNik(kkNoKk)) && (
                      <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-600" />
                        <span>
                          KK ini sudah ada di <strong>Daftar KK</strong> —
                          menyimpan lagi akan memperbarui datanya.
                        </span>
                      </div>
                    )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        No. KK (16 Digit)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatNik(kkNoKk)}
                        onChange={(e) => setKkNoKk(sanitizeNik(e.target.value))}
                        placeholder="Nomor Kartu Keluarga"
                        className="font-mono-nik w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Alamat KK (Terdeteksi)
                      </label>
                      <input
                        type="text"
                        value={editedAlamat}
                        onChange={(e) => setEditedAlamat(e.target.value)}
                        placeholder="Alamat, Desa/Kel, Kecamatan"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Wilayah match badge for KK */}
                  {addressCheck.enabled && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                        addressCheck.isMatch
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {addressCheck.isMatch ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span>
                            Alamat KK Cocok Wilayah ({addressCheck.matchedKeyword})
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                          <span>
                            Alamat KK Belum Cocok Wilayah (Wajib memuat:{' '}
                            {addressCheck.allowedKeywords.join(', ')})
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Selectable list of family members from KK */}
                  {kkMembers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          Pilih Anggota Keluarga untuk Dicek Kuotanya:
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {onSaveFamilyCard && (
                            <button
                              type="button"
                              onClick={() => handleSaveFamilyCardOnly(false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                            >
                              <FileText className="h-3 w-3" />
                              Simpan ke Daftar KK
                            </button>
                          )}
                          {onSaveKkMembers && (
                            <button
                              type="button"
                              onClick={handleSaveAllKkMembers}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Users className="h-3 w-3" />
                              + Daftar Warga
                            </button>
                          )}
                        </div>
                      </div>

                      {kkSavedMsg && (
                        <p className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                          {kkSavedMsg}
                        </p>
                      )}

                      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        {kkMembers.map((m, idx) => {
                          const isSelected = idx === selectedMemberIdx;
                          return (
                            <button
                              key={`${m.nik}-${idx}`}
                              type="button"
                              onClick={() => handleSelectKkMember(idx)}
                              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                                isSelected
                                  ? 'border-red-500 bg-red-50/70 ring-1 ring-red-500'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div>
                                <p className="text-xs font-bold text-slate-900">
                                  {idx + 1}. {m.nama}
                                </p>
                                <p className="font-mono-nik text-xs text-slate-600">
                                  {formatNik(m.nik)}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  m.nikValid
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {m.nikValid ? 'NIK Valid' : 'Cek NIK'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Editable selected member NIK & Nama */}
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        NIK Terpilih (Bisa Dikoreksi)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatNik(editedNik)}
                        onChange={(e) => setEditedNik(sanitizeNik(e.target.value))}
                        placeholder="16 digit NIK"
                        className="font-mono-nik w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Nama Terpilih
                      </label>
                      <input
                        type="text"
                        value={editedNama}
                        onChange={(e) => setEditedNama(e.target.value)}
                        placeholder="Nama pembeli"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRaw((v) => !v)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    {showRaw
                      ? 'Sembunyikan teks mentah OCR'
                      : 'Lihat teks mentah hasil OCR'}
                  </button>
                  {showRaw && (
                    <pre className="max-h-28 overflow-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-200">
                      {kkResult.rawText || '(Kosong)'}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          {docType === 'kk' && kkResult && onSaveFamilyCard && (
            <button
              type="button"
              disabled={scanning || sanitizeNik(kkNoKk).length !== 16}
              onClick={() => handleSaveFamilyCardOnly(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <FileText className="h-4 w-4" />
              Simpan KK Saja
            </button>
          )}
          <button
            type="button"
            disabled={scanning || !nikValidation.isValid}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <CheckCircle2 className="h-4 w-4" />
            {docType === 'kk' ? 'Simpan KK & Cek NIK' : 'Gunakan NIK Ini'}
          </button>
        </div>
      </div>
    </div>
  );
};
