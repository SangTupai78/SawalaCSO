import type { ConsultationTicket } from '../types/crm';

export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const WA_REGEX = /^[0-9]{9,15}$/;
export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SATKER_CODE_REGEX = /^[A-Z0-9-]{3,24}$/;
export const TICKET_CODE_REGEX = /^KSL-[0-9]{4}-[0-9]{3,5}$/;

export function normalizeWhatsapp(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits.slice(0, 15);
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]/g, '')
    .slice(0, 100);
}

export function formatWhatsappDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (clean.startsWith('62') && clean.length >= 10) {
    const rest = clean.slice(2);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 7);
    const p3 = rest.slice(7);
    return `+62 ${p1}-${p2}${p3 ? '-' + p3 : ''}`;
  }
  return `+${clean}`;
}

export function normalizeSatkerCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function isValidWhatsapp(digits: string): boolean {
  return WA_REGEX.test(digits);
}

export function isValidEmail(email: string): boolean {
  return email.length <= 160 && EMAIL_REGEX.test(email);
}

export function isValidSatkerCode(code: string): boolean {
  return SATKER_CODE_REGEX.test(code);
}

export function clampText(text: string, maxLen: number): string {
  return text.trim().slice(0, maxLen);
}

export function buildWhatsappUrl(phoneDigits: string, message: string): string {
  const normalized = normalizeWhatsapp(phoneDigits);
  const encoded = encodeURIComponent(message.trim());
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function normalizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  if (/^(teams\.microsoft\.com|teams\.live\.com)\b/i.test(trimmed)) {
    return `https://${trimmed}`.slice(0, 500);
  }
  return trimmed.slice(0, 500);
}

export function isValidHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const u = new URL(normalizeHttpsUrl(raw));
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function formatDateId(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildSatkerToCsoMessage(params: {
  ticketCode: string;
  satkerCode: string;
  satkerName: string;
  picName: string;
  csoName: string;
  category: string;
  subject: string;
  messageBody?: string;
}): string {
  const lines = [
    `Halo ${params.csoName} (Petugas CSO),`,
    `Saya ${params.picName} dari Satker ${params.satkerName} (${params.satkerCode}).`,
    `Nomor Tiket: ${params.ticketCode}`,
    `Bidang Layanan: ${params.category}`,
    `Perihal: ${params.subject}`,
  ];
  if (params.messageBody && params.messageBody.trim().length > 0) {
    lines.push('', `Pesan: ${params.messageBody.trim()}`);
  }
  lines.push('', 'Mohon bantuan konsultasinya. Terima kasih.');
  return lines.join('\n');
}

export function buildCsoToSatkerMessage(params: {
  ticketCode: string;
  satkerName: string;
  picName: string;
  csoName: string;
  messageBody: string;
}): string {
  const body = params.messageBody.trim();
  if (body.length > 0) {
    return [
      `Yth. Bapak/Ibu ${params.picName} (${params.satkerName}),`,
      `[Tiket ${params.ticketCode} — CSO ${params.csoName}]`,
      '',
      body,
    ].join('\n');
  }
  return [
    `Yth. Bapak/Ibu ${params.picName} (${params.satkerName}),`,
    `Saya ${params.csoName}, petugas CSO yang menangani tiket konsultasi ${params.ticketCode}. Ada yang bisa saya bantu lebih lanjut?`,
  ].join('\n');
}

export function generateTicketCode(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(Math.min(existingCount + 1, 99999)).padStart(3, '0');
  const suffix = TICKET_CODE_REGEX.test(`KSL-${year}-${seq}`) ? seq : '001';
  return `KSL-${year}-${suffix}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  const id = `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return id.slice(0, 64);
}

export function formatTimestampId(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Baru saja';
  const date = new Date(ts);
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTimeId(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Baru saja';
  const diffMs = Date.now() - ts;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

export function exportTicketsToCsv(tickets: ConsultationTicket[]): void {
  const headers = [
    'Kode Tiket',
    'Kode Satker',
    'Nama Satker',
    'PIC Satker',
    'WA PIC',
    'Bidang',
    'Perihal',
    'Prioritas',
    'Status',
    'Kanal',
    'Petugas CSO',
    'WA CSO',
    'Jumlah Redirect WA',
    'Waktu Dibuat',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = tickets.map((t) => [
    t.ticketCode,
    t.satkerCode,
    t.satkerName,
    t.picName,
    t.picWhatsapp,
    t.category,
    t.subject,
    t.priority,
    t.status,
    t.channel,
    t.csoName,
    t.csoWhatsapp,
    t.waRedirectCount,
    formatTimestampId(t.createdAt),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-konsultasi-sawalacso-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
