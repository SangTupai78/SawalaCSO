import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  TEMPLATE_CATEGORIES,
  type AuthUser,
  type ConsultationTicket,
  type CsoOfficer,
  type TemplateCategory,
  type WaTemplate,
} from '../types/crm';
import { ApiError, deleteTemplateApi, saveTemplateApi } from '../lib/apiClient';
import { exportTicketsToCsv } from '../lib/validation';

interface TemplatesReportsPageProps {
  user: AuthUser;
  templates: WaTemplate[];
  tickets: ConsultationTicket[];
  officers: CsoOfficer[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface TemplateForm {
  id?: string;
  title: string;
  category: TemplateCategory;
  content: string;
}

const EMPTY_TEMPLATE: TemplateForm = {
  title: '',
  category: 'Umum',
  content: '',
};

export function TemplatesReportsPage({
  user,
  templates,
  tickets,
  officers,
  onRefresh,
  onNotify,
}: TemplatesReportsPageProps) {
  const canManageTemplates = user.role === 'admin' || user.permissions.manageTemplates;
  const canExportReports = user.role === 'admin' || user.permissions.exportReports;

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<TemplateForm>(EMPTY_TEMPLATE);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => {
    const byOfficer = officers.map((o) => {
      const own = tickets.filter((t) => t.csoId === o.id);
      const selesai = own.filter((t) => t.status === 'selesai').length;
      const waTotal = own.reduce((sum, t) => sum + (t.waRedirectCount || 0), 0);
      return {
        officer: o,
        total: own.length,
        selesai,
        aktif: own.length - selesai,
        waTotal,
      };
    });
    const totalWa = tickets.reduce((s, t) => s + (t.waRedirectCount || 0), 0);
    return { byOfficer, totalWa };
  }, [tickets, officers]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2 || form.content.trim().length < 5) {
      onNotify('Judul minimal 2 karakter dan isi pesan minimal 5 karakter.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveTemplateApi({
        id: form.id,
        title: form.title.trim(),
        category: form.category,
        content: form.content.trim(),
      });
      await onRefresh();
      setModalOpen(false);
      onNotify(
        form.id ? 'Template pesan diperbarui.' : 'Template WhatsApp baru ditambahkan.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan template.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (tpl: WaTemplate) => {
    try {
      await navigator.clipboard.writeText(tpl.content);
      setCopiedId(tpl.id);
      onNotify(`Template "${tpl.title}" disalin.`, 'info');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Gagal menyalin template.', 'error');
    }
  };

  const handleDelete = async (tpl: WaTemplate) => {
    try {
      await deleteTemplateApi(tpl.id);
      await onRefresh();
      setConfirmDeleteId(null);
      onNotify(`Template "${tpl.title}" dihapus.`, 'info');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menghapus template.', 'error');
    }
  };

  const handleExport = () => {
    if (tickets.length === 0) {
      onNotify('Belum ada data tiket untuk diekspor.', 'error');
      return;
    }
    exportTicketsToCsv(tickets);
    onNotify(`Berhasil mengekspor ${tickets.length} baris konsultasi ke CSV.`, 'success');
  };

  return (
    <div className="space-y-8">
      {/* Report & Export Section */}
      {canExportReports && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Laporan Kinerja Layanan CSO
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ringkasan penanganan tiket satuan kerja dan pengalihan ke WhatsApp · Total {summary.totalWa} kali redirect WA
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Laporan CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Petugas CSO</th>
                  <th className="py-3 px-4">Bidang Spesialisasi</th>
                  <th className="py-3 px-4 text-right">Tiket Aktif</th>
                  <th className="py-3 px-4 text-right">Selesai</th>
                  <th className="py-3 px-4 text-right">Total Tiket</th>
                  <th className="py-3 px-6 text-right">Redirect WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.byOfficer.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-6 text-center text-xs text-slate-500">
                      Belum ada data kinerja petugas untuk ditampilkan.
                    </td>
                  </tr>
                ) : (
                  summary.byOfficer.map((row) => (
                    <tr key={row.officer.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6 font-medium text-slate-900">{row.officer.name}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{row.officer.specialty}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-amber-700 tabular-nums">
                        {row.aktif}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {row.selesai}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                        {row.total}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.waTotal}x
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* WhatsApp Templates Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Template Balasan Cepat WhatsApp
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pesan standar CSO yang dapat langsung disisipkan di ruang live chat konsultasi
            </p>
          </div>
          {canManageTemplates && (
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY_TEMPLATE);
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Template
            </button>
          )}
        </div>

        {templates.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">Belum ada template balasan cepat tersimpan.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 mb-1">{tpl.category}</p>
                  <h3 className="font-display text-sm font-bold text-slate-900 mb-2">{tpl.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {tpl.content}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void handleCopy(tpl)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                  >
                    {copiedId === tpl.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin Pesan
                      </>
                    )}
                  </button>
                  {canManageTemplates && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setForm({
                            id: tpl.id,
                            title: tpl.title,
                            category: tpl.category,
                            content: tpl.content,
                          });
                          setModalOpen(true);
                        }}
                        aria-label={`Edit ${tpl.title}`}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === tpl.id ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(tpl)}
                          className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded-md cursor-pointer"
                        >
                          Hapus?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tpl.id)}
                          aria-label={`Hapus ${tpl.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Template Modal */}
      {modalOpen && canManageTemplates && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {form.id ? 'Ubah Template WhatsApp' : 'Tambah Template WhatsApp'}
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
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Judul Template</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Contoh: Konfirmasi Berkas Diterima"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as TemplateCategory })}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Isi Pesan</label>
                <textarea
                  rows={5}
                  required
                  maxLength={1500}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Tuliskan teks pesan WhatsApp yang akan digunakan ulang..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] resize-none"
                />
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
                  {saving ? 'Menyimpan...' : 'Simpan Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
