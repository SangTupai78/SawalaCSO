import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  APPROVAL_LABELS,
  type ApprovalStatus,
  type AuthUser,
  type ConsultationTicket,
  type Satker,
} from '../types/crm';
import {
  ApiError,
  approveSatkerApi,
  deleteSatkerApi,
  saveSatkerApi,
} from '../lib/apiClient';
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  isValidSatkerCode,
  isValidWhatsapp,
  normalizeSatkerCode,
  normalizeUsername,
  normalizeWhatsapp,
} from '../lib/validation';

interface SatkerPageProps {
  user: AuthUser;
  satkers: Satker[];
  tickets: ConsultationTicket[];
  onRefresh: () => Promise<void>;
  onStartTicketForSatker: (satkerId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface SatkerFormState {
  id?: string;
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
  picEmail: string;
  username: string;
  password: string;
}

const EMPTY_FORM: SatkerFormState = {
  code: '',
  name: '',
  ministry: '',
  region: '',
  picName: '',
  picWhatsapp: '',
  picEmail: '',
  username: '',
  password: '',
};

const APPROVAL_INK: Record<ApprovalStatus, string> = {
  pending: 'text-amber-700 font-semibold',
  approved: 'text-emerald-700 font-medium',
  rejected: 'text-red-700 font-medium',
};

export function SatkerPage({
  user,
  satkers,
  tickets,
  onRefresh,
  onStartTicketForSatker,
  onNotify,
}: SatkerPageProps) {
  const isAdmin = user.role === 'admin';
  const canManage = isAdmin || user.permissions.manageSatker;

  const [statusFilter, setStatusFilter] = useState<'semua' | ApprovalStatus>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<SatkerFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);

  // Inline rejection dialog
  const [rejectTarget, setRejectTarget] = useState<Satker | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const ticketCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    tickets.forEach((t) => {
      map[t.satkerId] = (map[t.satkerId] || 0) + 1;
    });
    return map;
  }, [tickets]);

  const counts = useMemo(() => {
    return {
      semua: satkers.length,
      pending: satkers.filter((s) => s.approvalStatus === 'pending').length,
      approved: satkers.filter((s) => s.approvalStatus === 'approved').length,
      rejected: satkers.filter((s) => s.approvalStatus === 'rejected').length,
    };
  }, [satkers]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return satkers.filter((s) => {
      if (statusFilter !== 'semua' && s.approvalStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.ministry.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.picName.toLowerCase().includes(q) ||
        (s.username || '').toLowerCase().includes(q)
      );
    });
  }, [satkers, searchQuery, statusFilter]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (satker: Satker) => {
    setForm({
      id: satker.id,
      code: satker.code,
      name: satker.name,
      ministry: satker.ministry,
      region: satker.region,
      picName: satker.picName,
      picWhatsapp: satker.picWhatsapp,
      picEmail: satker.picEmail || '',
      username: satker.username || '',
      password: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeSatkerCode(form.code);
    const cleanWa = normalizeWhatsapp(form.picWhatsapp);

    if (!isValidSatkerCode(cleanCode)) {
      onNotify('Kode satker minimal 3 karakter (huruf kapital, angka, atau strip).', 'error');
      return;
    }
    if (!isValidWhatsapp(cleanWa)) {
      onNotify('Nomor WhatsApp PIC harus berisi 9–15 digit angka.', 'error');
      return;
    }
    if (form.password && form.password.length < 6) {
      onNotify('Password baru minimal 6 karakter.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveSatkerApi({
        id: form.id,
        code: cleanCode,
        name: form.name.trim(),
        ministry: form.ministry.trim(),
        region: form.region.trim(),
        picName: form.picName.trim(),
        picWhatsapp: cleanWa,
        picEmail: form.picEmail.trim().toLowerCase(),
        ...(isAdmin
          ? {
              username: normalizeUsername(form.username || cleanCode.toLowerCase()),
              ...(form.password ? { password: form.password } : {}),
            }
          : {}),
      });
      await onRefresh();
      setModalOpen(false);
      onNotify(
        form.id ? `Data satker ${form.name} diperbarui.` : `Satker ${form.name} berhasil ditambahkan.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan data satuan kerja.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (satker: Satker) => {
    setBusyApprovalId(satker.id);
    try {
      await approveSatkerApi(satker.id, 'approved', 'Disetujui Admin');
      await onRefresh();
      onNotify(`Akun satker ${satker.name} disetujui dan sudah dapat masuk.`, 'success');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyetujui satker.', 'error');
    } finally {
      setBusyApprovalId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyApprovalId(rejectTarget.id);
    try {
      await approveSatkerApi(rejectTarget.id, 'rejected', rejectNote.trim());
      await onRefresh();
      onNotify(`Pendaftaran ${rejectTarget.name} ditolak.`, 'info');
      setRejectTarget(null);
      setRejectNote('');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menolak pendaftaran satker.', 'error');
    } finally {
      setBusyApprovalId(null);
    }
  };

  const handleDelete = async (satkerId: string, name: string) => {
    try {
      await deleteSatkerApi(satkerId);
      await onRefresh();
      setConfirmDeleteId(null);
      onNotify(`Satker ${name} dihapus dari direktori.`, 'info');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menghapus data satker.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode satker, nama instansi, username, atau PIC..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
          />
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Satuan Kerja
          </button>
        )}
      </div>

      {/* Approval Filter Tabs (Admin sees pending queue & rejected) */}
      {isAdmin && (
        <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
          {(
            [
              { id: 'semua', label: `Semua (${counts.semua})` },
              { id: 'pending', label: `Menunggu Persetujuan (${counts.pending})` },
              { id: 'approved', label: `Disetujui (${counts.approved})` },
              { id: 'rejected', label: `Ditolak (${counts.rejected})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1E3A5F] text-[#1E3A5F]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
              {satkers.length === 0 ? 'Belum Ada Data Satuan Kerja' : 'Tidak Ada Satuan Kerja pada Filter Ini'}
            </h3>
            <p className="text-sm text-slate-500 mb-5">
              {satkers.length === 0
                ? 'Satker dapat mendaftar mandiri melalui tautan registrasi atau ditambahkan oleh Admin.'
                : 'Coba ubah tab status atau kata kunci pencarian.'}
            </p>
            {canManage && satkers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Satuan Kerja Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Satuan Kerja</th>
                  <th className="py-3 px-4">K/L & Wilayah</th>
                  <th className="py-3 px-4">PIC & WhatsApp</th>
                  <th className="py-3 px-4">Status Akses</th>
                  <th className="py-3 px-4 text-right">Konsultasi</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((satker) => {
                  const waUrl = buildWhatsappUrl(
                    satker.picWhatsapp,
                    `Wilujeng sumping Bapak/Ibu ${satker.picName} (${satker.name}), kami dari layanan konsultasi SawalaCSO KPPN Garut.`
                  );
                  const count = ticketCountMap[satker.id] || 0;
                  const isBusy = busyApprovalId === satker.id;
                  return (
                    <tr key={satker.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-6">
                        <p className="font-mono text-xs font-medium text-[#1E3A5F] tabular-nums">
                          {satker.code}
                          {isAdmin && satker.username ? (
                            <span className="text-slate-400"> · @{satker.username}</span>
                          ) : null}
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5">{satker.name}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs text-slate-800">{satker.ministry}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{satker.region}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-medium text-slate-900">{satker.picName}</p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                          {formatWhatsappDisplay(satker.picWhatsapp)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className={`text-xs whitespace-nowrap ${APPROVAL_INK[satker.approvalStatus]}`}>
                          {APPROVAL_LABELS[satker.approvalStatus]}
                        </p>
                        {satker.approvalNote && (
                          <p className="text-xs text-slate-500 mt-0.5 max-w-[180px] truncate" title={satker.approvalNote}>
                            {satker.approvalNote}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {count} tiket
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {isAdmin && satker.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApprove(satker)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Setujui
                            </button>
                          )}
                          {isAdmin && satker.approvalStatus === 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectTarget(satker);
                                setRejectNote('');
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              Tolak
                            </button>
                          )}
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Chat WA ${satker.picName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WA
                          </a>
                          {!isAdmin && satker.approvalStatus === 'approved' && (
                            <button
                              type="button"
                              onClick={() => onStartTicketForSatker(satker.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] hover:bg-slate-100 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              Tiket
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(satker)}
                                aria-label={`Edit ${satker.name}`}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === satker.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(satker.id, satker.name)}
                                  className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer whitespace-nowrap"
                                >
                                  Hapus?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(satker.id)}
                                  aria-label={`Hapus ${satker.name}`}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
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

      {/* Inline Rejection Note Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Tolak Pendaftaran Satker
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReject} className="p-6 space-y-4">
              <p className="text-sm text-slate-600">
                Tolak pendaftaran <strong>{rejectTarget.name}</strong> ({rejectTarget.code})? Pengguna tidak akan dapat masuk hingga status diubah.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alasan / Catatan untuk Satker (Opsional)
                </label>
                <textarea
                  rows={3}
                  maxLength={240}
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Contoh: Kode satker tidak sesuai atau nomor WA PIC belum terverifikasi."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyApprovalId === rejectTarget.id}
                  className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  Tolak Pendaftaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Satker Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {form.id ? 'Ubah Data Satuan Kerja' : 'Tambah Satuan Kerja'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kode Satker</label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="410234"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Satuan Kerja</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Nama resmi satuan kerja"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kementerian / Instansi Induk</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.ministry}
                    onChange={(e) => setForm({ ...form, ministry: e.target.value })}
                    placeholder="Contoh: Kementerian Keuangan"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kota / Wilayah</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    placeholder="Contoh: DKI Jakarta"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama PIC</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.picName}
                    onChange={(e) => setForm({ ...form, picName: e.target.value })}
                    placeholder="Nama narahubung satker"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">No. WhatsApp PIC</label>
                  <input
                    type="tel"
                    required
                    value={form.picWhatsapp}
                    onChange={(e) => setForm({ ...form, picWhatsapp: e.target.value })}
                    placeholder="081234567890"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email PIC (Opsional)</label>
                <input
                  type="email"
                  maxLength={160}
                  value={form.picEmail}
                  onChange={(e) => setForm({ ...form, picEmail: e.target.value })}
                  placeholder="pic@instansi.go.id"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              {isAdmin && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Kredensial Login Satker (Opsional)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Username Login
                      </label>
                      <input
                        type="text"
                        value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        placeholder="Otomatis dari kode satker"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {form.id ? 'Reset Password (Opsional)' : 'Set Password Awal (Opsional)'}
                      </label>
                      <input
                        type="password"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        placeholder="Minimal 6 karakter"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Satker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
