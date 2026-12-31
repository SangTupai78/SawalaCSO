import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Eye, MessageCircle, X } from 'lucide-react';
import {
  CHANNEL_LABELS,
  MONITORING_SCOPE_LABELS,
  PRIORITY_LABELS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_SHORT,
  STATUS_LABELS,
  type AuthUser,
  type ChatMessage,
  type ConsultationTicket,
  type CsoOfficer,
  type ServiceCategory,
  type TicketStatus,
} from '../types/crm';
import { ApiError, fetchTicketMessagesApi } from '../lib/apiClient';
import {
  exportTicketsToCsv,
  formatRelativeTimeId,
  formatTimestampId,
} from '../lib/validation';
import { Avatar } from './Avatar';
import { IntressLockup, KPPN_GARUT_BACKDROP_SRC } from './BrandMark';

interface MonitoringDashboardProps {
  user: AuthUser;
  tickets: ConsultationTicket[];
  officers: CsoOfficer[];
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type PeriodFilter = 'all' | '7d' | '30d';

const STATUS_INK: Record<TicketStatus, string> = {
  menunggu: 'text-amber-700',
  diproses: 'text-sky-700',
  eskalasi: 'text-red-700',
  selesai: 'text-emerald-700',
};

const STATUS_BAR_BG: Record<TicketStatus, string> = {
  menunggu: 'bg-amber-500',
  diproses: 'bg-sky-600',
  eskalasi: 'bg-red-600',
  selesai: 'bg-emerald-600',
};

export function MonitoringDashboard({
  user,
  tickets,
  officers,
  onNotify,
}: MonitoringDashboardProps) {
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [sectionFilter, setSectionFilter] = useState<'semua' | ServiceCategory>('semua');
  const [statusFilter, setStatusFilter] = useState<'semua' | TicketStatus>('semua');

  const [detailTicket, setDetailTicket] = useState<ConsultationTicket | null>(null);
  const [detailMessages, setDetailMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const isScopedSeksi =
    user.role === 'monitoring' &&
    user.monitoringScope === 'kepala_seksi' &&
    Boolean(user.assignedSection);

  const scopedTickets = useMemo(() => {
    const now = Date.now();
    const cutoff =
      period === '7d'
        ? now - 7 * 86_400_000
        : period === '30d'
        ? now - 30 * 86_400_000
        : 0;

    return tickets.filter((t) => {
      if (cutoff > 0 && t.createdAt && t.createdAt < cutoff) return false;
      if (isScopedSeksi && t.category !== user.assignedSection) return false;
      if (!isScopedSeksi && sectionFilter !== 'semua' && t.category !== sectionFilter) return false;
      if (statusFilter !== 'semua' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tickets, period, isScopedSeksi, user.assignedSection, sectionFilter, statusFilter]);

  const metrics = useMemo(() => {
    const total = scopedTickets.length;
    const menunggu = scopedTickets.filter((t) => t.status === 'menunggu').length;
    const diproses = scopedTickets.filter((t) => t.status === 'diproses').length;
    const eskalasi = scopedTickets.filter((t) => t.status === 'eskalasi').length;
    const selesai = scopedTickets.filter((t) => t.status === 'selesai').length;
    const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
    const waTotal = scopedTickets.reduce((s, t) => s + (t.waRedirectCount || 0), 0);
    return { total, menunggu, diproses, eskalasi, selesai, completionRate, waTotal };
  }, [scopedTickets]);

  const trendData = useMemo(() => {
    const daysCount = period === '7d' ? 7 : 14;
    const out: Array<{ label: string; masuk: number; selesai: number }> = [];
    const now = new Date();
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const dayItems = scopedTickets.filter((t) => {
        if (!t.createdAt) return false;
        return new Date(t.createdAt).toISOString().slice(0, 10) === key;
      });
      const dayDone = scopedTickets.filter((t) => {
        if (t.status !== 'selesai' || !t.updatedAt) return false;
        return new Date(t.updatedAt).toISOString().slice(0, 10) === key;
      });
      out.push({
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        masuk: dayItems.length,
        selesai: dayDone.length,
      });
    }
    return out;
  }, [scopedTickets, period]);

  const sectionStats = useMemo(() => {
    const categories = isScopedSeksi && user.assignedSection
      ? [user.assignedSection]
      : [...SERVICE_CATEGORIES];
    return categories.map((cat) => {
      const items = scopedTickets.filter((t) => t.category === cat);
      const done = items.filter((t) => t.status === 'selesai').length;
      const open = items.length - done;
      return {
        name: SERVICE_CATEGORY_SHORT[cat],
        fullName: cat,
        selesai: done,
        proses: open,
        total: items.length,
        rate: items.length > 0 ? Math.round((done / items.length) * 100) : 0,
      };
    });
  }, [scopedTickets, isScopedSeksi, user.assignedSection]);

  const csoPerformance = useMemo(() => {
    return officers.map((o) => {
      const mine = scopedTickets.filter((t) => t.csoId === o.id);
      const menunggu = mine.filter((t) => t.status === 'menunggu').length;
      const diproses = mine.filter((t) => t.status === 'diproses').length;
      const eskalasi = mine.filter((t) => t.status === 'eskalasi').length;
      const selesai = mine.filter((t) => t.status === 'selesai').length;
      const wa = mine.reduce((s, t) => s + (t.waRedirectCount || 0), 0);
      const rate = mine.length > 0 ? Math.round((selesai / mine.length) * 100) : 0;
      return { officer: o, total: mine.length, menunggu, diproses, eskalasi, selesai, wa, rate };
    }).sort((a, b) => b.total - a.total);
  }, [officers, scopedTickets]);

  const loadTicketDetail = useCallback(async (ticket: ConsultationTicket) => {
    setDetailTicket(ticket);
    setLoadingMessages(true);
    try {
      const res = await fetchTicketMessagesApi(ticket.id);
      setDetailMessages(res.messages);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Gagal memuat riwayat progres tiket.',
        'error'
      );
      setDetailMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [onNotify]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailTicket(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const roleDesc =
    user.role === 'monitoring'
      ? `${user.title || MONITORING_SCOPE_LABELS[user.monitoringScope || 'kepala_seksi']}${
          user.assignedSection ? ` · ${user.assignedSection}` : ' · Seluruh Seksi'
        }`
      : 'Administrator · Pemantauan Keseluruhan';

  return (
    <div className="space-y-6">
      {/* Executive Welcome Hero */}
      <section className="relative overflow-hidden rounded-xl bg-[#0D2849] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <img
          src={KPPN_GARUT_BACKDROP_SRC}
          alt="Gedung KPPN Garut"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-45 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07182E]/92 via-[#0D2849]/78 to-[#0B2A4A]/58 pointer-events-none" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#F5D072]">
            SawalaCSO · Monitoring & Statistik Penyelesaian
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-balance">
            Wilujeng sumping, {user.displayName}
          </h2>
          <p className="text-sm text-slate-200/90 leading-relaxed">
            {roleDesc}. Mode pemantauan baca-saja untuk meninjau progres penanganan dan tingkat penyelesaian tiket konsultasi KPPN Garut.
          </p>
        </div>

        <div className="relative z-10 flex flex-col items-start lg:items-end gap-4 shrink-0">
          <IntressLockup tone="light" compact />
          <button
            type="button"
            onClick={() => {
              if (scopedTickets.length === 0) {
                onNotify('Tidak ada data tiket untuk diekspor.', 'info');
                return;
              }
              exportTicketsToCsv(scopedTickets);
              onNotify('Laporan progres tiket CSV berhasil diunduh.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D2849] bg-[#F5B935] hover:bg-[#E0A728] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Laporan CSV
          </button>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {([
            ['7d', '7 Hari'],
            ['30d', '30 Hari'],
            ['all', 'Semua Waktu'],
          ] as Array<[PeriodFilter, string]>).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPeriod(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                period === val
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isScopedSeksi && (
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value as 'semua' | ServiceCategory)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            >
              <option value="semua">Semua Seksi / Bidang</option>
              {SERVICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'semua' | TicketStatus)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
          >
            <option value="semua">Semua Status</option>
            {(['menunggu', 'diproses', 'eskalasi', 'selesai'] as TicketStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Tiket</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {metrics.total}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sesuai filter aktif</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Rasio Penyelesaian</p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1.5">
            {metrics.completionRate}%
          </p>
          <p className="text-xs text-slate-500 mt-1">{metrics.selesai} tiket selesai</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu & Diproses</p>
          <p className="font-mono text-2xl font-semibold text-sky-700 tabular-nums mt-1.5">
            {metrics.menunggu + metrics.diproses}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {metrics.menunggu} menunggu · {metrics.diproses} proses
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Eskalasi</p>
          <p className="font-mono text-2xl font-semibold text-red-700 tabular-nums mt-1.5">
            {metrics.eskalasi}
          </p>
          <p className="text-xs text-slate-500 mt-1">Perlu perhatian lanjut</p>
        </div>
        <div className="p-5 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500">Koneksi WA CSO</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {metrics.waTotal}x
          </p>
          <p className="text-xs text-slate-500 mt-1">Total pengalihan WhatsApp</p>
        </div>
      </div>

      {/* Charts & Progress Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Tren Tiket Masuk vs Selesai ({period === '7d' ? '7 Hari' : '14 Hari'})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan harian volume konsultasi masuk dengan penyelesaian oleh petugas CSO
            </p>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="monMasuk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="monSelesai" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#15803D" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#15803D" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: 'none',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="masuk" name="Tiket Masuk" stroke="#1E3A5F" strokeWidth={2} fill="url(#monMasuk)" />
                <Area type="monotone" dataKey="selesai" name="Tiket Selesai" stroke="#15803D" strokeWidth={2} fill="url(#monSelesai)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Progres Status Tiket
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Proporsi posisi seluruh tiket pada periode & cakupan terpilih
            </p>
          </div>

          <div className="space-y-4">
            {([
              ['selesai', metrics.selesai],
              ['diproses', metrics.diproses],
              ['menunggu', metrics.menunggu],
              ['eskalasi', metrics.eskalasi],
            ] as Array<[TicketStatus, number]>).map(([status, count]) => {
              const pct = metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
              return (
                <div key={status} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${STATUS_INK[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {count} tiket ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${STATUS_BAR_BG[status]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Indikator Penyelesaian</span>
            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
              {metrics.selesai} / {metrics.total} selesai ({metrics.completionRate}%)
            </span>
          </div>
        </div>
      </div>

      {/* Section Completion Breakdown + CSO Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Penyelesaian per Seksi Layanan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tiket selesai dibandingkan yang masih dalam progres
            </p>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectionStats} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={104} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  labelFormatter={(_l, payload) => {
                    const row = payload?.[0]?.payload as { fullName?: string } | undefined;
                    return row?.fullName || '';
                  }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: 'none',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="selesai" name="Selesai" stackId="a" fill="#15803D" radius={[0, 0, 0, 0]} barSize={18} />
                <Bar dataKey="proses" name="Dalam Progres" stackId="a" fill="#1E3A5F" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Kinerja & Progres Petugas CSO
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan beban antrean dan tingkat penyelesaian per petugas
            </p>
          </div>
          {csoPerformance.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada petugas CSO terdaftar.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Petugas CSO</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 px-3 text-right">Aktif</th>
                    <th className="py-3 px-3 text-right">Selesai</th>
                    <th className="py-3 px-3 text-right">Rasio</th>
                    <th className="py-3 px-5 text-right">WA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {csoPerformance.map(({ officer, total, menunggu, diproses, eskalasi, selesai, wa, rate }) => (
                    <tr key={officer.id} className="hover:bg-slate-50">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={officer.name} src={officer.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{officer.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {officer.specialty === 'Semua Konsultasi'
                                ? 'Semua Konsultasi'
                                : SERVICE_CATEGORY_SHORT[officer.specialty] || officer.specialty}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {total}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                        {menunggu + diproses + eskalasi}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {selesai}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {rate}%
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-600">
                        {wa}x
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Read-Only Ticket Progress Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Progres Tiket Konsultasi ({scopedTickets.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik baris tiket untuk melihat detail progres dan riwayat percakapan secara baca-saja
            </p>
          </div>
        </div>

        {scopedTickets.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada tiket sesuai filter periode, seksi, atau status saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Tiket & Satuan Kerja</th>
                  <th className="py-3 px-4">Seksi / Bidang</th>
                  <th className="py-3 px-4">Petugas CSO</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Pembaruan</th>
                  <th className="py-3 px-6 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedTickets.slice(0, 25).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => void loadTicketDetail(t)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-6">
                      <p className="text-xs text-slate-500 mb-0.5">
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {t.ticketCode}
                        </span>{' '}
                        · {PRIORITY_LABELS[t.priority]} · {CHANNEL_LABELS[t.channel]}
                      </p>
                      <p className="font-medium text-slate-900 line-clamp-1">{t.subject}</p>
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {t.satkerName} ({t.satkerCode})
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {SERVICE_CATEGORY_SHORT[t.category] || t.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {t.csoName}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                      <span className={STATUS_INK[t.status]}>{STATUS_LABELS[t.status]}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {formatRelativeTimeId(t.updatedAt)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void loadTicketDetail(t);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Read-Only Ticket Progress Modal */}
      {detailTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 mb-1">
                  <span className="font-mono font-semibold text-[#1E3A5F] tabular-nums">
                    {detailTicket.ticketCode}
                  </span>{' '}
                  · {detailTicket.category} ·{' '}
                  <span className={`font-semibold ${STATUS_INK[detailTicket.status]}`}>
                    {STATUS_LABELS[detailTicket.status]}
                  </span>
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {detailTicket.subject}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {detailTicket.satkerName} · PIC {detailTicket.picName} · Petugas CSO{' '}
                  <strong>{detailTicket.csoName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTicket(null)}
                aria-label="Tutup detail tiket"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/70">
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-sm text-slate-700 leading-relaxed">
                <p className="text-xs font-medium text-slate-500 mb-1">Uraian Awal</p>
                {detailTicket.description}
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" />
                  Riwayat Progres & Percakapan (Baca-Saja)
                </p>
                {loadingMessages ? (
                  <p className="text-xs text-slate-500 text-center py-6">Memuat riwayat progres...</p>
                ) : detailMessages.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">Belum ada pesan tercatat.</p>
                ) : (
                  detailMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                        msg.senderType === 'sistem'
                          ? 'bg-slate-100/80 border-slate-200 text-slate-600'
                          : msg.senderType === 'satker'
                          ? 'bg-white border-slate-200 text-slate-800'
                          : 'bg-[#EFF6FF] border-sky-200 text-slate-900'
                      }`}
                    >
                      <p className="text-[11px] text-slate-500 mb-1">
                        <strong className="text-slate-800">{msg.senderName}</strong> ·{' '}
                        <span className="font-mono tabular-nums">{formatTimestampId(msg.createdAt)}</span>
                      </p>
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
