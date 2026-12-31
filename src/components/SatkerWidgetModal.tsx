import { useState } from 'react';
import { ExternalLink, MessageCircle, X } from 'lucide-react';
import {
  OFFICER_STATUS_LABELS,
  SERVICE_CATEGORIES,
  type CsoOfficer,
  type Satker,
  type ServiceCategory,
} from '../types/crm';
import { ApiError, createTicketApi, saveSatkerApi } from '../lib/apiClient';
import {
  buildSatkerToCsoMessage,
  buildWhatsappUrl,
  formatWhatsappDisplay,
  isValidSatkerCode,
  isValidWhatsapp,
  normalizeSatkerCode,
  normalizeWhatsapp,
} from '../lib/validation';
import { Avatar } from './Avatar';

interface SatkerWidgetModalProps {
  open: boolean;
  satkers: Satker[];
  officers: CsoOfficer[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function SatkerWidgetModal({
  open,
  satkers,
  officers,
  onClose,
  onRefresh,
  onNotify,
}: SatkerWidgetModalProps) {
  const [satkerCode, setSatkerCode] = useState('');
  const [satkerName, setSatkerName] = useState('');
  const [picName, setPicName] = useState('');
  const [picWhatsapp, setPicWhatsapp] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('Seksi PDMS (Pencairan Dana)');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [selectedOfficerId, setSelectedOfficerId] = useState(officers[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<{ code: string; waUrl: string; officer: CsoOfficer } | null>(null);

  if (!open) return null;

  const chosenOfficer = officers.find((o) => o.id === selectedOfficerId) || officers[0] || null;

  const handleClose = () => {
    setHandoff(null);
    onClose();
  };

  const handleStartLiveChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosenOfficer) {
      onNotify('Belum ada petugas CSO yang terdaftar.', 'error');
      return;
    }

    const cleanCode = normalizeSatkerCode(satkerCode || '410001');
    const cleanWa = normalizeWhatsapp(picWhatsapp);

    if (!isValidSatkerCode(cleanCode)) {
      onNotify('Kode satker minimal 3 karakter (huruf kapital/angka).', 'error');
      return;
    }
    if (!isValidWhatsapp(cleanWa)) {
      onNotify('Masukkan nomor WhatsApp PIC yang valid (contoh: 081234567890).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let targetSatker = satkers.find((s) => s.code === cleanCode && s.approvalStatus === 'approved');
      if (!targetSatker) {
        const created = await saveSatkerApi({
          code: cleanCode,
          name: satkerName.trim(),
          ministry: 'Instansi Pemerintah',
          region: 'Indonesia',
          picName: picName.trim(),
          picWhatsapp: cleanWa,
        });
        targetSatker = created.satker;
      }

      const ticketRes = await createTicketApi({
        satkerId: targetSatker.id,
        csoId: chosenOfficer.id,
        subject: subject.trim(),
        description: message.trim(),
        category,
        priority: 'normal',
        channel: 'portal_satker',
        initialWaRedirect: true,
      });

      await onRefresh();

      const waUrl = buildWhatsappUrl(
        chosenOfficer.whatsapp,
        buildSatkerToCsoMessage({
          ticketCode: ticketRes.ticket.ticketCode,
          satkerCode: targetSatker.code,
          satkerName: targetSatker.name,
          picName: picName.trim(),
          csoName: chosenOfficer.name,
          category,
          subject: subject.trim(),
          messageBody: message.trim(),
        })
      );

      setHandoff({ code: ticketRes.ticket.ticketCode, waUrl, officer: chosenOfficer });
      onNotify(
        `Konsultasi ${ticketRes.ticket.ticketCode} terkirim dan siap dibuka di WhatsApp CSO.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memulai live chat konsultasi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="bg-[#162C49] text-white px-6 py-4 flex items-center justify-between gap-4 rounded-t-xl">
          <div>
            <h2 className="font-display text-base font-bold">Widget Live Chat Satuan Kerja</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Simulasi form konsultasi yang langsung terhubung ke WA CSO
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup widget"
            className="p-1.5 text-slate-300 hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {handoff ? (
          <div className="p-6 text-center space-y-5">
            <Avatar name={handoff.officer.name} src={handoff.officer.avatarUrl} size="lg" className="mx-auto" />
            <div>
              <p className="text-xs font-medium text-emerald-700 mb-1">Tiket Terdaftar di CRM</p>
              <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">{handoff.code}</p>
              <p className="text-sm text-slate-600 mt-2">
                Klik tombol di bawah untuk langsung melanjutkan konsultasi ke WhatsApp petugas CSO{' '}
                <strong>{handoff.officer.name}</strong> ({formatWhatsappDisplay(handoff.officer.whatsapp)}).
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <a
                href={handoff.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Buka WhatsApp {handoff.officer.name}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={handleClose}
                className="w-full px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Selesai & Kembali ke Dashboard
              </button>
            </div>
          </div>
        ) : officers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            Tambahkan minimal satu petugas CSO terlebih dahulu untuk mengaktifkan widget live chat WhatsApp.
          </div>
        ) : (
          <form onSubmit={handleStartLiveChat} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Pilih Petugas CSO Tujuan
              </label>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {officers.map((officer) => {
                  const active = chosenOfficer?.id === officer.id;
                  return (
                    <button
                      key={officer.id}
                      type="button"
                      onClick={() => setSelectedOfficerId(officer.id)}
                      className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1E3A5F] bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={officer.name} src={officer.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">{officer.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {officer.specialty} · {OFFICER_STATUS_LABELS[officer.status]}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                        {formatWhatsappDisplay(officer.whatsapp)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kode Satker</label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={satkerCode}
                  onChange={(e) => setSatkerCode(e.target.value)}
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
                  value={satkerName}
                  onChange={(e) => setSatkerName(e.target.value)}
                  placeholder="Contoh: KPPN Jakarta II"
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
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">No. WhatsApp PIC</label>
                <input
                  type="tel"
                  required
                  value={picWhatsapp}
                  onChange={(e) => setPicWhatsapp(e.target.value)}
                  placeholder="081234567890"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bidang</label>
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
                <label className="block text-xs font-medium text-slate-700 mb-1">Perihal Singkat</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Topik konsultasi"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pesan Konsultasi</label>
              <textarea
                rows={3}
                required
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tuliskan pertanyaan atau kendala satuan kerja Anda..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              {submitting ? 'Membuat Tiket...' : 'Kirim & Sambungkan ke WhatsApp CSO'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
