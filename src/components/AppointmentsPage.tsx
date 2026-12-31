import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TIME_SLOTS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_SHORT,
  type AppointmentStatus,
  type AuthUser,
  type ConsultationAppointment,
  type CsoOfficer,
  type Satker,
  type ServiceCategory,
} from '../types/crm';
import {
  ApiError,
  createAppointmentApi,
  deleteAppointmentApi,
  updateAppointmentApi,
} from '../lib/apiClient';
import {
  buildWhatsappUrl,
  formatDateId,
  formatWhatsappDisplay,
  getTodayIsoDate,
} from '../lib/validation';

interface AppointmentsPageProps {
  user: AuthUser;
  appointments: ConsultationAppointment[];
  officers: CsoOfficer[];
  satkers: Satker[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const STATUS_INK: Record<AppointmentStatus, string> = {
  menunggu: 'text-amber-700',
  terkonfirmasi: 'text-emerald-700',
  dijadwal_ulang: 'text-sky-700',
  selesai: 'text-slate-600',
  dibatalkan: 'text-red-700',
};

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  menunggu: 'bg-amber-50 text-amber-800 border-amber-200',
  terkonfirmasi: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  dijadwal_ulang: 'bg-sky-50 text-sky-800 border-sky-200',
  selesai: 'bg-slate-100 text-slate-700 border-slate-200',
  dibatalkan: 'bg-red-50 text-red-700 border-red-200',
};

export function AppointmentsPage({
  user,
  appointments,
  officers,
  satkers,
  onRefresh,
  onNotify,
}: AppointmentsPageProps) {
  const isAdmin = user.role === 'admin';
  const isMonitoring = user.role === 'monitoring';
  const canEdit = isAdmin || user.role === 'cso';

  const [statusFilter, setStatusFilter] = useState<'semua' | AppointmentStatus>('semua');
  const [sectionFilter, setSectionFilter] = useState<'semua' | ServiceCategory>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [editTarget, setEditTarget] = useState<ConsultationAppointment | null>(null);
  const [editStatus, setEditStatus] = useState<AppointmentStatus>('terkonfirmasi');
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState<string>(APPOINTMENT_TIME_SLOTS[0]);
  const [editLocation, setEditLocation] = useState('Ruang Layanan CSO KPPN Garut');
  const [editOfficerId, setEditOfficerId] = useState('');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const approvedSatkers = useMemo(
    () => satkers.filter((s) => s.approvalStatus === 'approved'),
    [satkers]
  );
  const [newSatkerId, setNewSatkerId] = useState('');
  const [newCategory, setNewCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [newOfficerId, setNewOfficerId] = useState('');
  const [newDate, setNewDate] = useState(() => getTodayIsoDate());
  const [newSlot, setNewSlot] = useState<string>(APPOINTMENT_TIME_SLOTS[1]);
  const [newLocation, setNewLocation] = useState('Ruang Layanan CSO KPPN Garut');
  const [newTopic, setNewTopic] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'semua' && a.status !== statusFilter) return false;
      if (sectionFilter !== 'semua' && a.category !== sectionFilter) return false;
      if (!q) return true;
      return (
        a.appointmentCode.toLowerCase().includes(q) ||
        a.satkerName.toLowerCase().includes(q) ||
        a.satkerCode.toLowerCase().includes(q) ||
        a.picName.toLowerCase().includes(q) ||
        a.topic.toLowerCase().includes(q) ||
        a.csoName.toLowerCase().includes(q)
      );
    });
  }, [appointments, statusFilter, sectionFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      total: appointments.length,
      menunggu: appointments.filter((a) => a.status === 'menunggu').length,
      terkonfirmasi: appointments.filter((a) => a.status === 'terkonfirmasi').length,
      dijadwalUlang: appointments.filter((a) => a.status === 'dijadwal_ulang').length,
      selesai: appointments.filter((a) => a.status === 'selesai').length,
    };
  }, [appointments]);

  const openManage = (apt: ConsultationAppointment) => {
    setEditTarget(apt);
    setEditStatus(apt.status === 'menunggu' ? 'terkonfirmasi' : apt.status);
    setEditDate(apt.preferredDate);
    setEditSlot(apt.timeSlot);
    setEditLocation(apt.location || 'Ruang Layanan CSO KPPN Garut');
    setEditOfficerId(apt.csoId);
    setEditNote(apt.officerNote || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !canEdit) return;
    setSaving(true);
    try {
      await updateAppointmentApi(editTarget.id, {
        status: editStatus,
        preferredDate: editDate,
        timeSlot: editSlot,
        location: editLocation.trim() || 'Ruang Layanan CSO KPPN Garut',
        csoId: editOfficerId || editTarget.csoId,
        officerNote: editNote.trim(),
      });
      await onRefresh();
      setEditTarget(null);
      onNotify(
        `Agenda ${editTarget.appointmentCode} diperbarui (${APPOINTMENT_STATUS_LABELS[editStatus]}).`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal memperbarui agenda temu janji.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (apt: ConsultationAppointment, status: AppointmentStatus) => {
    if (!canEdit) return;
    try {
      await updateAppointmentApi(apt.id, { status });
      await onRefresh();
      onNotify(
        `Status ${apt.appointmentCode} diubah ke ${APPOINTMENT_STATUS_LABELS[status]}.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal memperbarui status agenda.',
        'error'
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSatkerId = newSatkerId || approvedSatkers[0]?.id;
    if (!targetSatkerId) {
      onNotify('Belum ada satuan kerja yang disetujui.', 'error');
      return;
    }
    if (newTopic.trim().length < 3) {
      onNotify('Topik konsultasi tatap muka minimal 3 karakter.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await createAppointmentApi({
        satkerId: targetSatkerId,
        csoId: newOfficerId || undefined,
        category: newCategory,
        topic: newTopic.trim(),
        notes: newNotes.trim(),
        preferredDate: newDate,
        timeSlot: newSlot,
        location: newLocation.trim() || 'Ruang Layanan CSO KPPN Garut',
      });
      await onRefresh();
      setCreateOpen(false);
      setNewTopic('');
      setNewNotes('');
      onNotify(`Agenda temu janji ${res.appointment.appointmentCode} berhasil dijadwalkan.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal membuat agenda temu janji.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (apt: ConsultationAppointment) => {
    if (!isAdmin) return;
    try {
      await deleteAppointmentApi(apt.id);
      await onRefresh();
      setConfirmDeleteId(null);
      onNotify(`Agenda ${apt.appointmentCode} dihapus.`, 'info');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal menghapus agenda temu janji.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Agenda Temu Janji Konsultasi Langsung (Tatap Muka)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {isMonitoring
              ? 'Pantauan baca-saja jadwal kunjungan konsultasi satuan kerja di KPPN Garut.'
              : 'Kelola permintaan jadwal kunjungan langsung satuan kerja ke Ruang Layanan CSO KPPN Garut.'}
          </p>
        </div>
        {canEdit && approvedSatkers.length > 0 && officers.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setNewSatkerId(approvedSatkers[0]?.id || '');
              setNewDate(getTodayIsoDate());
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Catat Temu Janji
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Konfirmasi</p>
          <p className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-1.5">
            {counts.menunggu}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Terkonfirmasi</p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1.5">
            {counts.terkonfirmasi}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Dijadwal Ulang</p>
          <p className="font-mono text-2xl font-semibold text-sky-700 tabular-nums mt-1.5">
            {counts.dijadwalUlang}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Selesai Dilayani</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {counts.selesai}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari kode temu janji, satker, topik, atau CSO..."
          className="w-full md:w-80 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'semua' | AppointmentStatus)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
          >
            <option value="semua">Semua Status</option>
            {APPOINTMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {APPOINTMENT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value as 'semua' | ServiceCategory)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
          >
            <option value="semua">Semua Seksi / Bidang</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Appointments List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <CalendarClock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Belum Ada Agenda Temu Janji
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Permintaan konsultasi tatap muka dari Portal Satker atau jadwal yang dicatat petugas akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((apt) => {
            const waUrl = buildWhatsappUrl(
              apt.picWhatsapp,
              `Yth. Bapak/Ibu ${apt.picName} (${apt.satkerName}), terkait agenda temu janji ${apt.appointmentCode} (${formatDateId(apt.preferredDate)}, ${apt.timeSlot}) di ${apt.location}. Status saat ini: ${APPOINTMENT_STATUS_LABELS[apt.status]}.`
            );
            return (
              <div
                key={apt.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#1E3A5F] tabular-nums">
                      {apt.appointmentCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 font-medium rounded-md border ${STATUS_BADGE[apt.status]}`}
                    >
                      {APPOINTMENT_STATUS_LABELS[apt.status]}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 font-medium">
                      {SERVICE_CATEGORY_SHORT[apt.category] || apt.category}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {apt.topic}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {apt.satkerName} ({apt.satkerCode}) · PIC <strong>{apt.picName}</strong> (
                      <span className="font-mono tabular-nums">
                        {formatWhatsappDisplay(apt.picWhatsapp)}
                      </span>
                      ) · CSO <strong>{apt.csoName}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                      <CalendarClock className="w-3.5 h-3.5 text-[#1E3A5F]" />
                      {formatDateId(apt.preferredDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {apt.timeSlot}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {apt.location}
                    </span>
                  </div>

                  {apt.notes && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                      Catatan Satker: {apt.notes}
                    </p>
                  )}
                  {apt.officerNote && (
                    <p className={`text-xs font-medium px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 ${STATUS_INK[apt.status]}`}>
                      Catatan Petugas: {apt.officerNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isMonitoring && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WA PIC
                    </a>
                  )}

                  {canEdit && apt.status === 'menunggu' && (
                    <button
                      type="button"
                      onClick={() => void handleQuickStatus(apt, 'terkonfirmasi')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Konfirmasi
                    </button>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openManage(apt)}
                      className="px-3 py-2 text-xs font-medium text-[#1E3A5F] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                    >
                      Atur Jadwal
                    </button>
                  )}

                  {isAdmin && (
                    confirmDeleteId === apt.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(apt)}
                        className="px-2.5 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg cursor-pointer"
                      >
                        Hapus?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(apt.id)}
                        aria-label={`Hapus ${apt.appointmentCode}`}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Manage / Reschedule Modal */}
      {editTarget && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-mono font-semibold text-[#1E3A5F]">
                  {editTarget.appointmentCode}
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Atur Status & Jadwal Temu Janji
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status Agenda</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as AppointmentStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {APPOINTMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {APPOINTMENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Petugas CSO</label>
                  <select
                    value={editOfficerId}
                    onChange={(e) => setEditOfficerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sesi Waktu</label>
                  <select
                    value={editSlot}
                    onChange={(e) => setEditSlot(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {APPOINTMENT_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ruangan / Lokasi Pertemuan
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan Konfirmasi Petugas (Terlihat oleh Satker)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Contoh: Mohon membawa surat tugas dan arsip SPM terkait."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Appointment Modal (Admin/CSO) */}
      {createOpen && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Catat Agenda Temu Janji Kantor
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Satuan Kerja</label>
                <select
                  value={newSatkerId}
                  onChange={(e) => setNewSatkerId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  {approvedSatkers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Seksi / Bidang</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ServiceCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Petugas CSO</label>
                  <select
                    value={newOfficerId}
                    onChange={(e) => setNewOfficerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    <option value="">Otomatis sesuai seksi</option>
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Kunjungan</label>
                  <input
                    type="date"
                    required
                    min={getTodayIsoDate()}
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sesi Waktu</label>
                  <select
                    value={newSlot}
                    onChange={(e) => setNewSlot(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {APPOINTMENT_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lokasi / Ruangan</label>
                <input
                  type="text"
                  maxLength={140}
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topik Konsultasi</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Contoh: Pembahasan rekonsiliasi LK semesteran"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catatan (Opsional)</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Detail dokumen atau jumlah perwakilan satker..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
