import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  ExternalLink,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Video,
  X,
} from 'lucide-react';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TIME_SLOTS,
  OFFICER_STATUS_LABELS,
  SERVICE_CATEGORIES,
  STATUS_LABELS,
  type AppointmentStatus,
  type AuthUser,
  type ChatMessage,
  type ConsultationAppointment,
  type ConsultationTicket,
  type CsoOfficer,
  type Satker,
  type ServiceCategory,
  type TicketStatus,
} from '../types/crm';
import {
  ApiError,
  createAppointmentApi,
  createTicketApi,
  fetchTicketMessagesApi,
  logWaRedirectApi,
  sendTicketMessageApi,
  updateAppointmentApi,
} from '../lib/apiClient';
import {
  buildSatkerToCsoMessage,
  buildWhatsappUrl,
  formatDateId,
  formatRelativeTimeId,
  formatTimestampId,
  formatWhatsappDisplay,
  getTodayIsoDate,
} from '../lib/validation';
import { Avatar } from './Avatar';
import { IntressLockup, KPPN_GARUT_BACKDROP_SRC } from './BrandMark';

type SatkerTab = 'beranda' | 'tiket' | 'janji' | 'cso';

interface SatkerPortalProps {
  user: AuthUser;
  canSwitchToAdmin: boolean;
  satkers: Satker[];
  officers: CsoOfficer[];
  tickets: ConsultationTicket[];
  appointments: ConsultationAppointment[];
  onRefresh: () => Promise<void>;
  onSwitchToAdmin: () => void;
  onSignOut: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const STATUS_INK: Record<TicketStatus, string> = {
  menunggu: 'text-amber-700',
  diproses: 'text-sky-700',
  eskalasi: 'text-red-700',
  selesai: 'text-emerald-700',
};

const APT_STATUS_BADGE: Record<AppointmentStatus, string> = {
  menunggu: 'bg-amber-50 text-amber-800 border-amber-200',
  terkonfirmasi: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  dijadwal_ulang: 'bg-sky-50 text-sky-800 border-sky-200',
  selesai: 'bg-slate-100 text-slate-700 border-slate-200',
  dibatalkan: 'bg-red-50 text-red-700 border-red-200',
};

const OFFICER_STATUS_INK: Record<string, string> = {
  aktif: 'text-emerald-700',
  sibuk: 'text-amber-700',
  offline: 'text-slate-500',
};

export function SatkerPortal({
  user,
  canSwitchToAdmin,
  satkers,
  officers,
  tickets,
  appointments,
  onRefresh,
  onSwitchToAdmin,
  onSignOut,
  onNotify,
}: SatkerPortalProps) {
  const [tab, setTab] = useState<SatkerTab>('beranda');
  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [csoFilterCat, setCsoFilterCat] = useState<'semua' | ServiceCategory>('semua');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const approvedSatkers = useMemo(
    () => satkers.filter((s) => s.approvalStatus === 'approved'),
    [satkers]
  );
  const primarySatker =
    approvedSatkers.find((s) => s.id === user.satkerId) || approvedSatkers[0] || null;

  // Modal Konsultasi Baru
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [formSatkerId, setFormSatkerId] = useState('');
  const [formCategory, setFormCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [formOfficerId, setFormOfficerId] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdHandoff, setCreatedHandoff] = useState<{
    id: string;
    code: string;
    waUrl: string;
    officer: CsoOfficer;
  } | null>(null);

  // Modal Temu Janji Kantor
  const [aptModalOpen, setAptModalOpen] = useState(false);
  const [aptCategory, setAptCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [aptOfficerId, setAptOfficerId] = useState('');
  const [aptDate, setAptDate] = useState(() => getTodayIsoDate());
  const [aptSlot, setAptSlot] = useState<string>(APPOINTMENT_TIME_SLOTS[1]);
  const [aptTopic, setAptTopic] = useState('');
  const [aptNotes, setAptNotes] = useState('');
  const [aptSubmitting, setAptSubmitting] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);

  const activeTicket = useMemo(() => {
    if (selectedTicketId) {
      const found = tickets.find((t) => t.id === selectedTicketId);
      if (found) return found;
    }
    return tickets[0] || null;
  }, [selectedTicketId, tickets]);

  const loadMessages = useCallback(async (ticketId: string) => {
    setLoadingMsgs(true);
    try {
      const res = await fetchTicketMessagesApi(ticketId);
      setMessages(res.messages);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal memuat riwayat percakapan.',
        'error'
      );
    } finally {
      setLoadingMsgs(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (tab !== 'tiket' || !activeTicket) {
      setMessages([]);
      return;
    }
    void loadMessages(activeTicket.id);
  }, [tab, activeTicket?.id, loadMessages]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const recommendedOfficer = useMemo(() => {
    return (
      officers.find((o) => o.status === 'aktif' && o.specialty === activeCategory) ||
      officers.find((o) => o.status === 'aktif' && o.specialty === 'Semua Konsultasi') ||
      officers.find((o) => o.status === 'aktif') ||
      officers[0] ||
      null
    );
  }, [officers, activeCategory]);

  const stats = useMemo(() => {
    const aktif = tickets.filter((t) => t.status !== 'selesai').length;
    const selesai = tickets.filter((t) => t.status === 'selesai').length;
    const waTotal = tickets.reduce((s, t) => s + (t.waRedirectCount || 0), 0);
    return { aktif, selesai, waTotal };
  }, [tickets]);

  const filteredOfficers = useMemo(() => {
    if (csoFilterCat === 'semua') return officers;
    return officers.filter(
      (o) => o.specialty === csoFilterCat || o.specialty === 'Semua Konsultasi'
    );
  }, [officers, csoFilterCat]);

  const openConsultationModal = (presetCategory?: ServiceCategory, presetOfficerId?: string) => {
    if (presetCategory) setFormCategory(presetCategory);
    if (presetOfficerId) setFormOfficerId(presetOfficerId);
    setFormSatkerId(primarySatker?.id || '');
    setCreatedHandoff(null);
    setNewModalOpen(true);
  };

  const openAppointmentModal = (presetCategory?: ServiceCategory, presetOfficerId?: string) => {
    if (presetCategory) setAptCategory(presetCategory);
    if (presetOfficerId) setAptOfficerId(presetOfficerId);
    setAptDate(getTodayIsoDate());
    setAptModalOpen(true);
  };

  const handleSubmitAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (canSwitchToAdmin) {
      onNotify('Mode pratinjau Admin: pengajuan temu janji hanya aktif untuk akun Satker.', 'info');
      return;
    }
    if (aptTopic.trim().length < 3) {
      onNotify('Topik konsultasi tatap muka minimal 3 karakter.', 'error');
      return;
    }
    setAptSubmitting(true);
    try {
      const res = await createAppointmentApi({
        satkerId: primarySatker?.id,
        csoId: aptOfficerId || undefined,
        category: aptCategory,
        topic: aptTopic.trim(),
        notes: aptNotes.trim(),
        preferredDate: aptDate,
        timeSlot: aptSlot,
        location: 'Ruang Layanan CSO KPPN Garut',
      });
      await onRefresh();
      setAptModalOpen(false);
      setAptTopic('');
      setAptNotes('');
      setTab('janji');
      onNotify(
        `Agenda temu janji ${res.appointment.appointmentCode} diajukan. Menunggu konfirmasi petugas.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal mengajukan jadwal temu janji.',
        'error'
      );
    } finally {
      setAptSubmitting(false);
    }
  };

  const handleCancelAppointment = async (apt: ConsultationAppointment) => {
    if (canSwitchToAdmin) return;
    try {
      await updateAppointmentApi(apt.id, { status: 'dibatalkan' });
      await onRefresh();
      onNotify(`Agenda ${apt.appointmentCode} dibatalkan.`, 'info');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal membatalkan agenda.', 'error');
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (canSwitchToAdmin) {
      onNotify('Mode pratinjau Admin: pengajuan tiket hanya aktif untuk akun Satker.', 'info');
      return;
    }
    const targetOfficer =
      officers.find((o) => o.id === formOfficerId) ||
      officers.find((o) => o.status === 'aktif' && o.specialty === formCategory) ||
      officers.find((o) => o.status === 'aktif' && o.specialty === 'Semua Konsultasi') ||
      officers[0] ||
      null;

    if (!targetOfficer) {
      onNotify('Belum ada petugas CSO yang tersedia saat ini.', 'error');
      return;
    }

    const targetSatker =
      approvedSatkers.find((s) => s.id === (formSatkerId || primarySatker?.id)) || primarySatker;
    if (!targetSatker) {
      onNotify('Data satuan kerja belum siap atau belum disetujui Admin.', 'error');
      return;
    }

    if (formSubject.trim().length < 3 || formDesc.trim().length < 5) {
      onNotify('Perihal minimal 3 karakter dan pertanyaan minimal 5 karakter.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createTicketApi({
        satkerId: targetSatker.id,
        csoId: targetOfficer.id,
        subject: formSubject.trim(),
        description: formDesc.trim(),
        category: formCategory,
        priority: 'normal',
        channel: 'portal_satker',
        initialWaRedirect: false,
      });
      await onRefresh();

      const waUrl = buildWhatsappUrl(
        targetOfficer.whatsapp,
        buildSatkerToCsoMessage({
          ticketCode: res.ticket.ticketCode,
          satkerCode: targetSatker.code,
          satkerName: targetSatker.name,
          picName: targetSatker.picName,
          csoName: targetOfficer.name,
          category: formCategory,
          subject: formSubject.trim(),
          messageBody: formDesc.trim(),
        })
      );

      setCreatedHandoff({
        id: res.ticket.id,
        code: res.ticket.ticketCode,
        waUrl,
        officer: targetOfficer,
      });
      setFormSubject('');
      setFormDesc('');
      onNotify(`Tiket ${res.ticket.ticketCode} berhasil diajukan.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal mengirim permintaan konsultasi.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (viaWhatsapp: boolean) => {
    if (!activeTicket || !replyText.trim() || sending) return;
    setSending(true);
    try {
      await sendTicketMessageApi(activeTicket.id, {
        senderType: 'satker',
        text: replyText.trim(),
        viaWhatsapp,
      });
      setReplyText('');
      await Promise.all([loadMessages(activeTicket.id), onRefresh()]);
      onNotify(
        viaWhatsapp
          ? 'Pesan dicatat dan siap dilanjutkan di WhatsApp CSO.'
          : 'Pesan balasan berhasil dikirim ke petugas CSO.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mengirim pesan.', 'error');
    } finally {
      setSending(false);
    }
  };

  const activeTicketWaUrl = useMemo(() => {
    if (!activeTicket) return '#';
    return buildWhatsappUrl(
      activeTicket.csoWhatsapp,
      buildSatkerToCsoMessage({
        ticketCode: activeTicket.ticketCode,
        satkerCode: activeTicket.satkerCode,
        satkerName: activeTicket.satkerName,
        picName: activeTicket.picName,
        csoName: activeTicket.csoName,
        category: activeTicket.category,
        subject: activeTicket.subject,
        messageBody: replyText,
      })
    );
  }, [activeTicket, replyText]);

  const activeTicketOfficer = useMemo(() => {
    if (!activeTicket) return null;
    return officers.find((o) => o.id === activeTicket.csoId) || null;
  }, [activeTicket, officers]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setTab('beranda')}
          className="font-display text-lg font-bold tracking-tight text-[#12453B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          SawalaCSO
        </button>

        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium overflow-x-auto" aria-label="Navigasi Portal Satker">
          <button
            type="button"
            onClick={() => setTab('beranda')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
              tab === 'beranda'
                ? 'text-[#12453B] border-b-2 border-[#12453B]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Beranda
          </button>
          <button
            type="button"
            onClick={() => setTab('tiket')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
              tab === 'tiket'
                ? 'text-[#12453B] border-b-2 border-[#12453B]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tiket Saya
          </button>
          <button
            type="button"
            onClick={() => setTab('janji')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
              tab === 'janji'
                ? 'text-[#12453B] border-b-2 border-[#12453B]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Temu Janji{appointments.length > 0 ? ` (${appointments.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('cso')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
              tab === 'cso'
                ? 'text-[#12453B] border-b-2 border-[#12453B]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Petugas CSO
          </button>
        </nav>

        <button
          type="button"
          onClick={() => openConsultationModal(activeCategory)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Konsultasi Baru
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Account Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={user.displayName || user.username} src={user.avatarUrl} size="sm" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                Portal Satuan Kerja
                {primarySatker ? ` · ${primarySatker.code}` : ''}
              </p>
              <p className="text-sm font-semibold text-slate-900 truncate">
                {primarySatker?.name || user.satkerName || user.displayName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Segarkan
            </button>
            {canSwitchToAdmin && (
              <button
                type="button"
                onClick={onSwitchToAdmin}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A5F] hover:underline cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali ke Admin CRM
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>

        {/* If no CSO officers exist yet */}
        {officers.length === 0 ? (
          <div className="max-w-xl mx-auto py-12 text-center bg-white border border-slate-200 rounded-xl p-8">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
              Petugas CSO Belum Tersedia
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Admin belum mendaftarkan petugas CSO dan nomor WhatsApp tujuan konsultasi. Silakan periksa kembali beberapa saat lagi.
            </p>
            {canSwitchToAdmin && (
              <button
                type="button"
                onClick={onSwitchToAdmin}
                className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
              >
                Atur di Admin CRM
              </button>
            )}
          </div>
        ) : (
          <>
            {/* TAB 1: BERANDA */}
            {tab === 'beranda' && (
              <div className="space-y-8">
                <section className="grid lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 relative overflow-hidden bg-[#102A4C] text-white rounded-xl p-7 sm:p-9 flex flex-col justify-between">
                    <img
                      src={KPPN_GARUT_BACKDROP_SRC}
                      alt="Gedung KPPN Garut"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover object-center opacity-50 pointer-events-none"
                    />
                    <div className="absolute inset-0 bg-gradient-to-br from-[#07182E]/90 via-[#0D2849]/76 to-[#0F3C33]/82 pointer-events-none" />

                    <div className="relative z-10">
                      <div className="mb-6">
                        <IntressLockup tone="light" compact />
                      </div>
                      <p className="text-xs font-medium text-[#F5D072] mb-2">
                        Wilujeng Sumping di KPPN Garut
                      </p>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold leading-snug text-balance mb-3">
                        Wilujeng sumping, {user.displayName}
                      </h1>
                      <p className="text-sm text-slate-200/90 leading-relaxed max-w-lg">
                        Pilih layanan konsultasi untuk terhubung melalui WhatsApp, Microsoft Teams daring, atau jadwalkan temu janji tatap muka langsung di KPPN Garut.
                      </p>
                    </div>

                    <div className="relative z-10 mt-7 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openConsultationModal(activeCategory, recommendedOfficer?.id)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#102A4C] bg-[#E5B23A] hover:bg-[#D9A42C] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        Ajukan Tiket Konsultasi
                      </button>
                      <button
                        type="button"
                        onClick={() => openAppointmentModal(activeCategory, recommendedOfficer?.id)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CalendarClock className="w-4 h-4" />
                        Temu Janji Kantor
                      </button>
                    </div>
                  </div>

                  {/* Quick Match CSO WhatsApp Card */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
                    <div>
                      <label
                        htmlFor="quick-bidang"
                        className="block text-xs font-medium text-slate-500 mb-2"
                      >
                        Rekomendasi Cepat Berdasarkan Bidang
                      </label>
                      <select
                        id="quick-bidang"
                        value={activeCategory}
                        onChange={(e) => setActiveCategory(e.target.value as ServiceCategory)}
                        className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      >
                        {SERVICE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>

                      {recommendedOfficer && (
                        <div className="mt-5 flex items-center gap-3.5">
                          <Avatar
                            name={recommendedOfficer.name}
                            src={recommendedOfficer.avatarUrl}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <p className="font-display text-base font-bold text-slate-900 truncate">
                              {recommendedOfficer.name}
                            </p>
                            <p className="text-xs text-slate-600 truncate">
                              {recommendedOfficer.roleTitle}
                            </p>
                            <p className={`text-xs font-medium mt-0.5 ${OFFICER_STATUS_INK[recommendedOfficer.status]}`}>
                              {OFFICER_STATUS_LABELS[recommendedOfficer.status]} · {recommendedOfficer.shift}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {recommendedOfficer && (
                      <div className="space-y-2 pt-4 border-t border-slate-100">
                        <a
                          href={buildWhatsappUrl(
                            recommendedOfficer.whatsapp,
                            `Halo ${recommendedOfficer.name} (Petugas CSO), saya ${primarySatker?.picName || user.displayName} dari ${primarySatker?.name || 'Satuan Kerja'} ingin berkonsultasi mengenai bidang ${activeCategory}.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Chat WhatsApp {recommendedOfficer.name.split(' ')[0]}
                          <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                        </a>
                        {recommendedOfficer.teamsUrl && (
                          <a
                            href={recommendedOfficer.teamsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Konsultasi Online via Teams
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </a>
                        )}
                        <p className="text-xs font-mono text-slate-500 text-center tabular-nums">
                          {formatWhatsappDisplay(recommendedOfficer.whatsapp)}
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                {/* Personal Metric Row */}
                <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                  <div className="p-5">
                    <p className="text-xs font-medium text-slate-500">Tiket Sedang Diproses</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
                      {stats.aktif}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-medium text-slate-500">Konsultasi Selesai</p>
                    <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1.5">
                      {stats.selesai}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-medium text-slate-500">Terhubung ke WhatsApp</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
                      {stats.waTotal}x
                    </p>
                  </div>
                </section>

                {/* Available CSO Officers Row */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Petugas CSO Siap Membantu
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Hubungi langsung petugas sesuai bidang konsultasi satuan kerja Anda
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('cso')}
                      className="text-xs font-semibold text-[#12453B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Lihat Semua
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {officers.slice(0, 3).map((officer) => {
                      const presetCat =
                        officer.specialty === 'Semua Konsultasi' ? activeCategory : officer.specialty;
                      const waUrl = buildWhatsappUrl(
                        officer.whatsapp,
                        officer.specialty === 'Semua Konsultasi'
                          ? `Halo ${officer.name}, saya ingin berkonsultasi mengenai layanan KPPN Garut untuk satuan kerja ${primarySatker?.name || ''}.`
                          : `Halo ${officer.name}, saya ingin berkonsultasi bidang ${officer.specialty} untuk satuan kerja ${primarySatker?.name || ''}.`
                      );
                      return (
                        <div
                          key={officer.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <Avatar name={officer.name} src={officer.avatarUrl} size="lg" />
                            <div className="min-w-0">
                              <p className="font-display text-sm font-bold text-slate-900 truncate">
                                {officer.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate">{officer.specialty}</p>
                              <p className={`text-xs font-medium mt-0.5 ${OFFICER_STATUS_INK[officer.status]}`}>
                                {OFFICER_STATUS_LABELS[officer.status]}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                            {officer.teamsUrl && (
                              <a
                                href={officer.teamsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                              >
                                <Video className="w-3.5 h-3.5" />
                                Teams
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openAppointmentModal(presetCat, officer.id)}
                              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Janji Temu
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Recent Tickets List */}
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Riwayat Konsultasi Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('tiket')}
                      className="text-xs font-semibold text-[#12453B] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Buka Semua Tiket
                    </button>
                  </div>
                  {tickets.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      Belum ada tiket konsultasi yang Anda ajukan.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {tickets.slice(0, 4).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSelectedTicketId(t.id);
                            setTab('tiket');
                          }}
                          className="w-full px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
                              <span className="font-mono font-medium text-slate-700 tabular-nums">
                                {t.ticketCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{t.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>CSO {t.csoName}</span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 truncate">{t.subject}</p>
                          </div>
                          <div className="flex items-center gap-3 text-xs shrink-0">
                            <span className={`font-semibold ${STATUS_INK[t.status]}`}>
                              {STATUS_LABELS[t.status]}
                            </span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {formatRelativeTimeId(t.updatedAt)}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 2: TIKET SAYA */}
            {tab === 'tiket' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col max-h-[380px] lg:max-h-[660px]">
                  <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      Daftar Tiket ({tickets.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => openConsultationModal()}
                      className="text-xs font-semibold text-[#12453B] hover:underline cursor-pointer"
                    >
                      + Baru
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {tickets.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Belum ada tiket konsultasi.
                      </div>
                    ) : (
                      tickets.map((t) => {
                        const selected = activeTicket?.id === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTicketId(t.id)}
                            className={`w-full text-left p-4 transition-colors cursor-pointer ${
                              selected ? 'bg-slate-100' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                              <span className="font-mono font-medium text-slate-700 tabular-nums">
                                {t.ticketCode}
                              </span>
                              <span className={`font-medium ${STATUS_INK[t.status]}`}>
                                {STATUS_LABELS[t.status]}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                              {t.subject}
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                              CSO {t.csoName} · {formatRelativeTimeId(t.updatedAt)}
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="lg:col-span-8 flex flex-col max-h-[660px]">
                  {!activeTicket ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                      <MessageCircle className="w-9 h-9 text-slate-300 mb-2" />
                      <p className="text-sm text-slate-500">Pilih tiket untuk melihat riwayat balasan CSO.</p>
                    </div>
                  ) : (
                    <>
                      <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs text-slate-500 mb-1">
                            <span className="font-mono font-semibold text-[#12453B] tabular-nums">
                              {activeTicket.ticketCode}
                            </span>{' '}
                            · {activeTicket.category} ·{' '}
                            <span className={`font-semibold ${STATUS_INK[activeTicket.status]}`}>
                              {STATUS_LABELS[activeTicket.status]}
                            </span>
                          </p>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {activeTicket.subject}
                          </h3>
                          <div className="flex items-center gap-2 mt-2 text-xs text-slate-600">
                            <Avatar
                              name={activeTicket.csoName}
                              src={activeTicketOfficer?.avatarUrl}
                              size="sm"
                            />
                            <span>
                              Ditangani oleh <strong>{activeTicket.csoName}</strong> (
                              <span className="font-mono tabular-nums">
                                {formatWhatsappDisplay(activeTicket.csoWhatsapp)}
                              </span>
                              )
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void loadMessages(activeTicket.id)}
                            aria-label="Segarkan percakapan"
                            className="p-2 text-slate-500 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          {activeTicketOfficer?.teamsUrl && (
                            <a
                              href={activeTicketOfficer.teamsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Video className="w-3.5 h-3.5" />
                              Teams Online
                              <ExternalLink className="w-3 h-3 opacity-80" />
                            </a>
                          )}
                          <a
                            href={activeTicketWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void logWaRedirectApi(activeTicket.id, `CSO ${activeTicket.csoName}`).then(
                                () => Promise.all([loadMessages(activeTicket.id), onRefresh()])
                              ).catch(() => undefined);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Lanjutkan di WA CSO
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </a>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/60">
                        {loadingMsgs ? (
                          <p className="text-xs text-slate-500 text-center py-8">Memuat pesan...</p>
                        ) : messages.length === 0 ? (
                          <p className="text-xs text-slate-500 text-center py-8">Belum ada percakapan.</p>
                        ) : (
                          messages.map((msg) => {
                            if (msg.senderType === 'sistem') {
                              return (
                                <p key={msg.id} className="text-xs text-slate-500 text-center py-1">
                                  {msg.text} · <span className="font-mono tabular-nums">{formatTimestampId(msg.createdAt)}</span>
                                </p>
                              );
                            }
                            const isSatker = msg.senderType === 'satker';
                            return (
                              <div key={msg.id} className={`flex flex-col ${isSatker ? 'items-end' : 'items-start'}`}>
                                <p className="text-xs text-slate-500 mb-1 px-1">
                                  <span className="font-medium text-slate-700">{msg.senderName}</span> ·{' '}
                                  <span className="font-mono tabular-nums">{formatTimestampId(msg.createdAt)}</span>
                                </p>
                                <div
                                  className={`max-w-[82%] px-4 py-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                                    isSatker
                                      ? 'bg-[#12453B] text-white'
                                      : 'bg-white border border-slate-200 text-slate-800'
                                  }`}
                                >
                                  {msg.text}
                                </div>
                              </div>
                            );
                          })
                        )}
                        <div ref={threadEndRef} />
                      </div>

                      <div className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                        {activeTicket.status === 'selesai' ? (
                          <p className="text-xs text-slate-600 text-center py-2">
                            Tiket ini telah ditandai <strong>Selesai</strong>. Ajukan tiket baru apabila terdapat pertanyaan lanjutan.
                          </p>
                        ) : (
                          <>
                            <textarea
                              rows={2}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Tulis pesan tambahan untuk petugas CSO..."
                              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B] resize-none"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSendReply(false)}
                                disabled={!replyText.trim() || sending}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] disabled:opacity-50 rounded-lg cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Kirim Pesan
                              </button>
                              <a
                                href={activeTicketWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  if (replyText.trim()) void handleSendReply(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Kirim & Buka WA
                              </a>
                            </div>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* TAB: AGENDA TEMU JANJI KANTOR */}
            {tab === 'janji' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Agenda Temu Janji Konsultasi Langsung
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Jadwalkan kunjungan tatap muka bersama petugas CSO di Ruang Layanan KPPN Garut
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAppointmentModal(activeCategory)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CalendarClock className="w-4 h-4" />
                    Ajukan Temu Janji Baru
                  </button>
                </div>

                {appointments.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                    <CalendarClock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                      Belum Ada Agenda Temu Janji
                    </h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto mb-5">
                      Ajukan jadwal konsultasi langsung ke KPPN Garut apabila kendala memerlukan pertemuan tatap muka.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAppointmentModal(activeCategory)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#12453B] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Buat Jadwal Temu Janji
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {appointments.map((apt) => (
                      <div
                        key={apt.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-[#12453B] tabular-nums">
                              {apt.appointmentCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 font-medium rounded-md border ${APT_STATUS_BADGE[apt.status]}`}
                            >
                              {APPOINTMENT_STATUS_LABELS[apt.status]}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600">{apt.category}</span>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {apt.topic}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                              <CalendarClock className="w-3.5 h-3.5 text-[#12453B]" />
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
                          <p className="text-xs text-slate-600">
                            Petugas CSO Tujuan: <strong>{apt.csoName}</strong>
                          </p>
                          {apt.officerNote && (
                            <p className="text-xs text-[#12453B] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                              Catatan Petugas: {apt.officerNote}
                            </p>
                          )}
                        </div>
                        {(apt.status === 'menunggu' || apt.status === 'terkonfirmasi' || apt.status === 'dijadwal_ulang') && (
                          <button
                            type="button"
                            onClick={() => void handleCancelAppointment(apt)}
                            disabled={canSwitchToAdmin}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            Batalkan
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: PETUGAS CSO */}
            {tab === 'cso' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Direktori Petugas CSO
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pilih petugas sesuai bidang layanan untuk memulai konsultasi via WhatsApp
                    </p>
                  </div>
                  <select
                    value={csoFilterCat}
                    onChange={(e) => setCsoFilterCat(e.target.value as 'semua' | ServiceCategory)}
                    className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  >
                    <option value="semua">Semua Bidang Layanan</option>
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {filteredOfficers.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    Tidak ada petugas CSO pada bidang ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredOfficers.map((officer) => {
                      const presetCat =
                        officer.specialty === 'Semua Konsultasi' ? activeCategory : officer.specialty;
                      const waUrl = buildWhatsappUrl(
                        officer.whatsapp,
                        officer.specialty === 'Semua Konsultasi'
                          ? `Halo ${officer.name} (${officer.roleTitle}), saya ${primarySatker?.picName || user.displayName} ingin berkonsultasi mengenai layanan KPPN Garut.`
                          : `Halo ${officer.name} (${officer.roleTitle}), saya ${primarySatker?.picName || user.displayName} ingin berkonsultasi mengenai ${officer.specialty}.`
                      );
                      return (
                        <div
                          key={officer.id}
                          className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                        >
                          <div className="flex items-start gap-3.5">
                            <Avatar name={officer.name} src={officer.avatarUrl} size="lg" />
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-bold text-slate-900 truncate">
                                {officer.name}
                              </h3>
                              <p className="text-xs text-slate-500 truncate">{officer.roleTitle}</p>
                              <p className={`text-xs font-medium mt-1 ${OFFICER_STATUS_INK[officer.status]}`}>
                                {OFFICER_STATUS_LABELS[officer.status]}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1.5 text-xs pt-3 border-t border-slate-100">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Spesialisasi</span>
                              <span className="font-medium text-slate-800">{officer.specialty}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Jam Layanan</span>
                              <span className="text-slate-700">{officer.shift}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">WhatsApp</span>
                              <span className="font-mono text-slate-800 tabular-nums">
                                {formatWhatsappDisplay(officer.whatsapp)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                            {officer.teamsUrl && (
                              <a
                                href={officer.teamsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                              >
                                <Video className="w-3.5 h-3.5" />
                                Teams
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openAppointmentModal(presetCat, officer.id)}
                              className="px-3 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Janji Temu
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 sm:px-8 py-4 text-center text-xs text-slate-500">
        SawalaCSO · KPPN Garut · InTress DJPb Kementerian Keuangan
      </footer>

      {/* Modal Ajukan Konsultasi Baru */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {createdHandoff ? 'Tiket Berhasil Diajukan' : 'Ajukan Konsultasi Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdHandoff ? (
              <div className="p-6 text-center space-y-5">
                <Avatar
                  name={createdHandoff.officer.name}
                  src={createdHandoff.officer.avatarUrl}
                  size="lg"
                  className="mx-auto"
                />
                <div>
                  <p className="text-xs font-medium text-emerald-700 mb-1">Nomor Tiket Resmi</p>
                  <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {createdHandoff.code}
                  </p>
                  <p className="text-sm text-slate-600 mt-2">
                    Silakan lanjutkan percakapan langsung ke WhatsApp petugas CSO{' '}
                    <strong>{createdHandoff.officer.name}</strong> atau pantau melalui menu Tiket Saya.
                  </p>
                </div>
                <div className="flex flex-col gap-2.5">
                  <a
                    href={createdHandoff.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Buka WhatsApp {createdHandoff.officer.name}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {createdHandoff.officer.teamsUrl && (
                    <a
                      href={createdHandoff.officer.teamsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg"
                    >
                      <Video className="w-4 h-4" />
                      Konsultasi Online via Microsoft Teams
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTicketId(createdHandoff.id);
                      setTab('tiket');
                      setNewModalOpen(false);
                    }}
                    className="w-full py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Lihat di Tiket Saya
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket} className="p-6 space-y-4">
                {canSwitchToAdmin && approvedSatkers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Satuan Kerja (Pratinjau Admin)
                    </label>
                    <select
                      value={formSatkerId || primarySatker?.id || ''}
                      onChange={(e) => setFormSatkerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                    >
                      {approvedSatkers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Bidang Layanan</label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as ServiceCategory)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                    >
                      {SERVICE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Petugas CSO</label>
                    <select
                      value={formOfficerId}
                      onChange={(e) => setFormOfficerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                    >
                      <option value="">Otomatis sesuai bidang</option>
                      {officers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.specialty})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Perihal</label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    placeholder="Contoh: Bantuan pengajuan revisi anggaran"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pertanyaan / Kendala</label>
                  <textarea
                    rows={3}
                    required
                    maxLength={2000}
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder="Uraikan kendala atau pertanyaan Anda secara ringkas..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B] resize-none"
                  />
                </div>

                {canSwitchToAdmin && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                    Mode pratinjau Admin — fitur tambah tiket dinonaktifkan untuk akun Admin. Tiket hanya dapat diajukan oleh akun Satker atau Petugas CSO.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || canSwitchToAdmin}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  {canSwitchToAdmin
                    ? 'Nonaktif pada Mode Pratinjau Admin'
                    : submitting
                      ? 'Mengirim Tiket...'
                      : 'Kirim & Dapatkan Link WhatsApp CSO'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Modal Ajukan Temu Janji Kantor */}
      {aptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Ajukan Agenda Temu Janji Kantor
              </h3>
              <button
                type="button"
                onClick={() => setAptModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitAppointment} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Seksi / Bidang</label>
                  <select
                    value={aptCategory}
                    onChange={(e) => setAptCategory(e.target.value as ServiceCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  >
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Petugas CSO</label>
                  <select
                    value={aptOfficerId}
                    onChange={(e) => setAptOfficerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  >
                    <option value="">Otomatis sesuai seksi</option>
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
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
                    value={aptDate}
                    onChange={(e) => setAptDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sesi Waktu (WIB)</label>
                  <select
                    value={aptSlot}
                    onChange={(e) => setAptSlot(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                  >
                    {APPOINTMENT_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>{slot}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topik / Keperluan</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={aptTopic}
                  onChange={(e) => setAptTopic(e.target.value)}
                  placeholder="Contoh: Konsultasi rekonsiliasi laporan keuangan semester I"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Tambahan (Opsional)</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={aptNotes}
                  onChange={(e) => setAptNotes(e.target.value)}
                  placeholder="Jumlah perwakilan yang hadir atau dokumen yang akan dibawa..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B] resize-none"
                />
              </div>

              <p className="text-xs text-slate-500">
                Lokasi default: <strong>Ruang Layanan CSO KPPN Garut</strong>. Konfirmasi jadwal oleh petugas akan tampil di menu Temu Janji.
              </p>

              {canSwitchToAdmin && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                  Mode pratinjau Admin — pengajuan temu janji hanya aktif untuk akun Satker.
                </p>
              )}

              <button
                type="submit"
                disabled={aptSubmitting || canSwitchToAdmin}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {aptSubmitting ? 'Mengirim Pengajuan...' : 'Ajukan Jadwal Temu Janji'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
