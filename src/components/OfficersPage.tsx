import { useMemo, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  CSO_AVATAR_PRESETS,
  CSO_PERMISSION_LABELS,
  DEFAULT_CSO_PERMISSIONS,
  OFFICER_SPECIALTIES,
  OFFICER_STATUS_LABELS,
  OFFICER_STATUSES,
  type AuthUser,
  type ConsultationTicket,
  type CsoOfficer,
  type CsoPermissions,
  type OfficerSpecialty,
  type OfficerStatus,
} from '../types/crm';
import {
  ApiError,
  deleteOfficerApi,
  saveOfficerApi,
  updateOfficerStatusApi,
} from '../lib/apiClient';
import {
  buildWhatsappUrl,
  formatWhatsappDisplay,
  isValidHttpsUrl,
  isValidWhatsapp,
  normalizeHttpsUrl,
  normalizeUsername,
  normalizeWhatsapp,
} from '../lib/validation';
import { Avatar } from './Avatar';

interface OfficersPageProps {
  user: AuthUser;
  officers: CsoOfficer[];
  tickets: ConsultationTicket[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface OfficerFormState {
  id?: string;
  name: string;
  nip: string;
  roleTitle: string;
  whatsapp: string;
  teamsUrl: string;
  specialty: OfficerSpecialty;
  shift: string;
  status: OfficerStatus;
  avatarUrl: string;
  username: string;
  password: string;
  hasExistingPassword: boolean;
  accountActive: boolean;
  permissions: CsoPermissions;
}

const EMPTY_FORM: OfficerFormState = {
  name: '',
  nip: '',
  roleTitle: 'Petugas CSO Konsultasi',
  whatsapp: '',
  teamsUrl: '',
  specialty: 'Seksi Veraki (LPJ, Rekon dan LK)',
  shift: 'Senin–Jumat · 08.00–16.00',
  status: 'aktif',
  avatarUrl: '',
  username: '',
  password: '',
  hasExistingPassword: false,
  accountActive: true,
  permissions: { ...DEFAULT_CSO_PERMISSIONS },
};

const STATUS_INK: Record<OfficerStatus, string> = {
  aktif: 'text-emerald-700',
  sibuk: 'text-amber-700',
  offline: 'text-slate-500',
};

export function OfficersPage({
  user,
  officers,
  tickets,
  onRefresh,
  onNotify,
}: OfficersPageProps) {
  const isAdmin = user.role === 'admin';
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<OfficerFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadStats = useMemo(() => {
    const map: Record<string, { active: number; done: number }> = {};
    tickets.forEach((t) => {
      if (!map[t.csoId]) map[t.csoId] = { active: 0, done: 0 };
      if (t.status === 'selesai') map[t.csoId].done += 1;
      else map[t.csoId].active += 1;
    });
    return map;
  }, [tickets]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, permissions: { ...DEFAULT_CSO_PERMISSIONS } });
    setShowPassword(false);
    setModalOpen(true);
  };

  const openEdit = (officer: CsoOfficer) => {
    setForm({
      id: officer.id,
      name: officer.name,
      nip: officer.nip || '',
      roleTitle: officer.roleTitle,
      whatsapp: officer.whatsapp,
      teamsUrl: officer.teamsUrl || '',
      specialty: officer.specialty,
      shift: officer.shift,
      status: officer.status,
      avatarUrl: officer.avatarUrl || '',
      username: officer.username || '',
      password: '',
      hasExistingPassword: Boolean(officer.hasPassword),
      accountActive: Boolean(officer.accountActive),
      permissions: officer.permissions
        ? { ...officer.permissions }
        : { ...DEFAULT_CSO_PERMISSIONS },
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanWa = normalizeWhatsapp(form.whatsapp);
    const cleanTeamsUrl = normalizeHttpsUrl(form.teamsUrl);
    const cleanUsername = normalizeUsername(form.username);

    if (!isValidWhatsapp(cleanWa)) {
      onNotify('Nomor WhatsApp petugas harus 9–15 digit angka (contoh: 081298001101).', 'error');
      return;
    }
    if (!isValidHttpsUrl(cleanTeamsUrl)) {
      onNotify('Link Microsoft Teams harus diawali https:// yang valid.', 'error');
      return;
    }
    if (cleanUsername && !form.hasExistingPassword && form.password.length < 6) {
      onNotify('Password awal akun CSO minimal 6 karakter.', 'error');
      return;
    }
    if (form.password && form.password.length < 6) {
      onNotify('Password baru minimal 6 karakter.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveOfficerApi({
        id: form.id,
        name: form.name.trim(),
        nip: form.nip.trim(),
        roleTitle: form.roleTitle.trim(),
        whatsapp: cleanWa,
        teamsUrl: cleanTeamsUrl,
        specialty: form.specialty,
        shift: form.shift.trim(),
        status: form.status,
        avatarUrl: form.avatarUrl,
        username: cleanUsername,
        ...(form.password ? { password: form.password } : {}),
        accountActive: Boolean(cleanUsername && (form.hasExistingPassword || form.password) && form.accountActive),
        permissions: form.permissions,
      });
      await onRefresh();
      setModalOpen(false);
      onNotify(
        form.id
          ? `Data & hak akses petugas ${form.name} diperbarui.`
          : `Petugas CSO ${form.name} berhasil ditambahkan.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan data petugas CSO.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (officer: CsoOfficer, status: OfficerStatus) => {
    try {
      await updateOfficerStatusApi(officer.id, status);
      await onRefresh();
      onNotify(`Status ${officer.name} diubah ke ${OFFICER_STATUS_LABELS[status]}.`, 'info');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memperbarui status petugas.', 'error');
    }
  };

  const handleDelete = async (officer: CsoOfficer) => {
    try {
      await deleteOfficerApi(officer.id);
      await onRefresh();
      setConfirmDeleteId(null);
      onNotify(`Petugas ${officer.name} dihapus.`, 'info');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menghapus petugas CSO.', 'error');
    }
  };

  const togglePermission = (key: keyof CsoPermissions) => {
    setForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: !prev.permissions[key] },
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Petugas CSO, Nomor WhatsApp & Hak Akses
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAdmin
              ? 'Daftarkan akun login (user & password), atur hak akses layanan, serta nomor WhatsApp tujuan konsultasi.'
              : 'Lihat daftar rekan petugas CSO dan perbarui status kesiagaan layanan Anda.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Petugas CSO
          </button>
        )}
      </div>

      {officers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Belum Ada Petugas CSO Terdaftar
          </h3>
          <p className="text-sm text-slate-500 mb-5">
            Tambahkan minimal satu petugas beserta nomor WhatsApp dan kredensial akses login.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Petugas Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {officers.map((officer) => {
            const stat = loadStats[officer.id] || { active: 0, done: 0 };
            const canToggleStatus = isAdmin || user.officerId === officer.id;
            const testWaUrl = buildWhatsappUrl(
              officer.whatsapp,
              `Wilujeng ${officer.name} (${officer.roleTitle}), ini adalah pesan uji koneksi dari Dashboard CRM SawalaCSO KPPN Garut.`
            );
            const activePermCount = officer.permissions
              ? Object.values(officer.permissions).filter(Boolean).length
              : 0;

            return (
              <div
                key={officer.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={officer.name} src={officer.avatarUrl} size="lg" />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-slate-900 truncate">
                          {officer.name}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">{officer.roleTitle}</p>
                        <p className={`text-xs font-medium mt-0.5 ${STATUS_INK[officer.status]}`}>
                          {OFFICER_STATUS_LABELS[officer.status]}
                        </p>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(officer)}
                          aria-label={`Edit ${officer.name}`}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === officer.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDelete(officer)}
                            className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded-md cursor-pointer"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(officer.id)}
                            aria-label={`Hapus ${officer.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Nomor WhatsApp</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatWhatsappDisplay(officer.whatsapp)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Bidang Spesialisasi</span>
                      <span className="font-medium text-slate-800">{officer.specialty}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Jadwal Shift</span>
                      <span className="text-slate-700 truncate">{officer.shift}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Beban Tiket</span>
                      <span className="font-mono text-slate-800 tabular-nums">
                        {stat.active} aktif · {stat.done} selesai
                      </span>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <span className="text-slate-500 inline-flex items-center gap-1">
                          <KeyRound className="w-3 h-3" />
                          Akses Login
                        </span>
                        {officer.username && officer.hasPassword ? (
                          <span
                            className={`font-medium ${
                              officer.accountActive ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {officer.accountActive ? 'Aktif' : 'Nonaktif'} · @{officer.username} ({activePermCount} izin)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEdit(officer)}
                            className="text-amber-700 font-medium hover:underline cursor-pointer"
                          >
                            Belum disetel · Atur
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  {canToggleStatus && (
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                      {OFFICER_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleStatusChange(officer, st)}
                          className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            officer.status === st
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {st === 'aktif' ? 'Aktif' : st === 'sibuk' ? 'Sibuk' : 'Offline'}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <a
                      href={testWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Tes WhatsApp
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                    {officer.teamsUrl ? (
                      <a
                        href={officer.teamsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Teams
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Officer Modal (Admin only) */}
      {modalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {form.id ? 'Ubah Petugas CSO & Hak Akses' : 'Tambah Petugas CSO Baru'}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Sari Wulandari"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">No. WhatsApp Resmi</label>
                  <input
                    type="tel"
                    required
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    placeholder="081298001101"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan / Peran</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP (Opsional)</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.nip}
                    onChange={(e) => setForm({ ...form, nip: e.target.value })}
                    placeholder="1992..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Spesialisasi Layanan</label>
                  <select
                    value={form.specialty}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value as OfficerSpecialty })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {OFFICER_SPECIALTIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status Ketersediaan</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as OfficerStatus })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {OFFICER_STATUSES.map((st) => (
                      <option key={st} value={st}>{OFFICER_STATUS_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Jadwal Jaga / Shift</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={form.shift}
                  onChange={(e) => setForm({ ...form, shift: e.target.value })}
                  placeholder="Senin–Jumat · 08.00–16.00"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Link Konsultasi Microsoft Teams (Opsional)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={form.teamsUrl}
                  onChange={(e) => setForm({ ...form, teamsUrl: e.target.value })}
                  placeholder="https://teams.microsoft.com/l/chat/0/0?users=..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Tautan meeting atau obrolan Microsoft Teams resmi petugas untuk konsultasi daring satuan kerja.
                </p>
              </div>

              {/* Credentials & Granular Permissions */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Akun Login & Hak Akses CSO
                    </h4>
                    <p className="text-xs text-slate-500">
                      Berikan username dan password agar petugas dapat masuk melalui pintu login yang sama.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username Login CSO
                    </label>
                    <input
                      type="text"
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      placeholder="contoh: sari.cso"
                      autoComplete="off"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {form.hasExistingPassword ? 'Password Baru (Opsional)' : 'Password Login Awal'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        placeholder={
                          form.hasExistingPassword
                            ? 'Kosongkan jika tidak diganti'
                            : 'Minimal 6 karakter'
                        }
                        autoComplete="new-password"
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

                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={form.accountActive}
                    onChange={(e) => setForm({ ...form, accountActive: e.target.checked })}
                    className="w-4 h-4 accent-[#1E3A5F] rounded"
                  />
                  Aktifkan akses login untuk petugas CSO ini
                </label>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-800">
                    Hak Akses yang Diberikan Admin
                  </p>
                  {CSO_PERMISSION_LABELS.map((perm) => (
                    <label
                      key={perm.key}
                      className="flex items-start gap-2.5 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={form.permissions[perm.key]}
                        onChange={() => togglePermission(perm.key)}
                        className="w-4 h-4 accent-[#1E3A5F] rounded mt-0.5 shrink-0"
                      />
                      <span className="text-xs">
                        <span className="font-semibold text-slate-900 block">{perm.label}</span>
                        <span className="text-slate-500">{perm.desc}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Pilih Avatar Profil (Opsional)
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, avatarUrl: '' })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      !form.avatarUrl ? 'border-[#1E3A5F] bg-slate-100 text-slate-900' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Inisial
                  </button>
                  {CSO_AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setForm({ ...form, avatarUrl: preset.url })}
                      className={`p-1 rounded-full border-2 cursor-pointer ${
                        form.avatarUrl === preset.url ? 'border-[#1E3A5F]' : 'border-transparent'
                      }`}
                      title={`Gunakan foto ${preset.label}`}
                    >
                      <Avatar name={preset.label} src={preset.url} size="md" />
                    </button>
                  ))}
                </div>
              </div>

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
                  {saving ? 'Menyimpan...' : 'Simpan Petugas & Akses'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
