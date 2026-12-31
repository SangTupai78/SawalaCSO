export const SERVICE_CATEGORIES = [
  'Seksi Veraki (LPJ, Rekon dan LK)',
  'Seksi PDMS (Pencairan Dana)',
  'Seksi Bank (Rekening dan TKD)',
  'Teknis Aplikasi',
  'Konsultasi Lainnya',
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const SERVICE_CATEGORY_SHORT: Record<ServiceCategory, string> = {
  'Seksi Veraki (LPJ, Rekon dan LK)': 'Seksi Veraki',
  'Seksi PDMS (Pencairan Dana)': 'Seksi PDMS',
  'Seksi Bank (Rekening dan TKD)': 'Seksi Bank',
  'Teknis Aplikasi': 'Teknis Aplikasi',
  'Konsultasi Lainnya': 'Lainnya',
};

export const ALL_CONSULTATIONS_SPECIALTY = 'Semua Konsultasi' as const;
export const OFFICER_SPECIALTIES = [...SERVICE_CATEGORIES, ALL_CONSULTATIONS_SPECIALTY] as const;
export type OfficerSpecialty = (typeof OFFICER_SPECIALTIES)[number];

export const TEMPLATE_CATEGORIES = [...SERVICE_CATEGORIES, 'Umum'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TICKET_PRIORITIES = ['rendah', 'normal', 'tinggi', 'mendesak'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ['menunggu', 'diproses', 'eskalasi', 'selesai'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_CHANNELS = ['live_chat', 'whatsapp', 'teams', 'tatap_muka', 'portal_satker'] as const;
export type TicketChannel = (typeof TICKET_CHANNELS)[number];

export const OFFICER_STATUSES = ['aktif', 'sibuk', 'offline'] as const;
export type OfficerStatus = (typeof OFFICER_STATUSES)[number];

export type UserRole = 'admin' | 'cso' | 'satker' | 'monitoring';
export type MonitoringScope = 'kepala_kantor' | 'kepala_seksi';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export const MONITORING_SCOPE_LABELS: Record<MonitoringScope, string> = {
  kepala_kantor: 'Kepala Kantor',
  kepala_seksi: 'Kepala Seksi',
};

export interface CsoPermissions {
  viewAllTickets: boolean;
  replyTickets: boolean;
  manageSatker: boolean;
  manageTemplates: boolean;
  exportReports: boolean;
}

export const EMPTY_PERMISSIONS: CsoPermissions = {
  viewAllTickets: false,
  replyTickets: false,
  manageSatker: false,
  manageTemplates: false,
  exportReports: false,
};

export const DEFAULT_CSO_PERMISSIONS: CsoPermissions = {
  viewAllTickets: false,
  replyTickets: true,
  manageSatker: false,
  manageTemplates: false,
  exportReports: false,
};

export const CSO_PERMISSION_LABELS: Array<{ key: keyof CsoPermissions; label: string; desc: string }> = [
  {
    key: 'viewAllTickets',
    label: 'Lihat Semua Tiket',
    desc: 'Akses seluruh antrean tiket, bukan hanya tiket yang ditugaskan kepadanya.',
  },
  {
    key: 'replyTickets',
    label: 'Balas Live Chat & Ubah Status',
    desc: 'Mengirim balasan ke satuan kerja, memperbarui status/prioritas, dan redirect WA.',
  },
  {
    key: 'manageSatker',
    label: 'Kelola Direktori Satker',
    desc: 'Menambah, mengubah, dan menghapus data satuan kerja yang sudah disetujui.',
  },
  {
    key: 'manageTemplates',
    label: 'Kelola Template WA',
    desc: 'Membuat, mengubah, dan menghapus template balasan cepat WhatsApp.',
  },
  {
    key: 'exportReports',
    label: 'Unduh Laporan CSV',
    desc: 'Melihat ringkasan kinerja dan mengekspor laporan konsultasi ke CSV.',
  },
];

export interface AuthUser {
  uid: string;
  role: UserRole;
  username: string;
  displayName: string;
  officerId?: string;
  satkerId?: string;
  satkerCode?: string;
  satkerName?: string;
  monitorId?: string;
  monitoringScope?: MonitoringScope;
  assignedSection?: ServiceCategory | '';
  title?: string;
  avatarUrl?: string;
  permissions: CsoPermissions;
}

export interface AuthStatus {
  adminConfigured: boolean;
  needsAdminSetup: boolean;
  envControlled: boolean;
}

export const CSO_AVATAR_PRESETS = [
  {
    label: 'Sari Wulandari',
    url: '/src/assets/images/cso_avatar_rina_1798703442196.jpg',
  },
  {
    label: 'Budi Santoso',
    url: '/src/assets/images/cso_avatar_budi_1798703440136.jpg',
  },
  {
    label: 'Siti Rahmawati',
    url: '/src/assets/images/cso_avatar_siti_1798703442203.jpg',
  },
] as const;

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  rendah: 'Rendah',
  normal: 'Normal',
  tinggi: 'Tinggi',
  mendesak: 'Mendesak',
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  menunggu: 'Menunggu',
  diproses: 'Diproses',
  eskalasi: 'Eskalasi',
  selesai: 'Selesai',
};

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  pending: 'Menunggu Persetujuan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

export const CHANNEL_LABELS: Record<TicketChannel, string> = {
  live_chat: 'Live Chat',
  whatsapp: 'WhatsApp',
  teams: 'Microsoft Teams',
  tatap_muka: 'Tatap Muka (Kantor)',
  portal_satker: 'Portal Satker',
};

export const APPOINTMENT_STATUSES = [
  'menunggu',
  'terkonfirmasi',
  'dijadwal_ulang',
  'selesai',
  'dibatalkan',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  menunggu: 'Menunggu Konfirmasi',
  terkonfirmasi: 'Terkonfirmasi',
  dijadwal_ulang: 'Dijadwal Ulang',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

export const APPOINTMENT_TIME_SLOTS = [
  '08.30 - 09.15 WIB',
  '09.30 - 10.15 WIB',
  '10.30 - 11.15 WIB',
  '13.00 - 13.45 WIB',
  '14.00 - 14.45 WIB',
  '15.00 - 15.45 WIB',
] as const;

export const OFFICER_STATUS_LABELS: Record<OfficerStatus, string> = {
  aktif: 'Siap Melayani',
  sibuk: 'Sedang Menangani',
  offline: 'Tidak Bertugas',
};

export type PortalMode = 'admin' | 'satker';
export type PortalRoute = 'home' | 'admin' | 'satker' | 'register';

export interface CsoOfficer {
  id: string;
  name: string;
  nip?: string;
  roleTitle: string;
  whatsapp: string;
  teamsUrl?: string;
  specialty: OfficerSpecialty;
  shift: string;
  status: OfficerStatus;
  avatarUrl?: string;
  username?: string;
  hasPassword?: boolean;
  accountActive?: boolean;
  permissions?: CsoPermissions;
  createdAt?: number;
  updatedAt?: number;
}

export interface MonitorAccount {
  id: string;
  name: string;
  nip?: string;
  title: string;
  scope: MonitoringScope;
  assignedSection?: ServiceCategory | '';
  username: string;
  hasPassword?: boolean;
  accountActive: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface Satker {
  id: string;
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
  picEmail?: string;
  username?: string;
  hasPassword?: boolean;
  approvalStatus: ApprovalStatus;
  approvalNote?: string;
  approvedAt?: number | null;
  createdAt?: number;
  updatedAt?: number;
}

export interface ConsultationTicket {
  id: string;
  ticketCode: string;
  satkerId: string;
  satkerCode: string;
  satkerName: string;
  picName: string;
  picWhatsapp: string;
  subject: string;
  description: string;
  category: ServiceCategory;
  priority: TicketPriority;
  status: TicketStatus;
  channel: TicketChannel;
  csoId: string;
  csoName: string;
  csoWhatsapp: string;
  lastMessagePreview?: string;
  waRedirectCount: number;
  messageCount?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface ChatMessage {
  id: string;
  senderType: 'satker' | 'cso' | 'sistem';
  senderName: string;
  text: string;
  viaWhatsapp: boolean;
  createdAt?: number;
}

export interface WaTemplate {
  id: string;
  title: string;
  category: TemplateCategory;
  content: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ConsultationAppointment {
  id: string;
  appointmentCode: string;
  satkerId: string;
  satkerCode: string;
  satkerName: string;
  picName: string;
  picWhatsapp: string;
  csoId: string;
  csoName: string;
  csoWhatsapp: string;
  category: ServiceCategory;
  topic: string;
  notes: string;
  preferredDate: string;
  timeSlot: string;
  location: string;
  status: AppointmentStatus;
  officerNote: string;
  createdAt?: number;
  updatedAt?: number;
}

export type NavTab =
  | 'overview'
  | 'monitoring'
  | 'inbox'
  | 'appointments'
  | 'satker'
  | 'officers'
  | 'monitors'
  | 'templates';

export interface SatkerRegistrationDraft {
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
}
