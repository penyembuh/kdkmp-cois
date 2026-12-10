import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppSettings, FamilyCard, FamilyCardMember } from '../types';
import { formatNik, sanitizeNik } from '../utils/nik';
import { checkAddressEligibility } from '../utils/address';
import { formatDateTime } from '../utils/quota';
import { exportFamilyCardsCsv } from '../utils/export';

interface FamilyCardsViewProps {
  familyCards: FamilyCard[];
  settings: AppSettings;
  onSaveFamilyCard: (card: FamilyCard) => void;
  onDeleteFamilyCard: (noKk: string) => void;
  onCheckNik: (nik: string) => void;
  onOpenScanKk: () => void;
}

export const FamilyCardsView: React.FC<FamilyCardsViewProps> = ({
  familyCards,
  settings,
  onSaveFamilyCard,
  onDeleteFamilyCard,
  onCheckNik,
  onOpenScanKk,
}) => {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [noKk, setNoKk] = useState('');
  const [kepalaKeluarga, setKepalaKeluarga] = useState('');
  const [alamat, setAlamat] = useState('');
  const [rtRw, setRtRw] = useState('');
  const [catatan, setCatatan] = useState('');
  const [members, setMembers] = useState<FamilyCardMember[]>([
    { nama: '', nik: '' },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\s+/g, '');
    return [...familyCards]
      .filter((kk) => {
        if (!q) return true;
        return (
          kk.noKk.includes(qDigits) ||
          kk.kepalaKeluarga.toLowerCase().includes(q) ||
          kk.alamat.toLowerCase().includes(q) ||
          kk.rtRw.toLowerCase().includes(q) ||
          kk.members.some(
            (m) =>
              m.nama.toLowerCase().includes(q) || m.nik.includes(qDigits)
          )
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
  }, [familyCards, query]);

  const openAdd = () => {
    setNoKk('');
    setKepalaKeluarga('');
    setAlamat('');
    setRtRw('');
    setCatatan('');
    setMembers([{ nama: '', nik: '' }]);
    setIsEditing(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (kk: FamilyCard) => {
    setNoKk(kk.noKk);
    setKepalaKeluarga(kk.kepalaKeluarga);
    setAlamat(kk.alamat);
    setRtRw(kk.rtRw);
    setCatatan(kk.catatan);
    setMembers(
      kk.members.length > 0
        ? kk.members.map((m) => ({ ...m }))
        : [{ nama: '', nik: '' }]
    );
    setIsEditing(true);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKk = sanitizeNik(noKk);
    if (cleanKk.length !== 16) {
      setFormError('No. KK harus tepat 16 digit angka.');
      return;
    }
    if (!kepalaKeluarga.trim()) {
      setFormError('Nama Kepala Keluarga wajib diisi.');
      return;
    }

    const cleanMembers = members
      .map((m) => ({
        nama: m.nama.trim(),
        nik: sanitizeNik(m.nik),
      }))
      .filter((m) => m.nama || m.nik);

    const now = new Date().toISOString();
    const existing = familyCards.find((c) => c.noKk === cleanKk);

    onSaveFamilyCard({
      noKk: cleanKk,
      kepalaKeluarga: kepalaKeluarga.trim(),
      alamat: alamat.trim(),
      rtRw: rtRw.trim(),
      members: cleanMembers,
      catatan: catatan.trim(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Daftar KK (Kartu Keluarga)
          </h2>
          <p className="text-sm text-slate-500">
            Data Kartu Keluarga tersimpan terpisah dari Daftar Warga (KTP).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportFamilyCardsCsv(familyCards)}
            disabled={familyCards.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            Ekspor CSV KK
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Tambah Manual
          </button>
          <button
            onClick={onOpenScanKk}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-slate-800"
          >
            <FileText className="h-4 w-4" />
            Scan KK Baru
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari No. KK, kepala keluarga, alamat, atau nama/NIK anggota..."
          className="w-full rounded-2xl border border-slate-200 bg-white py-3 pr-4 pl-11 text-sm shadow-xs focus:border-red-500 focus:outline-none"
        />
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <FileText className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-slate-800">
            Belum ada Kartu Keluarga (KK) tersimpan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik tombol <strong>Scan KK Baru</strong> untuk memindai dan
            menyimpan KK secara otomatis ke sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((kk) => {
            const addrDisplay = kk.rtRw
              ? `${kk.alamat} (RT/RW ${kk.rtRw})`
              : kk.alamat;
            const addrCheck = checkAddressEligibility(
              addrDisplay,
              settings.addressFilterEnabled,
              settings.allowedAddresses
            );

            return (
              <div
                key={kk.noKk}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-white">
                        <FileText className="h-3.5 w-3.5" />
                        KK
                      </span>
                      <span className="font-mono-nik text-base font-extrabold text-slate-900">
                        {formatNik(kk.noKk)}
                      </span>
                      {addrCheck.enabled && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            addrCheck.isMatch
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {addrCheck.isMatch ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Cocok: {addrCheck.matchedKeyword}
                            </>
                          ) : (
                            'Luar Wilayah'
                          )}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-slate-800">
                      Kepala Keluarga: {kk.kepalaKeluarga}
                    </p>
                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {addrDisplay || 'Alamat belum diisi'} • Disimpan{' '}
                      {formatDateTime(kk.updatedAt || kk.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(kk)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Edit KK"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            `Hapus Kartu Keluarga No. ${formatNik(
                              kk.noKk
                            )} (${kk.kepalaKeluarga})?`
                          )
                        ) {
                          onDeleteFamilyCard(kk.noKk);
                        }
                      }}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                      title="Hapus KK"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Members */}
                <div className="mt-3">
                  <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    Anggota Keluarga ({kk.members.length})
                  </p>
                  {kk.members.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Belum ada daftar anggota tercatat pada KK ini.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {kk.members.map((m, idx) => (
                        <div
                          key={`${m.nik}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {idx + 1}. {m.nama || 'Anggota'}
                            </p>
                            <p className="font-mono-nik text-[11px] text-slate-500">
                              {m.nik ? formatNik(m.nik) : '—'}
                            </p>
                          </div>
                          {m.nik.length === 16 && (
                            <button
                              onClick={() => onCheckNik(m.nik)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                            >
                              Cek
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Manual Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-extrabold text-slate-900">
                {isEditing ? 'Edit Data KK' : 'Tambah Data KK Manual'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    No. KK (16 Digit)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isEditing}
                    value={formatNik(noKk)}
                    onChange={(e) => setNoKk(sanitizeNik(e.target.value))}
                    placeholder="3604 08..."
                    required
                    className="font-mono-nik w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Nama Kepala Keluarga
                  </label>
                  <input
                    type="text"
                    value={kepalaKeluarga}
                    onChange={(e) => setKepalaKeluarga(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Alamat (Kampung, Desa/Kel, Kecamatan)
                  </label>
                  <input
                    type="text"
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    placeholder="Kp. Sitong, Salira, Pulo Ampel"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    RT/RW
                  </label>
                  <input
                    type="text"
                    value={rtRw}
                    onChange={(e) => setRtRw(e.target.value)}
                    placeholder="008/002"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Daftar Anggota Keluarga
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setMembers((prev) => [...prev, { nama: '', nik: '' }])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Baris
                  </button>
                </div>

                {members.map((m, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={m.nama}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, nama: e.target.value } : row
                          )
                        )
                      }
                      placeholder={`Nama anggota ${idx + 1}`}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNik(m.nik)}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, nik: sanitizeNik(e.target.value) }
                              : row
                          )
                        )
                      }
                      placeholder="16 digit NIK"
                      className="font-mono-nik w-44 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                    />
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setMembers((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {formError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  Simpan KK
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
