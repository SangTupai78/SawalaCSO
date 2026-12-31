import { useMemo, useState } from 'react';
import { ExternalLink, MessageCircle, Video, X } from 'lucide-react';
import {
  PRIORITY_LABELS,
  SERVICE_CATEGORIES,
  TICKET_PRIORITIES,
  type CsoOfficer,
  type Satker,
  type ServiceCategory,
  type TicketChannel,
  type TicketPriority,
} from '../types/crm';
import { ApiError, createTicketApi } from '../lib/apiClient';
import {
  buildSatkerToCsoMessage,
  buildWhatsappUrl,
  formatWhatsappDisplay,
} from '../lib/validation';

interface NewTicketModalProps {
  open: boolean;
  satkers: Satker[];
  officers: CsoOfficer[];
  defaultSatkerId?: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onCreated: (ticketId: string) => void;
  onNeedMasterData: (target: 'satker' | 'officers') => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function NewTicketModal({
  open,
  satkers,
  officers,
  defaultSatkerId,
  onClose,
  onRefresh,
  onCreated,
  onNeedMasterData,
  onNotify,
}: NewTicketModalProps) {
  const approvedSatkers = useMemo(
    () => satkers.filter((s) => s.approvalStatus === 'approved'),
    [satkers]
  );

  const [satkerId, setSatkerId] = useState(defaultSatkerId || '');
  const [category, setCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [channel, setChannel] = useState<TicketChannel>('live_chat');
  const [csoId, setCsoId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdInfo, setCreatedInfo] = useState<{
    id: string;
    code: string;
    waUrl: string;
    teamsUrl?: string;
    csoName: string;
  } | null>(null);

  const selectedSatker = useMemo(
    () =>
      approvedSatkers.find((s) => s.id === (satkerId || defaultSatkerId)) ||
      approvedSatkers[0] ||
      null,
    [approvedSatkers, satkerId, defaultSatkerId]
  );

  const selectedOfficer = useMemo(() => {
    const manual = officers.find((o) => o.id === csoId);
    if (manual) return manual;
    return (
      officers.find((o) => o.status === 'aktif' && o.specialty === category) ||
      officers.find((o) => o.status === 'aktif' && o.specialty === 'Semua Konsultasi') ||
      officers.find((o) => o.status === 'aktif') ||
      officers[0] ||
      null
    );
  }, [officers, csoId, category]);

  if (!open) return null;

  const handleClose = () => {
    setCreatedInfo(null);
    setSubject('');
    setDescription('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSatker || !selectedOfficer) return;
    if (subject.trim().length < 3 || description.trim().length < 5) {
      onNotify('Perihal minimal 3 karakter dan uraian minimal 5 karakter.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createTicketApi({
        satkerId: selectedSatker.id,
        csoId: selectedOfficer.id,
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority,
        channel,
        initialWaRedirect: channel === 'whatsapp',
      });
      await onRefresh();

      const waUrl = buildWhatsappUrl(
        selectedOfficer.whatsapp,
        buildSatkerToCsoMessage({
          ticketCode: res.ticket.ticketCode,
          satkerCode: selectedSatker.code,
          satkerName: selectedSatker.name,
          picName: selectedSatker.picName,
          csoName: selectedOfficer.name,
          category,
          subject: subject.trim(),
          messageBody: description.trim(),
        })
      );

      setCreatedInfo({
        id: res.ticket.id,
        code: res.ticket.ticketCode,
        waUrl,
        teamsUrl: selectedOfficer.teamsUrl || '',
        csoName: selectedOfficer.name,
      });
      onNotify(`Tiket ${res.ticket.ticketCode} berhasil dibuat.`, 'success');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal membuat tiket konsultasi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {createdInfo ? 'Tiket Konsultasi Terdaftar' : 'Buat Tiket Konsultasi Baru'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup modal"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdInfo ? (
          <div className="p-6 space-y-5 text-center">
            <div>
              <p className="text-xs font-medium text-emerald-700 mb-1">Tersimpan di CRM</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {createdInfo.code}
              </p>
              <p className="text-sm text-slate-600 mt-2">
                Tiket telah diarahkan ke petugas CSO <strong>{createdInfo.csoName}</strong>. Anda dapat langsung membuka live chat WhatsApp atau memantau percakapan di ruang inbox CRM.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href={createdInfo.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Lanjutkan ke WA CSO
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {createdInfo.teamsUrl && (
                <a
                  href={createdInfo.teamsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                >
                  <Video className="w-4 h-4" />
                  Buka Microsoft Teams
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  onCreated(createdInfo.id);
                  handleClose();
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Buka di Live Chat CRM
              </button>
            </div>
          </div>
        ) : approvedSatkers.length === 0 || officers.length === 0 ? (
          <div className="p-6 space-y-4 text-center">
            <p className="text-sm text-slate-600">
              Untuk membuat tiket konsultasi, pastikan minimal terdapat 1 data <strong>Satuan Kerja yang disetujui</strong> dan 1 <strong>Petugas CSO</strong> yang terdaftar.
            </p>
            <div className="flex items-center justify-center gap-3">
              {approvedSatkers.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onNeedMasterData('satker');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] rounded-lg cursor-pointer"
                >
                  Kelola Satuan Kerja
                </button>
              )}
              {officers.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onNeedMasterData('officers');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] rounded-lg cursor-pointer"
                >
                  Tambah Petugas CSO
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Satuan Kerja Pemohon (Disetujui)
              </label>
              <select
                value={selectedSatker?.id || ''}
                onChange={(e) => setSatkerId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {approvedSatkers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name} (PIC: {s.picName})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Bidang Layanan
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Prioritas
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TicketPriority)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Petugas CSO Tujuan (WhatsApp)
                </label>
                <select
                  value={selectedOfficer?.id || ''}
                  onChange={(e) => setCsoId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  {officers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} · {formatWhatsappDisplay(o.whatsapp)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Kanal Masuk
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as TicketChannel)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  <option value="live_chat">Live Chat CRM</option>
                  <option value="whatsapp">WhatsApp Langsung</option>
                  <option value="teams">Microsoft Teams (Online)</option>
                  <option value="tatap_muka">Tatap Muka (Temu Janji Kantor)</option>
                  <option value="portal_satker">Portal Satuan Kerja</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Perihal Konsultasi
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Contoh: Revisi DIPA belanja barang operasional"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Uraian Permasalahan / Pertanyaan
              </label>
              <textarea
                rows={4}
                required
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan detail kendala atau dokumen yang perlu dikonsultasikan..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan & Buat Link WA'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
