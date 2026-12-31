import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  UserCheck,
  Video,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type AuthUser,
  type ChatMessage,
  type ConsultationTicket,
  type CsoOfficer,
  type TicketPriority,
  type TicketStatus,
  type WaTemplate,
} from '../types/crm';
import {
  ApiError,
  fetchTicketMessagesApi,
  logWaRedirectApi,
  sendTicketMessageApi,
  updateTicketApi,
} from '../lib/apiClient';
import {
  buildCsoToSatkerMessage,
  buildSatkerToCsoMessage,
  buildWhatsappUrl,
  formatRelativeTimeId,
  formatTimestampId,
  formatWhatsappDisplay,
} from '../lib/validation';
import { Avatar } from './Avatar';

interface LiveChatPageProps {
  user: AuthUser;
  tickets: ConsultationTicket[];
  officers: CsoOfficer[];
  templates: WaTemplate[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenNewTicket: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const STATUS_FILTER_OPTIONS: Array<{ value: 'semua' | TicketStatus; label: string }> = [
  { value: 'semua', label: 'Semua' },
  { value: 'menunggu', label: 'Menunggu' },
  { value: 'diproses', label: 'Diproses' },
  { value: 'eskalasi', label: 'Eskalasi' },
  { value: 'selesai', label: 'Selesai' },
];

const STATUS_INK: Record<TicketStatus, string> = {
  menunggu: 'text-amber-700',
  diproses: 'text-sky-700',
  eskalasi: 'text-red-700',
  selesai: 'text-emerald-700',
};

export function LiveChatPage({
  user,
  tickets,
  officers,
  templates,
  selectedTicketId,
  onSelectTicket,
  onRefresh,
  onOpenNewTicket,
  onNotify,
}: LiveChatPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | TicketStatus>('semua');
  const [officerFilter, setOfficerFilter] = useState<string>('semua');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [draft, setDraft] = useState('');
  const [senderRole, setSenderRole] = useState<'cso' | 'satker' | 'sistem'>('cso');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const isAdmin = user.role === 'admin';
  const canReply = isAdmin || user.permissions.replyTickets;

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'semua' && t.status !== statusFilter) return false;
      if (officerFilter !== 'semua' && t.csoId !== officerFilter) return false;
      if (!q) return true;
      return (
        t.ticketCode.toLowerCase().includes(q) ||
        t.satkerName.toLowerCase().includes(q) ||
        t.satkerCode.toLowerCase().includes(q) ||
        t.picName.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.csoName.toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter, officerFilter]);

  const activeTicket = useMemo(() => {
    if (selectedTicketId) {
      const found = tickets.find((t) => t.id === selectedTicketId);
      if (found) return found;
    }
    return filteredTickets[0] || tickets[0] || null;
  }, [selectedTicketId, tickets, filteredTickets]);

  const activeTicketOfficer = useMemo(() => {
    if (!activeTicket) return null;
    return officers.find((o) => o.id === activeTicket.csoId) || null;
  }, [activeTicket, officers]);

  const isLocked = Boolean(activeTicket && activeTicket.status === 'selesai' && !isAdmin);

  const loadMessages = useCallback(async (ticketId: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetchTicketMessagesApi(ticketId);
      setMessages(res.messages);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal memuat riwayat percakapan.',
        'error'
      );
    } finally {
      setLoadingMessages(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (!activeTicket) {
      setMessages([]);
      return;
    }
    void loadMessages(activeTicket.id);
  }, [activeTicket?.id, loadMessages]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const csoWaUrl = useMemo(() => {
    if (!activeTicket) return '#';
    const text = buildSatkerToCsoMessage({
      ticketCode: activeTicket.ticketCode,
      satkerCode: activeTicket.satkerCode,
      satkerName: activeTicket.satkerName,
      picName: activeTicket.picName,
      csoName: activeTicket.csoName,
      category: activeTicket.category,
      subject: activeTicket.subject,
      messageBody: senderRole === 'satker' ? draft : '',
    });
    return buildWhatsappUrl(activeTicket.csoWhatsapp, text);
  }, [activeTicket, senderRole, draft]);

  const satkerWaUrl = useMemo(() => {
    if (!activeTicket) return '#';
    const text = buildCsoToSatkerMessage({
      ticketCode: activeTicket.ticketCode,
      satkerName: activeTicket.satkerName,
      picName: activeTicket.picName,
      csoName: activeTicket.csoName,
      messageBody: senderRole === 'cso' ? draft : '',
    });
    return buildWhatsappUrl(activeTicket.picWhatsapp, text);
  }, [activeTicket, senderRole, draft]);

  const handleStatusChange = async (nextStatus: TicketStatus) => {
    if (!activeTicket || isLocked || !canReply) return;
    try {
      await updateTicketApi(activeTicket.id, { status: nextStatus });
      await onRefresh();
      onNotify(
        `Status tiket ${activeTicket.ticketCode} diubah menjadi ${STATUS_LABELS[nextStatus]}.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memperbarui status tiket.', 'error');
    }
  };

  const handlePriorityChange = async (nextPriority: TicketPriority) => {
    if (!activeTicket || isLocked || !canReply) return;
    try {
      await updateTicketApi(activeTicket.id, { priority: nextPriority });
      await onRefresh();
      onNotify(`Prioritas tiket diubah menjadi ${PRIORITY_LABELS[nextPriority]}.`, 'success');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memperbarui prioritas tiket.', 'error');
    }
  };

  const handleReassign = async (officerId: string) => {
    if (!activeTicket || isLocked || !canReply) return;
    const officer = officers.find((o) => o.id === officerId);
    if (!officer || officer.id === activeTicket.csoId) return;
    try {
      await updateTicketApi(activeTicket.id, { csoId: officer.id });
      await onRefresh();
      await loadMessages(activeTicket.id);
      onNotify(`Tiket dialihkan ke petugas CSO ${officer.name}.`, 'success');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mengalihkan petugas CSO.', 'error');
    }
  };

  const handleSendMessage = async (viaWhatsapp: boolean) => {
    if (!activeTicket || !draft.trim() || sending || !canReply) return;
    setSending(true);
    try {
      await sendTicketMessageApi(activeTicket.id, {
        senderType: senderRole,
        text: draft.trim(),
        viaWhatsapp,
      });
      setDraft('');
      setShowTemplates(false);
      await Promise.all([loadMessages(activeTicket.id), onRefresh()]);
      onNotify(
        viaWhatsapp
          ? 'Pesan tersimpan di log CRM sebagai handoff WhatsApp.'
          : 'Pesan tersimpan ke riwayat konsultasi.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan pesan.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onNotify('Teks berhasil disalin.', 'info');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Tidak dapat menyalin teks otomatis.', 'error');
    }
  };

  const handleWaClickLog = async (label: string) => {
    if (!activeTicket) return;
    try {
      await logWaRedirectApi(activeTicket.id, label);
      await Promise.all([loadMessages(activeTicket.id), onRefresh()]);
    } catch {
      // Non-blocking audit log
    }
    onNotify(`Membuka WhatsApp ${label} (${activeTicket.ticketCode}).`, 'info');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[680px]">
      {/* Left Queue Pane */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col max-h-[420px] lg:max-h-[760px]">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode tiket, satker, atau PIC..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {officers.length > 0 && (isAdmin || user.permissions.viewAllTickets) && (
            <select
              value={officerFilter}
              onChange={(e) => setOfficerFilter(e.target.value)}
              aria-label="Filter petugas CSO"
              className="w-full px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            >
              <option value="semua">Semua Petugas CSO ({tickets.length})</option>
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  CSO: {o.name} ({tickets.filter((t) => t.csoId === o.id).length})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredTickets.length === 0 ? (
            <div className="p-8 text-center">
              <p className={`text-sm text-slate-500 ${isAdmin ? '' : 'mb-3'}`}>
                Tidak ada tiket yang sesuai filter.
              </p>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={onOpenNewTicket}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Tiket Baru
                </button>
              )}
            </div>
          ) : (
            filteredTickets.map((ticket) => {
              const selected = activeTicket?.id === ticket.id;
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => onSelectTicket(ticket.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    selected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      {ticket.ticketCode}
                    </span>
                    <span className="font-mono tabular-nums whitespace-nowrap">
                      {formatRelativeTimeId(ticket.updatedAt)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                    {ticket.subject}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                    {ticket.satkerName}
                  </p>
                  <div className="flex items-center gap-1.5 text-xs mt-1.5 flex-wrap">
                    <span className={`font-medium ${STATUS_INK[ticket.status]}`}>
                      {STATUS_LABELS[ticket.status]}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500 truncate">{ticket.csoName}</span>
                    {ticket.waRedirectCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-mono tabular-nums">
                          WA {ticket.waRedirectCount}x
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Live Chat & WhatsApp Routing Pane */}
      <div className="lg:col-span-8 flex flex-col max-h-[760px]">
        {!activeTicket ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
            <MessageCircle className="w-10 h-10 text-slate-300 mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
              Pilih Tiket Konsultasi
            </h3>
            <p className="text-sm text-slate-500 max-w-sm">
              Pilih salah satu tiket di daftar sebelah kiri untuk melihat riwayat percakapan dan menghubungkan langsung ke WhatsApp petugas CSO.
            </p>
          </div>
        ) : (
          <>
            {/* Conversation Header */}
            <div className="p-5 border-b border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-semibold text-[#1E3A5F] tabular-nums">
                      {activeTicket.ticketCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeTicket.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CHANNEL_LABELS[activeTicket.channel]}</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                    {activeTicket.subject}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {activeTicket.satkerName} ({activeTicket.satkerCode}) · PIC: {activeTicket.picName}{' '}
                    <span className="font-mono tabular-nums text-slate-500">
                      ({formatWhatsappDisplay(activeTicket.picWhatsapp)})
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void Promise.all([loadMessages(activeTicket.id), onRefresh()])}
                    title="Segarkan percakapan"
                    aria-label="Segarkan percakapan"
                    className="p-1.5 text-slate-500 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <select
                    value={activeTicket.status}
                    disabled={isLocked || !canReply}
                    onChange={(e) => void handleStatusChange(e.target.value as TicketStatus)}
                    aria-label="Ubah status tiket"
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] disabled:opacity-60"
                  >
                    {TICKET_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        Status: {STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={activeTicket.priority}
                    disabled={isLocked || !canReply}
                    onChange={(e) => void handlePriorityChange(e.target.value as TicketPriority)}
                    aria-label="Ubah prioritas tiket"
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] disabled:opacity-60"
                  >
                    {TICKET_PRIORITIES.map((pr) => (
                      <option key={pr} value={pr}>
                        Prioritas: {PRIORITY_LABELS[pr]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Direct WhatsApp CSO Live Chat Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={activeTicket.csoName}
                    src={activeTicketOfficer?.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <select
                        value={activeTicket.csoId}
                        disabled={isLocked || !canReply}
                        onChange={(e) => void handleReassign(e.target.value)}
                        aria-label="Alihkan petugas CSO"
                        className="font-semibold text-slate-900 bg-transparent hover:underline focus:outline-none cursor-pointer disabled:opacity-60"
                      >
                        {officers.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.specialty})
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      WA Petugas CSO: {formatWhatsappDisplay(activeTicket.csoWhatsapp)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <a
                    href={csoWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleWaClickLog(`CSO ${activeTicket.csoName}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Live Chat WA CSO
                    <ExternalLink className="w-3 h-3 opacity-80" />
                  </a>
                  {activeTicketOfficer?.teamsUrl && (
                    <a
                      href={activeTicketOfficer.teamsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Teams CSO
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  )}
                  <a
                    href={satkerWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleWaClickLog(`PIC ${activeTicket.picName}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Hubungi WA Satker
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            {/* Thread Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/60">
              {loadingMessages ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Memuat riwayat percakapan...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Belum ada pesan dalam tiket ini.
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.senderType === 'sistem') {
                    return (
                      <div key={msg.id} className="text-center py-1">
                        <span className="text-xs text-slate-500">
                          {msg.text} · <span className="font-mono tabular-nums">{formatTimestampId(msg.createdAt)}</span>
                        </span>
                      </div>
                    );
                  }

                  const isCso = msg.senderType === 'cso';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCso ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 px-1">
                        <span className="font-medium text-slate-700">{msg.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{isCso ? 'Petugas CSO' : 'Satuan Kerja'}</span>
                        {msg.viaWhatsapp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-medium">WhatsApp</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatTimestampId(msg.createdAt)}</span>
                      </div>
                      <div
                        className={`max-w-[85%] sm:max-w-[75%] px-4 py-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                          isCso
                            ? 'bg-[#1E3A5F] text-white'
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

            {/* Composer Area */}
            <div className="p-4 border-t border-slate-200 bg-white space-y-3">
              {isLocked ? (
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Tiket ini berstatus <strong>Selesai</strong> dan dikunci. Hanya Administrator yang dapat membuka kembali tiket.
                  </span>
                </div>
              ) : !canReply ? (
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Akun CSO Anda saat ini memiliki mode lihat-saja. Hubungi Admin untuk mengaktifkan hak akses balas tiket.
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                      {(['cso', 'satker', 'sistem'] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setSenderRole(role)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            senderRole === role
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {role === 'cso' ? 'Balasan CSO' : role === 'satker' ? 'Pesan Satker' : 'Catatan Internal'}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowTemplates((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Template Cepat ({templates.length})
                        </button>
                        {showTemplates && (
                          <div className="absolute right-0 bottom-10 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-20 max-h-64 overflow-y-auto">
                            {templates.length === 0 ? (
                              <p className="p-3 text-xs text-slate-500">Belum ada template balasan cepat.</p>
                            ) : (
                              templates.map((tpl) => (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => {
                                    setDraft((prev) => (prev ? `${prev}\n${tpl.content}` : tpl.content));
                                    setShowTemplates(false);
                                  }}
                                  className="w-full text-left p-2.5 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <p className="text-xs font-semibold text-slate-900">{tpl.title}</p>
                                  <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{tpl.content}</p>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCopyText('draft', draft || activeTicket.subject)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === 'draft' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                        Salin
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      senderRole === 'cso'
                        ? `Tulis balasan untuk ${activeTicket.picName} (${activeTicket.satkerName})...`
                        : senderRole === 'satker'
                        ? `Catat pesan dari satuan kerja untuk diteruskan ke WA ${activeTicket.csoName}...`
                        : 'Tulis catatan internal penanganan tiket...'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F] resize-none"
                  />

                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-xs text-slate-500">
                      Tujuan WA saat ini:{' '}
                      <span className="font-mono text-slate-700 tabular-nums">
                        {senderRole === 'satker'
                          ? `CSO ${formatWhatsappDisplay(activeTicket.csoWhatsapp)}`
                          : `Satker ${formatWhatsappDisplay(activeTicket.picWhatsapp)}`}
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSendMessage(false)}
                        disabled={!draft.trim() || sending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Simpan Log CRM
                      </button>
                      {senderRole !== 'sistem' && (
                        <a
                          href={senderRole === 'satker' ? csoWaUrl : satkerWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (draft.trim()) {
                              void handleSendMessage(true);
                            } else {
                              void handleWaClickLog(
                                senderRole === 'satker'
                                  ? `CSO ${activeTicket.csoName}`
                                  : `PIC ${activeTicket.picName}`
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Kirim & Buka WA
                        </a>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
