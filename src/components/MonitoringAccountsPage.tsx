import { useState } from 'react';
import {
  Eye,
  EyeOff,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  MONITORING_SCOPE_LABELS,
  SERVICE_CATEGORIES,
  type MonitorAccount,
  type MonitoringScope,
  type ServiceCategory,
} from '../types/crm';
import { ApiError, deleteMonitorApi, saveMonitorApi } from '../lib/apiClient';
import { normalizeUsername } from '../lib/validation';
import { Avatar } from './Avatar';

interface MonitoringAccountsPageProps {
  monitors: MonitorAccount[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface MonitorFormState {
  id?: string;
  name: string;
  nip: string;
  title: string;
  scope: MonitoringScope;
  assignedSection: ServiceCategory | '';
  username: string;
  password: string;
  accountActive: boolean;
}

const INITIAL_FORM: MonitorFormState = {
  name: '',
  nip: '',
  title: 'Kepala Seksi',
  scope: 'kepala_seksi',
  assignedSection: 'Seksi PDMS (Pencairan Dana)',
  username: '',
  password: '',
  accountActive: true,
};

export function MonitoringAccountsPage({
  monitors,
  onRefresh,
  onNotify,
}: MonitoringAccountsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<MonitorFormState>(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setForm(INITIAL_FORM);
    setShowPassword(false);
    setModalOpen(true);
  };

  const openEdit = (m: MonitorAccount) => {
    setForm({
      id: m.id,
      name: m.name,
      nip: m.nip || '',
      title: m.title,
      scope: m.scope,
      assignedSection: m.assignedSection || '',
      username: m.username,
      password: '',
      accountActive: m.accountActive,
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = normalizeUsername(form.username);
    if (form.name.trim().length < 2) {
      onNotify('Nama pejabat minimal 2 karakter.', 'error');
      return;
    }
    if (cleanUser.length < 3) {
      onNotify('Username login minimal 3 karakter.', 'error');
      return;
    }
    if (!form.id && form.password.length < 6) {
      onNotify('Password awal minimal 6 karakter.', 'error');
      return;
    }
    if (form.id && form.password && form.password.length < 6) {
      onNotify('Password baru minimal 6 karakter.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveMonitorApi({
        id: form.id,
        name: form.name.trim(),
        nip: form.nip.trim(),
        title:
          form.title.trim() ||
          (form.scope === 'kepala_kantor' ? 'Kepala KPPN Garut' : 'Kepala Seksi'),
        scope: form.scope,
        assignedSection: form.scope === 'kepala_kantor' ? '' : form.assignedSection,
        username: cleanUser,
        password: form.password || undefined,
        accountActive: form.accountActive,
      });
      await onRefresh();
      setModalOpen(false);
      onNotify(
        form.id
          ? `Akun monitoring ${form.name.trim()} berhasil diperbarui.`
          : `Akun monitoring ${form.name.trim()} berhasil ditambahkan.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal menyimpan akun monitoring.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMonitorApi(id);
      await onRefresh();
      setConfirmDeleteId(null);
      onNotify('Akun monitoring berhasil dihapus.', 'success');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menghapus akun.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Akun Monitoring Pimpinan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Setup akun baca-saja untuk Kepala Kantor (semua seksi) dan Kepala Seksi (terfokus pada seksinya)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Akun Monitoring
        </button>
      </div>

      {/* Empty State */}
      {monitors.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-[#1E3A5F] flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-bold text-slate-900 mb-1.5">
            Belum Ada Akun Kepala Kantor atau Kepala Seksi
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed mb-5">
            Tambahkan akun monitoring agar pimpinan dapat memantau statistik penyelesaian, progres tiket, dan kinerja petugas CSO melalui pintu masuk yang sama tanpa hak ubah data.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Akun Pimpinan Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {monitors.map((m) => (
            <div
              key={m.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <Avatar name={m.name} size="lg" />
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-slate-900 truncate">
                    {m.name}
                  </p>
                  <p className="text-xs text-slate-600 truncate">{m.title}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {MONITORING_SCOPE_LABELS[m.scope]}
                    <span aria-hidden="true"> · </span>
                    <span className={m.accountActive ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                      {m.accountActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-3 border-t border-slate-100">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Username Login</span>
                  <span className="font-mono font-medium text-slate-800">@{m.username}</span>
                </div>
                {m.nip && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">NIP</span>
                    <span className="font-mono text-slate-700 tabular-nums">{m.nip}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Cakupan</span>
                  <span className="text-slate-800 font-medium text-right truncate max-w-[190px]">
                    {m.scope === 'kepala_kantor'
                      ? 'Seluruh Seksi & Layanan'
                      : m.assignedSection || 'Semua Seksi'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEdit(m)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit / Reset Password
                </button>
                {confirmDeleteId === m.id ? (
                  <button
                    type="button"
                    onClick={() => void handleDelete(m.id)}
                    className="px-3 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Hapus
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(m.id)}
                    aria-label={`Hapus akun ${m.name}`}
                    className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tambah/Edit Monitoring Account */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {form.id ? 'Ubah Akun Monitoring' : 'Tambah Akun Monitoring'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tingkat Pimpinan
                  </label>
                  <select
                    value={form.scope}
                    onChange={(e) => {
                      const nextScope = e.target.value as MonitoringScope;
                      setForm((prev) => ({
                        ...prev,
                        scope: nextScope,
                        title:
                          nextScope === 'kepala_kantor'
                            ? 'Kepala KPPN Garut'
                            : prev.title === 'Kepala KPPN Garut'
                            ? 'Kepala Seksi'
                            : prev.title,
                        assignedSection:
                          nextScope === 'kepala_kantor'
                            ? ''
                            : prev.assignedSection || 'Seksi PDMS (Pencairan Dana)',
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    <option value="kepala_kantor">Kepala Kantor (Semua Seksi)</option>
                    <option value="kepala_seksi">Kepala Seksi</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jabatan Resmi
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Contoh: Kepala Seksi PDMS"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              {form.scope === 'kepala_seksi' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Seksi / Bidang Monitoring
                  </label>
                  <select
                    value={form.assignedSection}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignedSection: e.target.value as ServiceCategory | '',
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    <option value="">Semua Seksi & Layanan</option>
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Jika memilih seksi tertentu, akun Kepala Seksi hanya memantau tiket pada seksi tersebut.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap Pejabat
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nama beserta gelar"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    NIP (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.nip}
                    onChange={(e) => setForm((p) => ({ ...p, nip: e.target.value }))}
                    placeholder="19xxxxxxxxxxxxxx"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Username Login
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    autoComplete="username"
                    value={form.username}
                    onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                    placeholder="Contoh: kakppn atau kasipdms"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {form.id ? 'Password Baru (Opsional)' : 'Password Login'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!form.id}
                      minLength={6}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                      placeholder={form.id ? 'Kosongkan jika tetap' : 'Minimal 6 karakter'}
                      className="w-full px-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Tampilkan atau sembunyikan password"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={form.accountActive}
                  onChange={(e) => setForm((p) => ({ ...p, accountActive: e.target.checked }))}
                  className="rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F]"
                />
                <span>Akun aktif dan diizinkan masuk ke Dashboard Monitoring</span>
              </label>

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
                  {saving ? 'Menyimpan...' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
