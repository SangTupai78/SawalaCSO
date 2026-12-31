import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Clock, Database, ExternalLink, MessageCircle, Plus } from 'lucide-react';
import {
  OFFICER_STATUS_LABELS,
  PRIORITY_LABELS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_SHORT,
  STATUS_LABELS,
  type ConsultationTicket,
  type CsoOfficer,
  type Satker,
} from '../types/crm';
import {
  buildWhatsappUrl,
  formatRelativeTimeId,
  formatWhatsappDisplay,
} from '../lib/validation';
import { Avatar } from './Avatar';
import { IntressLockup, KPPN_GARUT_BACKDROP_SRC } from './BrandMark';

interface OverviewPageProps {
  isAdmin: boolean;
  userDisplayName: string;
  userRoleLabel: string;
  tickets: ConsultationTicket[];
  officers: CsoOfficer[];
  satkers: Satker[];
  seeding: boolean;
  onSeedDemo: () => void;
  onOpenNewTicket: () => void;
  onSelectTicket: (ticketId: string) => void;
  onOpenWidget: () => void;
  onNavigateTab: (tab: 'inbox' | 'satker' | 'officers' | 'templates') => void;
}

const STATUS_TEXT_COLOR: Record<string, string> = {
  menunggu: 'text-amber-700',
  diproses: 'text-sky-700',
  eskalasi: 'text-red-700',
  selesai: 'text-emerald-700',
};

const PRIORITY_TEXT_COLOR: Record<string, string> = {
  rendah: 'text-slate-500',
  normal: 'text-slate-700',
  tinggi: 'text-amber-700 font-medium',
  mendesak: 'text-red-700 font-semibold',
};

const OFFICER_STATUS_COLOR: Record<string, string> = {
  aktif: 'text-emerald-700',
  sibuk: 'text-amber-700',
  offline: 'text-slate-500',
};

export function OverviewPage({
  isAdmin,
  userDisplayName,
  userRoleLabel,
  tickets,
  officers,
  satkers,
  seeding,
  onSeedDemo,
  onOpenNewTicket,
  onSelectTicket,
  onOpenWidget,
  onNavigateTab,
}: OverviewPageProps) {
  const todayLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  }, []);
  const stats = useMemo(() => {
    const total = tickets.length;
    const active = tickets.filter((t) => t.status === 'menunggu' || t.status === 'diproses' || t.status === 'eskalasi').length;
    const done = tickets.filter((t) => t.status === 'selesai').length;
    const waTotal = tickets.reduce((acc, t) => acc + (t.waRedirectCount || 0), 0);
    const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
    const activeOfficers = officers.filter((o) => o.status === 'aktif').length;
    return { total, active, done, waTotal, completionRate, activeOfficers };
  }, [tickets, officers]);

  const categoryData = useMemo(() => {
    return SERVICE_CATEGORIES.map((cat) => ({
      name: SERVICE_CATEGORY_SHORT[cat],
      fullName: cat,
      jumlah: tickets.filter((t) => t.category === cat).length,
    })).filter((item) => item.jumlah > 0 || tickets.length === 0);
  }, [tickets]);

  const statusChartData = useMemo(() => {
    const days: { label: string; masuk: number; wa: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const dayTickets = tickets.filter((t) => {
        if (!t.createdAt || !Number.isFinite(t.createdAt)) {
          return i === 0;
        }
        return new Date(t.createdAt).toISOString().slice(0, 10) === key;
      });
      days.push({
        label: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
        masuk: dayTickets.length,
        wa: dayTickets.reduce((s, t) => s + (t.waRedirectCount || 0), 0),
      });
    }
    return days;
  }, [tickets]);

  const officerWorkload = useMemo(() => {
    const map: Record<string, number> = {};
    tickets.forEach((t) => {
      if (t.status !== 'selesai') {
        map[t.csoId] = (map[t.csoId] || 0) + 1;
      }
    });
    return map;
  }, [tickets]);

  const isEmpty = tickets.length === 0 && officers.length === 0 && satkers.length === 0;

  const welcomeBanner = (
    <section className="relative overflow-hidden rounded-xl bg-[#102A4C] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
      <img
        src={KPPN_GARUT_BACKDROP_SRC}
        alt="Gedung KPPN Garut"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#07182E]/92 via-[#0D2849]/76 to-[#0D2849]/55 pointer-events-none" />

      <div className="relative z-10 space-y-2.5 max-w-2xl">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#F5D072] font-medium">
          <span>SawalaCSO · KPPN Garut</span>
          {todayLabel && (
            <>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span className="text-slate-200/90 font-normal">{todayLabel}</span>
            </>
          )}
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-balance">
          Wilujeng sumping, {userDisplayName}
        </h2>
        <p className="text-sm text-slate-200/90 leading-relaxed max-w-xl">
          Masuk sebagai {userRoleLabel}. Pantau antrean konsultasi satuan kerja dan koneksi WhatsApp petugas CSO KPPN Garut dalam satu ruang kerja.
        </p>
      </div>

      <div className="relative z-10 flex flex-col items-start lg:items-end gap-4 shrink-0">
        <IntressLockup tone="light" compact />
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('inbox')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#102A4C] bg-[#E5B23A] hover:bg-[#D9A42C] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Buka Antrean
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab(isAdmin ? 'satker' : 'officers')}
            className="px-3.5 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {isAdmin ? 'Kelola Satker' : 'Daftar CSO'}
          </button>
        </div>
      </div>
    </section>
  );

  if (isEmpty) {
    return (
      <div className="space-y-6">
        {welcomeBanner}
        <div className="max-w-3xl mx-auto py-6">
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <div className="w-12 h-12 rounded-lg bg-slate-100 text-[#1E3A5F] flex items-center justify-center mx-auto mb-5">
              <Database className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
              Ruang Kerja CRM SawalaCSO Siap Digunakan
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed mb-8">
              Belum ada data satuan kerja, petugas CSO, atau tiket konsultasi. Anda dapat memuat data simulasi untuk langsung menguji dashboard dan live chat WhatsApp, atau menambahkan data secara manual.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onSeedDemo}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Memuat data...' : 'Muat Data Contoh (CSO & Satker)'}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('officers')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Tambah Petugas CSO Manual
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pendingSatkerCount = satkers.filter((s) => s.approvalStatus === 'pending').length;

  return (
    <div className="space-y-6">
      {welcomeBanner}
      {isAdmin && pendingSatkerCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-950">
            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Ada <strong>{pendingSatkerCount} pendaftaran satuan kerja</strong> menunggu persetujuan Admin sebelum dapat mengakses portal konsultasi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('satker')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Tinjau Persetujuan
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Konsultasi</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {stats.total}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {satkers.length} satuan kerja terdaftar
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Antrean Aktif</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {stats.active}
          </p>
          <p className="text-xs text-amber-700 mt-1.5">
            {tickets.filter((t) => t.status === 'menunggu').length} menunggu · {tickets.filter((t) => t.status === 'eskalasi').length} eskalasi
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Terkoneksi WhatsApp CSO</p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-2">
            {stats.waTotal}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {stats.activeOfficers} dari {officers.length} CSO siap melayani
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Tingkat Penyelesaian</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {stats.completionRate}%
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {stats.done} tiket selesai ditindaklanjuti
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Aktivitas Konsultasi & Handoff WhatsApp (7 Hari)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan tiket masuk dengan jumlah pengalihan ke WhatsApp CSO
              </p>
            </div>
            {!isAdmin && (
              <button
                type="button"
                onClick={onOpenWidget}
                className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
              >
                Simulasi Widget Satker
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={statusChartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradMasuk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradWa" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#15803D" stopOpacity={0.18} />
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
                <Area
                  type="monotone"
                  dataKey="masuk"
                  name="Tiket Masuk"
                  stroke="#1E3A5F"
                  strokeWidth={2}
                  fill="url(#gradMasuk)"
                />
                <Area
                  type="monotone"
                  dataKey="wa"
                  name="Redirect WA CSO"
                  stroke="#15803D"
                  strokeWidth={2}
                  fill="url(#gradWa)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Distribusi per Bidang Layanan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Topik konsultasi satuan kerja yang paling sering diajukan
            </p>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={108}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [value ?? 0, 'Tiket']}
                  labelFormatter={(_label, payload) => {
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
                <Bar dataKey="jumlah" name="Jumlah Tiket" fill="#1E3A5F" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Active CSO Routing & Recent Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Tickets Table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Antrean Konsultasi Terbaru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik baris tiket untuk membuka ruang live chat dan pengalihan WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('inbox')}
              className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Semua Antrean
            </button>
          </div>

          {tickets.length === 0 ? (
            <div className="p-10 text-center">
              <p className={`text-sm text-slate-500 ${isAdmin ? '' : 'mb-4'}`}>
                Belum ada tiket konsultasi tercatat.
              </p>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={onOpenNewTicket}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Tiket Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Tiket & Satuan Kerja</th>
                    <th className="py-3 px-4">Bidang</th>
                    <th className="py-3 px-4">Petugas CSO</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {tickets.slice(0, 6).map((ticket) => (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket.id)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {ticket.ticketCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={PRIORITY_TEXT_COLOR[ticket.priority]}>
                            {PRIORITY_LABELS[ticket.priority]}
                          </span>
                        </div>
                        <p className="font-medium text-slate-900 line-clamp-1">{ticket.subject}</p>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                          {ticket.satkerName} ({ticket.satkerCode})
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {ticket.category}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {ticket.csoName}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={STATUS_TEXT_COLOR[ticket.status]}>
                          {STATUS_LABELS[ticket.status]}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-xs text-slate-500 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRelativeTimeId(ticket.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CSO WhatsApp Routing Directory */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Routing WhatsApp CSO
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Koneksi cepat nomor resmi petugas</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('officers')}
              className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {officers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada petugas CSO ditambahkan.
              </div>
            ) : (
              officers.slice(0, 5).map((officer) => {
                const load = officerWorkload[officer.id] || 0;
                const testUrl = buildWhatsappUrl(
                  officer.whatsapp,
                  `Wilujeng ${officer.name}, ini pesan uji koneksi layanan konsultasi SawalaCSO KPPN Garut.`
                );
                return (
                  <div key={officer.id} className="p-4 px-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={officer.name} src={officer.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{officer.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {officer.specialty} · <span className={OFFICER_STATUS_COLOR[officer.status]}>{OFFICER_STATUS_LABELS[officer.status]}</span>
                        </p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                          {formatWhatsappDisplay(officer.whatsapp)} · {load} tiket aktif
                        </p>
                      </div>
                    </div>
                    <a
                      href={testUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Chat WhatsApp ${officer.name}`}
                      aria-label={`Chat WhatsApp ${officer.name}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-emerald-700 hover:bg-emerald-50 border border-emerald-200 transition-colors shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                );
              })
            )}
          </div>
          {!isAdmin && officers.length > 0 && (
            <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-200">
              <button
                type="button"
                onClick={onOpenWidget}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka Widget Live Chat Satker
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
