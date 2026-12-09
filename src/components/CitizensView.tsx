import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppSettings, Citizen, Transaction } from '../types';
import { formatNik, parseAndValidateNik, sanitizeNik } from '../utils/nik';
import { calculateQuotaStatus } from '../utils/quota';
import {
  downloadCitizensCsvTemplate,
  exportCitizensCsv,
  parseCitizensCsv,
} from '../utils/export';

interface CitizensViewProps {
  citizens: Citizen[];
  transactions: Transaction[];
  settings: AppSettings;
  onSaveCitizen: (citizen: Citizen) => void;
  onImportCitizens: (newCitizens: Citizen[]) => number;
  onDeleteCitizen: (nik: string) => void;
  onCheckNik: (nik: string) => void;
}

const EMPTY_FORM: Citizen = {
  nik: '',
  nama: '',
  alamat: '',
  rtRw: '',
  noHp: '',
  kategori: 'Anggota',
  catatan: '',
  createdAt: '',
};

export const CitizensView: React.FC<CitizensViewProps> = ({
  citizens,
  transactions,
  settings,
  onSaveCitizen,
  onImportCitizens,
  onDeleteCitizen,
  onCheckNik,
}) => {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<Citizen>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return citizens.filter((c) => {
      if (!q) return true;
      return (
        c.nik.includes(q.replace(/\s+/g, '')) ||
        c.nama.toLowerCase().includes(q) ||
        c.alamat.toLowerCase().includes(q) ||
        c.rtRw.toLowerCase().includes(q)
      );
    });
  }, [citizens, query]);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, createdAt: new Date().toISOString() });
    setIsEditing(false);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (c: Citizen) => {
    setForm(c);
    setIsEditing(true);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const info = parseAndValidateNik(form.nik);
    if (!info.isValid) {
      setError(info.error || 'NIK tidak valid');
      return;
    }
    if (!form.nama.trim()) {
      setError('Nama wajib diisi');
      return;
    }

    onSaveCitizen({
      ...form,
      nik: info.raw,
      nama: form.nama.trim(),
      alamat: form.alamat.trim(),
      rtRw: form.rtRw.trim(),
      noHp: form.noHp.trim(),
      catatan: form.catatan.trim(),
      createdAt: form.createdAt || new Date().toISOString(),
    });
    setModalOpen(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseCitizensCsv(text);
      if (parsed.length === 0) {
        setImportMsg(
          'Tidak ada baris valid yang ditemukan. Pastikan kolom pertama berisi 16 digit NIK dan kolom kedua berisi Nama.'
        );
      } else {
        const added = onImportCitizens(parsed);
        setImportMsg(`Berhasil mengimpor ${added} data warga/anggota.`);
      }
      if (fileRef.current) fileRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Daftar Warga &amp; Anggota
          </h2>
          <p className="text-sm text-slate-500">
            Kelola data NIK warga agar otomatis terisi saat transaksi di kasir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadCitizensCsvTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-slate-400" />
            Template CSV
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-sky-600" />
            Impor CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            onClick={() => exportCitizensCsv(citizens)}
            disabled={citizens.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            Ekspor CSV
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-red-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Warga
          </button>
        </div>
      </div>

      {importMsg && (
        <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          <span>{importMsg}</span>
          <button
            onClick={() => setImportMsg(null)}
            className="text-sky-600 hover:text-sky-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama, 16 digit NIK, alamat, atau RT/RW..."
          className="w-full rounded-2xl border border-slate-200 bg-white py-3 pr-4 pl-11 text-sm shadow-xs focus:border-red-500 focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada data warga yang cocok.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nama &amp; NIK</th>
                  <th className="px-4 py-3">Alamat &amp; Kontak</th>
                  <th className="px-4 py-3">Sisa Kuota Periode Ini</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const activeProducts = settings.products.filter(
                    (p) => p.enabled
                  );
                  return (
                    <tr key={c.nik} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {c.nama}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              c.kategori === 'Anggota'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {c.kategori}
                          </span>
                        </div>
                        <p className="font-mono-nik text-xs text-slate-500">
                          {formatNik(c.nik)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{c.alamat || '—'}</p>
                        <p className="text-slate-400">
                          {c.rtRw ? `RT/RW ${c.rtRw}` : ''}
                          {c.rtRw && c.noHp ? ' • ' : ''}
                          {c.noHp}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5 text-xs">
                          {activeProducts.map((p) => {
                            const q = calculateQuotaStatus(
                              c.nik,
                              p,
                              transactions
                            );
                            return (
                              <span
                                key={p.id}
                                className={`rounded-md px-2 py-0.5 font-semibold ${
                                  q.remainingQuota > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {p.shortName}: {q.remainingQuota}/{q.maxQuota}{' '}
                                {q.unit}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onCheckNik(c.nik)}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                          >
                            Cek &amp; Beli
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEdit(c)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Hapus ${c.nama} dari Daftar Warga? (Riwayat transaksi tetap tersimpan)`
                                )
                              ) {
                                onDeleteCitizen(c.nik);
                              }
                            }}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {isEditing ? 'Edit Data Warga' : 'Tambah Warga / Anggota'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  NIK (16 Digit)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isEditing}
                  value={formatNik(form.nik)}
                  onChange={(e) =>
                    setForm({ ...form, nik: sanitizeNik(e.target.value) })
                  }
                  placeholder="3273 0115 0885 0001"
                  required
                  className="font-mono-nik w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold disabled:bg-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Kategori
                  </label>
                  <select
                    value={form.kategori}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        kategori: e.target.value as Citizen['kategori'],
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  >
                    <option value="Anggota">Anggota Koperasi</option>
                    <option value="Warga Umum">Warga Umum</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Alamat
                  </label>
                  <input
                    type="text"
                    value={form.alamat}
                    onChange={(e) =>
                      setForm({ ...form, alamat: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    RT/RW
                  </label>
                  <input
                    type="text"
                    value={form.rtRw}
                    onChange={(e) => setForm({ ...form, rtRw: e.target.value })}
                    placeholder="001/002"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    No. HP (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.noHp}
                    onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                    placeholder="0812..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.catatan}
                    onChange={(e) =>
                      setForm({ ...form, catatan: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-red-700"
                >
                  Simpan Data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
