import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

dotenv.config();

type UserRole = 'admin' | 'cso' | 'satker' | 'monitoring';
type MonitoringScope = 'kepala_kantor' | 'kepala_seksi';
type ServiceCategory =
  | 'Seksi Veraki (LPJ, Rekon dan LK)'
  | 'Seksi PDMS (Pencairan Dana)'
  | 'Seksi Bank (Rekening dan TKD)'
  | 'Teknis Aplikasi'
  | 'Konsultasi Lainnya';
type OfficerSpecialty = ServiceCategory | 'Semua Konsultasi';
type TemplateCategory = ServiceCategory | 'Umum';
type TicketPriority = 'rendah' | 'normal' | 'tinggi' | 'mendesak';
type TicketStatus = 'menunggu' | 'diproses' | 'eskalasi' | 'selesai';
type TicketChannel = 'live_chat' | 'whatsapp' | 'teams' | 'tatap_muka' | 'portal_satker';
type AppointmentStatus = 'menunggu' | 'terkonfirmasi' | 'dijadwal_ulang' | 'selesai' | 'dibatalkan';
type OfficerStatus = 'aktif' | 'sibuk' | 'offline';
type ApprovalStatus = 'pending' | 'approved' | 'rejected';

interface CsoPermissions {
  viewAllTickets: boolean;
  replyTickets: boolean;
  manageSatker: boolean;
  manageTemplates: boolean;
  exportReports: boolean;
}

interface StoredAdminAccount {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  updatedAt: number;
}

interface StoredOfficer {
  id: string;
  name: string;
  nip: string;
  roleTitle: string;
  whatsapp: string;
  teamsUrl: string;
  specialty: OfficerSpecialty;
  shift: string;
  status: OfficerStatus;
  avatarUrl: string;
  username: string;
  passwordSalt: string;
  passwordHash: string;
  accountActive: boolean;
  permissions: CsoPermissions;
  createdAt: number;
  updatedAt: number;
}

interface StoredSatker {
  id: string;
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
  picEmail: string;
  username: string;
  passwordSalt: string;
  passwordHash: string;
  approvalStatus: ApprovalStatus;
  approvalNote: string;
  approvedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

interface StoredMessage {
  id: string;
  senderType: 'satker' | 'cso' | 'sistem';
  senderName: string;
  text: string;
  viaWhatsapp: boolean;
  createdAt: number;
}

interface StoredTicket {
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
  lastMessagePreview: string;
  waRedirectCount: number;
  messages: StoredMessage[];
  createdAt: number;
  updatedAt: number;
}

interface StoredTemplate {
  id: string;
  title: string;
  category: TemplateCategory;
  content: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredMonitor {
  id: string;
  name: string;
  nip: string;
  title: string;
  scope: MonitoringScope;
  assignedSection: ServiceCategory | '';
  username: string;
  passwordSalt: string;
  passwordHash: string;
  accountActive: boolean;
  createdAt: number;
  updatedAt: number;
}

interface StoredAppointment {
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
  createdAt: number;
  updatedAt: number;
}

interface StoreData {
  adminAccount: StoredAdminAccount | null;
  seeded: boolean;
  officers: StoredOfficer[];
  monitors: StoredMonitor[];
  satkers: StoredSatker[];
  tickets: StoredTicket[];
  appointments: StoredAppointment[];
  templates: StoredTemplate[];
}

interface SessionPayload {
  uid: string;
  role: UserRole;
  username: string;
  displayName: string;
  satkerId?: string;
  officerId?: string;
  monitorId?: string;
  monitoringScope?: MonitoringScope;
  assignedSection?: ServiceCategory | '';
  title?: string;
  permissions: CsoPermissions;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Seksi Veraki (LPJ, Rekon dan LK)',
  'Seksi PDMS (Pencairan Dana)',
  'Seksi Bank (Rekening dan TKD)',
  'Teknis Aplikasi',
  'Konsultasi Lainnya',
];

const LEGACY_CATEGORY_MAP: Record<string, ServiceCategory> = {
  Perencanaan: 'Seksi PDMS (Pencairan Dana)',
  Anggaran: 'Seksi PDMS (Pencairan Dana)',
  Pelaporan: 'Seksi Veraki (LPJ, Rekon dan LK)',
  Perbendaharaan: 'Seksi Bank (Rekening dan TKD)',
  'Aset & BMN': 'Seksi Veraki (LPJ, Rekon dan LK)',
  'SDM & Umum': 'Konsultasi Lainnya',
  Lainnya: 'Konsultasi Lainnya',
};

function normalizeCategory(raw: unknown, fallback: ServiceCategory = 'Konsultasi Lainnya'): ServiceCategory {
  if (typeof raw !== 'string') return fallback;
  if ((SERVICE_CATEGORIES as string[]).includes(raw)) return raw as ServiceCategory;
  return LEGACY_CATEGORY_MAP[raw] || fallback;
}
const OFFICER_SPECIALTIES: OfficerSpecialty[] = [...SERVICE_CATEGORIES, 'Semua Konsultasi'];
function normalizeOfficerSpecialty(raw: unknown, fallback: OfficerSpecialty = 'Seksi PDMS (Pencairan Dana)'): OfficerSpecialty {
  if (raw === 'Semua Konsultasi') return 'Semua Konsultasi';
  return normalizeCategory(raw, fallback === 'Semua Konsultasi' ? 'Seksi PDMS (Pencairan Dana)' : fallback);
}
const TEMPLATE_CATEGORIES: TemplateCategory[] = [...SERVICE_CATEGORIES, 'Umum'];
const TICKET_PRIORITIES: TicketPriority[] = ['rendah', 'normal', 'tinggi', 'mendesak'];
const TICKET_STATUSES: TicketStatus[] = ['menunggu', 'diproses', 'eskalasi', 'selesai'];
const TICKET_CHANNELS: TicketChannel[] = ['live_chat', 'whatsapp', 'teams', 'tatap_muka', 'portal_satker'];
const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'menunggu',
  'terkonfirmasi',
  'dijadwal_ulang',
  'selesai',
  'dibatalkan',
];
const OFFICER_STATUSES: OfficerStatus[] = ['aktif', 'sibuk', 'offline'];

const ADMIN_PERMISSIONS: CsoPermissions = {
  viewAllTickets: true,
  replyTickets: true,
  manageSatker: true,
  manageTemplates: true,
  exportReports: true,
};

const EMPTY_PERMISSIONS: CsoPermissions = {
  viewAllTickets: false,
  replyTickets: false,
  manageSatker: false,
  manageTemplates: false,
  exportReports: false,
};

const DEFAULT_CSO_PERMISSIONS: CsoPermissions = {
  viewAllTickets: false,
  replyTickets: true,
  manageSatker: false,
  manageTemplates: false,
  exportReports: false,
};

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'sapacso-db.json');

const AVATAR_SARI = '/src/assets/images/cso_avatar_rina_1798703442196.jpg';
const AVATAR_BUDI = '/src/assets/images/cso_avatar_budi_1798703440136.jpg';
const AVATAR_SITI = '/src/assets/images/cso_avatar_siti_1798703442203.jpg';

// ---- Crypto Helpers ----
function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function safeEqualText(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqualText(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---- Storage Helpers ----
function ensureStoreFile(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial: StoreData = {
      adminAccount: null,
      seeded: false,
      officers: [],
      monitors: [],
      satkers: [],
      tickets: [],
      appointments: [],
      templates: [],
    };
    saveStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const migrated: StoreData = {
      adminAccount: parsed.adminAccount || null,
      seeded: Boolean(parsed.seeded),
      officers: Array.isArray(parsed.officers)
        ? parsed.officers.map((o) => ({
            ...o,
            teamsUrl: typeof o.teamsUrl === 'string' ? o.teamsUrl : '',
            specialty: normalizeOfficerSpecialty(o.specialty, 'Seksi PDMS (Pencairan Dana)'),
          }))
        : [],
      monitors: Array.isArray(parsed.monitors)
        ? parsed.monitors.map((m) => ({
            ...m,
            scope: m.scope === 'kepala_kantor' ? 'kepala_kantor' : 'kepala_seksi',
            assignedSection: m.scope === 'kepala_kantor' || !m.assignedSection
              ? ''
              : normalizeCategory(m.assignedSection, 'Konsultasi Lainnya'),
          }))
        : [],
      satkers: Array.isArray(parsed.satkers) ? parsed.satkers : [],
      tickets: Array.isArray(parsed.tickets)
        ? parsed.tickets.map((t) => ({ ...t, category: normalizeCategory(t.category, 'Konsultasi Lainnya') }))
        : [],
      appointments: Array.isArray(parsed.appointments)
        ? parsed.appointments.map((a) => ({
            ...a,
            category: normalizeCategory(a.category, 'Konsultasi Lainnya'),
          }))
        : [],
      templates: Array.isArray(parsed.templates)
        ? parsed.templates.map((tpl) => ({
            ...tpl,
            category: tpl.category === 'Umum' ? 'Umum' : normalizeCategory(tpl.category, 'Konsultasi Lainnya'),
          }))
        : [],
    };
    return migrated;
  } catch {
    return {
      adminAccount: null,
      seeded: false,
      officers: [],
      monitors: [],
      satkers: [],
      tickets: [],
      appointments: [],
      templates: [],
    };
  }
}

function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let store: StoreData = ensureStoreFile();

// ---- Normalization & Validation ----
function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function normalizeWhatsapp(raw: unknown): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits.slice(0, 15);
}

function normalizeSatkerCode(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

function normalizeUsername(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]/g, '')
    .slice(0, 100);
}

function clamp(raw: unknown, max: number): string {
  return String(raw ?? '').trim().slice(0, max);
}

function isValidWa(digits: string): boolean {
  return /^[0-9]{9,15}$/.test(digits);
}

function isValidEmail(email: string): boolean {
  return email.length <= 160 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function normalizeHttpsUrl(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  if (/^(teams\.microsoft\.com|teams\.live\.com)\b/i.test(trimmed)) {
    return `https://${trimmed}`.slice(0, 500);
  }
  return trimmed.slice(0, 500);
}

function isValidHttpsUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function sanitizePermissions(input: unknown): CsoPermissions {
  const src = (input && typeof input === 'object' ? input : {}) as Partial<CsoPermissions>;
  return {
    viewAllTickets: Boolean(src.viewAllTickets),
    replyTickets: src.replyTickets !== false,
    manageSatker: Boolean(src.manageSatker),
    manageTemplates: Boolean(src.manageTemplates),
    exportReports: Boolean(src.exportReports),
  };
}

// ---- Sanitizers (NEVER expose passwordHash or passwordSalt) ----
function sanitizeOfficer(o: StoredOfficer, includeAccountFields: boolean) {
  const base = {
    id: o.id,
    name: o.name,
    nip: o.nip,
    roleTitle: o.roleTitle,
    whatsapp: o.whatsapp,
    teamsUrl: o.teamsUrl || '',
    specialty: o.specialty,
    shift: o.shift,
    status: o.status,
    avatarUrl: o.avatarUrl,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
  if (!includeAccountFields) return base;
  return {
    ...base,
    username: o.username,
    hasPassword: Boolean(o.passwordHash),
    accountActive: o.accountActive,
    permissions: o.permissions,
  };
}

function sanitizeSatker(s: StoredSatker, includeAdminFields: boolean) {
  const base = {
    id: s.id,
    code: s.code,
    name: s.name,
    ministry: s.ministry,
    region: s.region,
    picName: s.picName,
    picWhatsapp: s.picWhatsapp,
    picEmail: s.picEmail,
    approvalStatus: s.approvalStatus,
    approvalNote: s.approvalNote,
    approvedAt: s.approvedAt,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
  if (!includeAdminFields) return base;
  return {
    ...base,
    username: s.username,
    hasPassword: Boolean(s.passwordHash),
  };
}

function sanitizeMonitor(m: StoredMonitor) {
  return {
    id: m.id,
    name: m.name,
    nip: m.nip,
    title: m.title,
    scope: m.scope,
    assignedSection: m.assignedSection,
    username: m.username,
    hasPassword: Boolean(m.passwordHash),
    accountActive: m.accountActive,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

function sanitizeTicketSummary(t: StoredTicket) {
  const { messages, ...rest } = t;
  return { ...rest, messageCount: messages.length };
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

function isAdminConfigured(): boolean {
  return isEnvAdminConfigured() || Boolean(store.adminAccount?.username && store.adminAccount?.passwordHash);
}

// ---- Simple in-memory rate limit for auth routes ----
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxAttempts = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) return false;
  entry.count += 1;
  return true;
}

// ---- Auth Middleware ----
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
    return;
  }
  req.session = payload;
  next();
}

function canAccessTicket(session: SessionPayload, ticket: StoredTicket): boolean {
  if (session.role === 'admin') return true;
  if (session.role === 'monitoring') {
    if (session.monitoringScope === 'kepala_kantor') return true;
    const monitor = session.monitorId
      ? store.monitors.find((m) => m.id === session.monitorId)
      : null;
    if (!monitor || !monitor.accountActive) return false;
    if (monitor.scope === 'kepala_kantor' || !monitor.assignedSection) return true;
    return ticket.category === monitor.assignedSection;
  }
  if (session.role === 'satker') return ticket.satkerId === session.satkerId;
  if (session.role === 'cso') {
    if (session.permissions.viewAllTickets) return true;
    return ticket.csoId === session.officerId;
  }
  return false;
}

function getFreshSessionPermissions(session: SessionPayload): CsoPermissions {
  if (session.role === 'admin') return ADMIN_PERMISSIONS;
  if (session.role === 'cso' && session.officerId) {
    const officer = store.officers.find((o) => o.id === session.officerId);
    if (officer && officer.accountActive) return officer.permissions;
    return EMPTY_PERMISSIONS;
  }
  return EMPTY_PERMISSIONS;
}

// ---- Express App ----
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Reject cross-origin mutations if Origin doesn't match Host
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---- Auth Routes ----
app.get('/api/auth/status', (_req, res) => {
  res.json({
    adminConfigured: isAdminConfigured(),
    needsAdminSetup: !isAdminConfigured(),
    envControlled: isEnvAdminConfigured(),
  });
});

app.post('/api/auth/setup-admin', (req, res) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(`setup:${clientIp}`, 10, 60_000)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan. Tunggu sebentar.' });
    return;
  }
  if (isEnvAdminConfigured() || store.adminAccount) {
    res.status(403).json({ error: 'Akun admin sudah dikonfigurasi sebelumnya.' });
    return;
  }
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password ?? '');
  if (username.length < 3) {
    res.status(400).json({ error: 'Username admin minimal 3 karakter.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  store.adminAccount = {
    username,
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: Date.now(),
  };
  saveStore(store);

  const session: SessionPayload = {
    uid: 'admin-root',
    role: 'admin',
    username,
    displayName: `Administrator (${username})`,
    permissions: ADMIN_PERMISSIONS,
    exp: Date.now() + TOKEN_TTL_MS,
  };

  res.status(201).json({
    token: signToken(session),
    user: {
      uid: session.uid,
      role: session.role,
      username: session.username,
      displayName: session.displayName,
      permissions: session.permissions,
    },
  });
});

app.post('/api/auth/login', (req, res) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(`login:${clientIp}`, 20, 60_000)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan masuk. Coba kembali dalam 1 menit.' });
    return;
  }

  const rawIdentifier = String(req.body?.username ?? '').trim();
  const identifier = normalizeUsername(rawIdentifier);
  const password = String(req.body?.password ?? '');

  if (!identifier || !password) {
    res.status(400).json({ error: 'Masukkan user/email dan password Anda.' });
    return;
  }

  // 1. Check Admin credentials (env var always overrides claimed account)
  if (isEnvAdminConfigured()) {
    const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
    const envPass = String(process.env.ADMIN_PASSWORD ?? '');
    if (safeEqualText(identifier, envUser) && safeEqualText(password, envPass)) {
      const session: SessionPayload = {
        uid: 'admin-root',
        role: 'admin',
        username: envUser,
        displayName: `Administrator (${envUser})`,
        permissions: ADMIN_PERMISSIONS,
        exp: Date.now() + TOKEN_TTL_MS,
      };
      res.json({
        token: signToken(session),
        user: {
          uid: session.uid,
          role: session.role,
          username: session.username,
          displayName: session.displayName,
          permissions: session.permissions,
        },
      });
      return;
    }
  } else if (store.adminAccount) {
    if (
      safeEqualText(identifier, store.adminAccount.username) &&
      verifyPassword(password, store.adminAccount.passwordSalt, store.adminAccount.passwordHash)
    ) {
      const session: SessionPayload = {
        uid: 'admin-root',
        role: 'admin',
        username: store.adminAccount.username,
        displayName: `Administrator (${store.adminAccount.username})`,
        permissions: ADMIN_PERMISSIONS,
        exp: Date.now() + TOKEN_TTL_MS,
      };
      res.json({
        token: signToken(session),
        user: {
          uid: session.uid,
          role: session.role,
          username: session.username,
          displayName: session.displayName,
          permissions: session.permissions,
        },
      });
      return;
    }
  }

  // 2. Check CSO Officer accounts (created & granted access by Admin)
  const officer = store.officers.find(
    (o) => o.username && safeEqualText(o.username, identifier)
  );
  if (officer && verifyPassword(password, officer.passwordSalt, officer.passwordHash)) {
    if (!officer.accountActive) {
      res.status(403).json({
        error: 'Akun petugas CSO Anda sedang dinonaktifkan oleh Admin.',
      });
      return;
    }
    const session: SessionPayload = {
      uid: `cso:${officer.id}`,
      role: 'cso',
      username: officer.username,
      displayName: officer.name,
      officerId: officer.id,
      permissions: officer.permissions,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      token: signToken(session),
      user: {
        uid: session.uid,
        role: session.role,
        username: session.username,
        displayName: session.displayName,
        officerId: officer.id,
        avatarUrl: officer.avatarUrl,
        permissions: session.permissions,
      },
    });
    return;
  }

  // 2b. Check Monitoring accounts (Kepala Kantor & Kepala Seksi — setup by Admin)
  const monitor = store.monitors.find(
    (m) => m.username && safeEqualText(m.username, identifier)
  );
  if (monitor && verifyPassword(password, monitor.passwordSalt, monitor.passwordHash)) {
    if (!monitor.accountActive) {
      res.status(403).json({
        error: 'Akun monitoring Anda sedang dinonaktifkan oleh Admin.',
      });
      return;
    }
    const session: SessionPayload = {
      uid: `monitor:${monitor.id}`,
      role: 'monitoring',
      username: monitor.username,
      displayName: monitor.name,
      monitorId: monitor.id,
      monitoringScope: monitor.scope,
      assignedSection: monitor.scope === 'kepala_kantor' ? '' : monitor.assignedSection,
      title: monitor.title,
      permissions: { ...EMPTY_PERMISSIONS, exportReports: true },
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      token: signToken(session),
      user: {
        uid: session.uid,
        role: session.role,
        username: session.username,
        displayName: session.displayName,
        monitorId: monitor.id,
        monitoringScope: monitor.scope,
        assignedSection: session.assignedSection,
        title: monitor.title,
        permissions: session.permissions,
      },
    });
    return;
  }

  // 3. Check Satker accounts (self-registered, MUST be approved by Admin!)
  const satker = store.satkers.find(
    (s) =>
      (s.username && safeEqualText(s.username, identifier)) ||
      (s.picEmail && safeEqualText(s.picEmail.toLowerCase(), identifier))
  );
  if (satker && verifyPassword(password, satker.passwordSalt, satker.passwordHash)) {
    if (satker.approvalStatus === 'pending') {
      res.status(403).json({
        error:
          'Pendaftaran satuan kerja Anda masih menunggu persetujuan Admin. Anda dapat masuk setelah Admin menyetujui akun Anda.',
        code: 'SATKER_PENDING',
      });
      return;
    }
    if (satker.approvalStatus === 'rejected') {
      const note = satker.approvalNote ? ` Catatan: ${satker.approvalNote}` : '';
      res.status(403).json({
        error: `Pendaftaran satuan kerja Anda ditolak oleh Admin.${note}`,
        code: 'SATKER_REJECTED',
      });
      return;
    }
    const session: SessionPayload = {
      uid: `satker:${satker.id}`,
      role: 'satker',
      username: satker.username || satker.picEmail || satker.code.toLowerCase(),
      displayName: satker.picName,
      satkerId: satker.id,
      permissions: EMPTY_PERMISSIONS,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      token: signToken(session),
      user: {
        uid: session.uid,
        role: session.role,
        username: session.username,
        displayName: session.displayName,
        satkerId: satker.id,
        satkerCode: satker.code,
        satkerName: satker.name,
        permissions: session.permissions,
      },
    });
    return;
  }

  res.status(401).json({
    error: 'User/email atau password salah. Pastikan akun Anda sudah terdaftar dan aktif.',
  });
});

app.post('/api/auth/register-satker', (req, res) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(`reg:${clientIp}`, 12, 60_000)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan pendaftaran. Tunggu sebentar.' });
    return;
  }

  const code = normalizeSatkerCode(req.body?.code);
  const name = clamp(req.body?.name, 140);
  const ministry = clamp(req.body?.ministry || 'Instansi Pemerintah', 140);
  const region = clamp(req.body?.region || 'Indonesia', 80);
  const picName = clamp(req.body?.picName, 100);
  const picWhatsapp = normalizeWhatsapp(req.body?.picWhatsapp);
  const picEmail = clamp(req.body?.email, 160).toLowerCase();
  const username = normalizeUsername(req.body?.username || code.toLowerCase());
  const password = String(req.body?.password ?? '');

  if (code.length < 3) {
    res.status(400).json({ error: 'Kode satker minimal 3 karakter (huruf kapital/angka).' });
    return;
  }
  if (name.length < 3 || picName.length < 2) {
    res.status(400).json({ error: 'Lengkapi nama satuan kerja dan nama PIC.' });
    return;
  }
  if (!isValidWa(picWhatsapp)) {
    res.status(400).json({ error: 'Nomor WhatsApp PIC harus valid (9–15 digit angka).' });
    return;
  }
  if (picEmail && !isValidEmail(picEmail)) {
    res.status(400).json({ error: 'Format email tidak valid.' });
    return;
  }
  if (username.length < 3) {
    res.status(400).json({ error: 'Username login minimal 3 karakter.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }

  // Prevent colliding with Admin username or existing CSO/Satker
  const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
  if (
    (envUser && username === envUser) ||
    (store.adminAccount && username === store.adminAccount.username) ||
    store.officers.some((o) => o.username === username) ||
    store.satkers.some((s) => s.username === username)
  ) {
    res.status(409).json({ error: 'Username sudah digunakan. Silakan pilih username lain.' });
    return;
  }
  if (store.satkers.some((s) => s.code === code)) {
    res.status(409).json({ error: `Kode satker ${code} sudah terdaftar.` });
    return;
  }
  if (picEmail && store.satkers.some((s) => s.picEmail.toLowerCase() === picEmail)) {
    res.status(409).json({ error: 'Email ini sudah terdaftar pada satuan kerja lain.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const now = Date.now();
  const created: StoredSatker = {
    id: makeId('stk'),
    code,
    name,
    ministry,
    region,
    picName,
    picWhatsapp,
    picEmail,
    username,
    passwordSalt: salt,
    passwordHash: hash,
    approvalStatus: 'pending',
    approvalNote: '',
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  store.satkers.push(created);
  saveStore(store);

  res.status(201).json({
    message:
      'Registrasi satuan kerja berhasil dikirim. Akun Anda sedang menunggu persetujuan Admin sebelum dapat digunakan untuk masuk.',
    satker: sanitizeSatker(created, false),
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const perms = getFreshSessionPermissions(session);

  if (session.role === 'cso' && session.officerId) {
    const officer = store.officers.find((o) => o.id === session.officerId);
    if (!officer || !officer.accountActive) {
      res.status(401).json({ error: 'Akun CSO sudah tidak aktif.' });
      return;
    }
    res.json({
      user: {
        uid: session.uid,
        role: 'cso',
        username: officer.username,
        displayName: officer.name,
        officerId: officer.id,
        avatarUrl: officer.avatarUrl,
        permissions: perms,
      },
    });
    return;
  }

  if (session.role === 'monitoring' && session.monitorId) {
    const monitor = store.monitors.find((m) => m.id === session.monitorId);
    if (!monitor || !monitor.accountActive) {
      res.status(401).json({ error: 'Akun monitoring sudah tidak aktif.' });
      return;
    }
    res.json({
      user: {
        uid: session.uid,
        role: 'monitoring',
        username: monitor.username,
        displayName: monitor.name,
        monitorId: monitor.id,
        monitoringScope: monitor.scope,
        assignedSection: monitor.scope === 'kepala_kantor' ? '' : monitor.assignedSection,
        title: monitor.title,
        permissions: { ...EMPTY_PERMISSIONS, exportReports: true },
      },
    });
    return;
  }

  if (session.role === 'satker' && session.satkerId) {
    const satker = store.satkers.find((s) => s.id === session.satkerId);
    if (!satker || satker.approvalStatus !== 'approved') {
      res.status(401).json({ error: 'Akses satker belum aktif atau dicabut.' });
      return;
    }
    res.json({
      user: {
        uid: session.uid,
        role: 'satker',
        username: satker.username,
        displayName: satker.picName,
        satkerId: satker.id,
        satkerCode: satker.code,
        satkerName: satker.name,
        permissions: EMPTY_PERMISSIONS,
      },
    });
    return;
  }

  res.json({
    user: {
      uid: session.uid,
      role: 'admin',
      username: session.username,
      displayName: session.displayName,
      permissions: ADMIN_PERMISSIONS,
    },
  });
});

app.put('/api/admin/credentials', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat mengubah kredensial utama.' });
    return;
  }
  if (isEnvAdminConfigured()) {
    res.status(400).json({
      error: 'Kredensial admin dikelola melalui Secrets (ADMIN_USERNAME & ADMIN_PASSWORD). Ubah nilainya di panel Secrets.',
    });
    return;
  }
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password ?? '');
  if (username.length < 3 || password.length < 6) {
    res.status(400).json({ error: 'Username minimal 3 karakter dan password minimal 6 karakter.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  store.adminAccount = {
    username,
    passwordSalt: salt,
    passwordHash: hash,
    updatedAt: Date.now(),
  };
  saveStore(store);
  res.json({ message: 'Kredensial admin berhasil diperbarui.' });
});

// ---- Dashboard Data Endpoint (Role-Scoped) ----
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const perms = getFreshSessionPermissions(session);

  if (session.role === 'admin') {
    res.json({
      officers: store.officers.map((o) => sanitizeOfficer(o, true)),
      monitors: store.monitors.map(sanitizeMonitor),
      satkers: store.satkers.map((s) => sanitizeSatker(s, true)),
      tickets: [...store.tickets]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(sanitizeTicketSummary),
      appointments: [...store.appointments].sort((a, b) =>
        a.preferredDate.localeCompare(b.preferredDate) || b.updatedAt - a.updatedAt
      ),
      templates: store.templates,
      permissions: ADMIN_PERMISSIONS,
    });
    return;
  }

  if (session.role === 'monitoring') {
    const monitor = session.monitorId
      ? store.monitors.find((m) => m.id === session.monitorId)
      : null;
    if (!monitor || !monitor.accountActive) {
      res.status(401).json({ error: 'Akun monitoring tidak aktif.' });
      return;
    }
    const matchesSection = (cat: ServiceCategory) =>
      monitor.scope === 'kepala_kantor' || !monitor.assignedSection
        ? true
        : cat === monitor.assignedSection;

    const scopedTickets = store.tickets
      .filter((t) => matchesSection(t.category))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(sanitizeTicketSummary);

    const scopedAppointments = store.appointments
      .filter((a) => matchesSection(a.category))
      .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate) || b.updatedAt - a.updatedAt);

    res.json({
      officers: store.officers.map((o) => sanitizeOfficer(o, false)),
      satkers: store.satkers
        .filter((s) => s.approvalStatus === 'approved')
        .map((s) => sanitizeSatker(s, false)),
      tickets: scopedTickets,
      appointments: scopedAppointments,
      templates: [],
      permissions: { ...EMPTY_PERMISSIONS, exportReports: true },
    });
    return;
  }

  if (session.role === 'cso') {
    const visibleTickets = store.tickets
      .filter((t) => perms.viewAllTickets || t.csoId === session.officerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(sanitizeTicketSummary);

    const visibleAppointments = store.appointments
      .filter((a) => perms.viewAllTickets || a.csoId === session.officerId)
      .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate) || b.updatedAt - a.updatedAt);

    res.json({
      officers: store.officers.map((o) => sanitizeOfficer(o, o.id === session.officerId)),
      satkers: store.satkers
        .filter((s) => s.approvalStatus === 'approved')
        .map((s) => sanitizeSatker(s, false)),
      tickets: visibleTickets,
      appointments: visibleAppointments,
      templates: store.templates,
      permissions: perms,
    });
    return;
  }

  // Satker role: strictly own satker + own tickets + own appointments + public CSO list (no credentials!)
  const ownSatker = store.satkers.find((s) => s.id === session.satkerId);
  const ownTickets = store.tickets
    .filter((t) => t.satkerId === session.satkerId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(sanitizeTicketSummary);
  const ownAppointments = store.appointments
    .filter((a) => a.satkerId === session.satkerId)
    .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate) || b.updatedAt - a.updatedAt);

  res.json({
    officers: store.officers.map((o) => sanitizeOfficer(o, false)),
    satkers: ownSatker ? [sanitizeSatker(ownSatker, false)] : [],
    tickets: ownTickets,
    appointments: ownAppointments,
    templates: [],
    permissions: EMPTY_PERMISSIONS,
  });
});

// ---- Demo Seed (Admin only, once-guarded, NO hardcoded CSO passwords) ----
app.post('/api/seed-demo', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat memuat data contoh.' });
    return;
  }
  if (store.officers.length > 0 || store.satkers.length > 0) {
    res.status(409).json({ error: 'Data awal sudah tersedia di ruang kerja.' });
    return;
  }

  const now = Date.now();
  const o1: StoredOfficer = {
    id: makeId('cso'),
    name: 'Sari Wulandari',
    nip: '199204152018012001',
    roleTitle: 'CSO Seksi Veraki',
    whatsapp: '6281298001101',
    teamsUrl: '',
    specialty: 'Seksi Veraki (LPJ, Rekon dan LK)',
    shift: 'Senin–Jumat · 08.00–16.00',
    status: 'aktif',
    avatarUrl: AVATAR_SARI,
    username: '',
    passwordSalt: '',
    passwordHash: '',
    accountActive: false,
    permissions: { ...DEFAULT_CSO_PERMISSIONS, viewAllTickets: true, manageSatker: true },
    createdAt: now,
    updatedAt: now,
  };
  const o2: StoredOfficer = {
    id: makeId('cso'),
    name: 'Budi Santoso',
    nip: '198911032015021004',
    roleTitle: 'CSO Seksi PDMS & Bank',
    whatsapp: '6281298001102',
    teamsUrl: '',
    specialty: 'Seksi PDMS (Pencairan Dana)',
    shift: 'Senin–Jumat · 08.00–16.00',
    status: 'aktif',
    avatarUrl: AVATAR_BUDI,
    username: '',
    passwordSalt: '',
    passwordHash: '',
    accountActive: false,
    permissions: { ...DEFAULT_CSO_PERMISSIONS },
    createdAt: now,
    updatedAt: now,
  };
  const o3: StoredOfficer = {
    id: makeId('cso'),
    name: 'Siti Rahmawati',
    nip: '199406222019032007',
    roleTitle: 'CSO Seksi Bank & Aplikasi',
    whatsapp: '6281298001103',
    teamsUrl: '',
    specialty: 'Seksi Bank (Rekening dan TKD)',
    shift: 'Senin–Jumat · 09.00–17.00',
    status: 'sibuk',
    avatarUrl: AVATAR_SITI,
    username: '',
    passwordSalt: '',
    passwordHash: '',
    accountActive: false,
    permissions: { ...DEFAULT_CSO_PERMISSIONS, manageTemplates: true },
    createdAt: now,
    updatedAt: now,
  };

  const s1: StoredSatker = {
    id: makeId('stk'),
    code: '410234',
    name: 'Balai Besar Wilayah Sungai Ciliwung',
    ministry: 'Kementerian Pekerjaan Umum',
    region: 'DKI Jakarta',
    picName: 'Hendra Wijaya',
    picWhatsapp: '6281311223344',
    picEmail: 'hendra.w@bbwsc.go.id',
    username: 'bbwsc',
    passwordSalt: '',
    passwordHash: '',
    approvalStatus: 'approved',
    approvalNote: 'Terverifikasi Admin',
    approvedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  const s2: StoredSatker = {
    id: makeId('stk'),
    code: '520118',
    name: 'Dinas Pendidikan Provinsi Jawa Barat',
    ministry: 'Pemerintah Provinsi Jawa Barat',
    region: 'Bandung',
    picName: 'Dewi Lestari',
    picWhatsapp: '6281322334455',
    picEmail: 'dewi.l@disdikjabar.go.id',
    username: 'disdikjabar',
    passwordSalt: '',
    passwordHash: '',
    approvalStatus: 'approved',
    approvalNote: 'Terverifikasi Admin',
    approvedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  const s3: StoredSatker = {
    id: makeId('stk'),
    code: '630445',
    name: 'Rumah Sakit Umum Dr. Sardjito',
    ministry: 'Kementerian Kesehatan',
    region: 'DI Yogyakarta',
    picName: 'dr. Arif Nugroho',
    picWhatsapp: '6281333445566',
    picEmail: 'keuangan@sardjito.go.id',
    username: 'sardjito',
    passwordSalt: '',
    passwordHash: '',
    approvalStatus: 'approved',
    approvalNote: 'Terverifikasi Admin',
    approvedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  const sPending: StoredSatker = {
    id: makeId('stk'),
    code: '310889',
    name: 'Kantor Wilayah Kemenag Jawa Timur',
    ministry: 'Kementerian Agama',
    region: 'Surabaya',
    picName: 'Nurul Hidayah',
    picWhatsapp: '6281344556677',
    picEmail: 'perencanaan@jatim-kemenag.go.id',
    username: 'kemenagjatim',
    passwordSalt: '',
    passwordHash: '',
    approvalStatus: 'pending',
    approvalNote: '',
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const year = new Date().getFullYear();
  const tickets: StoredTicket[] = [
    {
      id: makeId('tkt'),
      ticketCode: `KSL-${year}-001`,
      satkerId: s1.id,
      satkerCode: s1.code,
      satkerName: s1.name,
      picName: s1.picName,
      picWhatsapp: s1.picWhatsapp,
      subject: 'Rekonsiliasi LPJ Bendahara & Laporan Keuangan',
      description: 'Mohon panduan penyelesaian selisih saldo LPJ Bendahara sebelum batas kirim LK.',
      category: 'Seksi Veraki (LPJ, Rekon dan LK)',
      priority: 'tinggi',
      status: 'diproses',
      channel: 'whatsapp',
      csoId: o1.id,
      csoName: o1.name,
      csoWhatsapp: o1.whatsapp,
      lastMessagePreview: 'Selamat pagi, data rekon LPJ sudah siap kami kirimkan melalui WA CSO.',
      waRedirectCount: 2,
      messages: [
        {
          id: makeId('msg'),
          senderType: 'satker',
          senderName: s1.picName,
          text: 'Selamat pagi, data rekon LPJ sudah siap kami kirimkan melalui WA CSO.',
          viaWhatsapp: true,
          createdAt: now - 3600_000,
        },
      ],
      createdAt: now - 3600_000,
      updatedAt: now - 1800_000,
    },
    {
      id: makeId('tkt'),
      ticketCode: `KSL-${year}-002`,
      satkerId: s2.id,
      satkerCode: s2.code,
      satkerName: s2.name,
      picName: s2.picName,
      picWhatsapp: s2.picWhatsapp,
      subject: 'Validasi pengajuan SPM pencairan dana LS',
      description: 'Mohon pengecekan status penolakan SPM LS belanja barang pada antrean pencairan dana.',
      category: 'Seksi PDMS (Pencairan Dana)',
      priority: 'mendesak',
      status: 'menunggu',
      channel: 'portal_satker',
      csoId: o2.id,
      csoName: o2.name,
      csoWhatsapp: o2.whatsapp,
      lastMessagePreview: 'Mohon prioritas pengecekan SPM nomor 24099 agar SP2D dapat terbit hari ini.',
      waRedirectCount: 1,
      messages: [
        {
          id: makeId('msg'),
          senderType: 'satker',
          senderName: s2.picName,
          text: 'Mohon prioritas pengecekan SPM nomor 24099 agar SP2D dapat terbit hari ini.',
          viaWhatsapp: false,
          createdAt: now - 7200_000,
        },
      ],
      createdAt: now - 7200_000,
      updatedAt: now - 3000_000,
    },
    {
      id: makeId('tkt'),
      ticketCode: `KSL-${year}-003`,
      satkerId: s3.id,
      satkerCode: s3.code,
      satkerName: s3.name,
      picName: s3.picName,
      picWhatsapp: s3.picWhatsapp,
      subject: 'Pembukaan rekening bendahara & penyaluran TKD',
      description: 'Konfirmasi kelengkapan dokumen persetujuan rekening virtual serta jadwal TKD.',
      category: 'Seksi Bank (Rekening dan TKD)',
      priority: 'normal',
      status: 'eskalasi',
      channel: 'live_chat',
      csoId: o3.id,
      csoName: o3.name,
      csoWhatsapp: o3.whatsapp,
      lastMessagePreview: 'Surat permohonan rekening sudah kami siapkan untuk dikirim via WA.',
      waRedirectCount: 3,
      messages: [
        {
          id: makeId('msg'),
          senderType: 'satker',
          senderName: s3.picName,
          text: 'Surat permohonan rekening sudah kami siapkan untuk dikirim via WA.',
          viaWhatsapp: true,
          createdAt: now - 12_000_000,
        },
      ],
      createdAt: now - 12_000_000,
      updatedAt: now - 6000_000,
    },
  ];

  const templates: StoredTemplate[] = [
    {
      id: makeId('tpl'),
      title: 'Sapaan Awal CSO KPPN Garut',
      category: 'Umum',
      content:
        'Wilujeng sumping di Layanan Konsultasi Satuan Kerja KPPN Garut (SawalaCSO). Permintaan Anda telah kami catat dan sedang kami tinjau. Mohon kirimkan lampiran pendukung jika diperlukan.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: makeId('tpl'),
      title: 'Konfirmasi Dokumen Pencairan Dana',
      category: 'Seksi PDMS (Pencairan Dana)',
      content:
        'Untuk mempercepat penelaahan SPM/pencairan dana, mohon kirimkan nomor register SPM beserta uraian kendala melalui WhatsApp ini.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: makeId('tpl'),
      title: 'Konfirmasi Tiket Selesai',
      category: 'Seksi Veraki (LPJ, Rekon dan LK)',
      content:
        'Konsultasi Anda telah selesai kami tindak lanjuti. Bila masih ada pertanyaan terkait LPJ, rekon, atau LK satuan kerja Anda, silakan membalas dengan menyertakan nomor tiket.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  store.officers = [o1, o2, o3];
  store.satkers = [s1, s2, s3, sPending];
  store.tickets = tickets;
  store.templates = templates;
  store.seeded = true;
  saveStore(store);

  res.status(201).json({ message: 'Data contoh berhasil dimuat.' });
});

// ---- CSO Officer Management (Admin creates credentials & permissions) ----
app.post('/api/officers', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menambahkan petugas CSO.' });
    return;
  }

  const name = clamp(req.body?.name, 100);
  const nip = clamp(req.body?.nip, 30);
  const roleTitle = clamp(req.body?.roleTitle || 'Petugas CSO Konsultasi', 80);
  const whatsapp = normalizeWhatsapp(req.body?.whatsapp);
  const teamsUrl = normalizeHttpsUrl(req.body?.teamsUrl);
  const specialty = normalizeOfficerSpecialty(req.body?.specialty, 'Seksi PDMS (Pencairan Dana)');
  const shift = clamp(req.body?.shift || 'Senin–Jumat · 08.00–16.00', 60);
  const status = OFFICER_STATUSES.includes(req.body?.status) ? req.body.status : 'aktif';
  const avatarUrl = clamp(req.body?.avatarUrl, 500);
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password ?? '');
  const accountActive = req.body?.accountActive !== false;
  const permissions = sanitizePermissions(req.body?.permissions);

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama petugas minimal 2 karakter.' });
    return;
  }
  if (!isValidWa(whatsapp)) {
    res.status(400).json({ error: 'Nomor WhatsApp petugas harus valid (9–15 digit angka).' });
    return;
  }
  if (!isValidHttpsUrl(teamsUrl)) {
    res.status(400).json({ error: 'Link Microsoft Teams harus berupa tautan https:// yang valid.' });
    return;
  }

  if (username) {
    const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
    if (
      (envUser && username === envUser) ||
      (store.adminAccount && username === store.adminAccount.username) ||
      store.officers.some((o) => o.username === username) ||
      store.satkers.some((s) => s.username === username)
    ) {
      res.status(409).json({ error: 'Username petugas sudah digunakan akun lain.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password awal petugas CSO minimal 6 karakter.' });
      return;
    }
  }

  const creds = username && password ? hashPassword(password) : { salt: '', hash: '' };
  const now = Date.now();
  const officer: StoredOfficer = {
    id: makeId('cso'),
    name,
    nip,
    roleTitle,
    whatsapp,
    teamsUrl,
    specialty,
    shift,
    status,
    avatarUrl,
    username,
    passwordSalt: creds.salt,
    passwordHash: creds.hash,
    accountActive: Boolean(username && creds.hash && accountActive),
    permissions,
    createdAt: now,
    updatedAt: now,
  };

  store.officers.push(officer);
  saveStore(store);
  res.status(201).json({ officer: sanitizeOfficer(officer, true) });
});

app.put('/api/officers/:id', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat mengubah data dan hak akses CSO.' });
    return;
  }

  const officer = store.officers.find((o) => o.id === req.params.id);
  if (!officer) {
    res.status(404).json({ error: 'Petugas CSO tidak ditemukan.' });
    return;
  }

  const name = clamp(req.body?.name ?? officer.name, 100);
  const whatsapp = normalizeWhatsapp(req.body?.whatsapp ?? officer.whatsapp);
  const teamsUrl =
    req.body?.teamsUrl !== undefined ? normalizeHttpsUrl(req.body.teamsUrl) : officer.teamsUrl || '';
  const username = req.body?.username !== undefined ? normalizeUsername(req.body.username) : officer.username;
  const newPassword = String(req.body?.password ?? '');

  if (name.length < 2 || !isValidWa(whatsapp)) {
    res.status(400).json({ error: 'Nama atau nomor WhatsApp petugas tidak valid.' });
    return;
  }
  if (!isValidHttpsUrl(teamsUrl)) {
    res.status(400).json({ error: 'Link Microsoft Teams harus berupa tautan https:// yang valid.' });
    return;
  }

  if (username && username !== officer.username) {
    const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
    if (
      (envUser && username === envUser) ||
      (store.adminAccount && username === store.adminAccount.username) ||
      store.officers.some((o) => o.id !== officer.id && o.username === username) ||
      store.satkers.some((s) => s.username === username)
    ) {
      res.status(409).json({ error: 'Username sudah dipakai oleh akun lain.' });
      return;
    }
  }

  if (newPassword && newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }

  officer.name = name;
  officer.nip = clamp(req.body?.nip ?? officer.nip, 30);
  officer.roleTitle = clamp(req.body?.roleTitle ?? officer.roleTitle, 80);
  officer.whatsapp = whatsapp;
  officer.teamsUrl = teamsUrl;
  if (OFFICER_SPECIALTIES.includes(req.body?.specialty)) officer.specialty = req.body.specialty;
  officer.shift = clamp(req.body?.shift ?? officer.shift, 60);
  if (OFFICER_STATUSES.includes(req.body?.status)) officer.status = req.body.status;
  if (req.body?.avatarUrl !== undefined) officer.avatarUrl = clamp(req.body.avatarUrl, 500);
  officer.username = username;

  if (newPassword) {
    const creds = hashPassword(newPassword);
    officer.passwordSalt = creds.salt;
    officer.passwordHash = creds.hash;
  }

  if (req.body?.accountActive !== undefined) {
    officer.accountActive = Boolean(req.body.accountActive && officer.username && officer.passwordHash);
  }
  if (req.body?.permissions) {
    officer.permissions = sanitizePermissions(req.body.permissions);
  }
  officer.updatedAt = Date.now();

  // Keep denormalized CSO info in open tickets fresh
  store.tickets.forEach((t) => {
    if (t.csoId === officer.id) {
      t.csoName = officer.name;
      t.csoWhatsapp = officer.whatsapp;
    }
  });

  saveStore(store);
  res.json({ officer: sanitizeOfficer(officer, true) });
});

app.patch('/api/officers/:id/status', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const officer = store.officers.find((o) => o.id === req.params.id);
  if (!officer) {
    res.status(404).json({ error: 'Petugas CSO tidak ditemukan.' });
    return;
  }
  if (session.role !== 'admin' && session.officerId !== officer.id) {
    res.status(403).json({ error: 'Anda tidak berwenang mengubah status petugas ini.' });
    return;
  }
  const status = req.body?.status;
  if (!OFFICER_STATUSES.includes(status)) {
    res.status(400).json({ error: 'Status petugas tidak valid.' });
    return;
  }
  officer.status = status;
  officer.updatedAt = Date.now();
  saveStore(store);
  res.json({ officer: sanitizeOfficer(officer, session.role === 'admin' || session.officerId === officer.id) });
});

app.delete('/api/officers/:id', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menghapus petugas CSO.' });
    return;
  }
  store.officers = store.officers.filter((o) => o.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// ---- Monitoring Accounts CRUD (Kepala Kantor & Kepala Seksi — Admin only) ----
function isUsernameTaken(username: string, excludeMonitorId?: string): boolean {
  if (!username) return false;
  if (store.adminAccount?.username === username) return true;
  if (isEnvAdminConfigured() && normalizeUsername(process.env.ADMIN_USERNAME) === username) return true;
  if (store.officers.some((o) => o.username === username)) return true;
  if (store.satkers.some((s) => s.username === username)) return true;
  if (store.monitors.some((m) => m.id !== excludeMonitorId && m.username === username)) return true;
  return false;
}

app.post('/api/monitors', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menambahkan akun monitoring pimpinan.' });
    return;
  }
  const name = clamp(req.body?.name, 100);
  const nip = clamp(req.body?.nip, 30);
  const scope: MonitoringScope = req.body?.scope === 'kepala_kantor' ? 'kepala_kantor' : 'kepala_seksi';
  const title = clamp(
    req.body?.title || (scope === 'kepala_kantor' ? 'Kepala KPPN Garut' : 'Kepala Seksi'),
    100
  );
  const assignedSection: ServiceCategory | '' =
    scope === 'kepala_kantor'
      ? ''
      : req.body?.assignedSection
      ? normalizeCategory(req.body.assignedSection, 'Konsultasi Lainnya')
      : '';
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password ?? '');
  const accountActive = req.body?.accountActive !== false;

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama pejabat monitoring minimal 2 karakter.' });
    return;
  }
  if (username.length < 3) {
    res.status(400).json({ error: 'Username login minimal 3 karakter.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }
  if (isUsernameTaken(username)) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const now = Date.now();
  const created: StoredMonitor = {
    id: makeId('mon'),
    name,
    nip,
    title,
    scope,
    assignedSection,
    username,
    passwordSalt: salt,
    passwordHash: hash,
    accountActive,
    createdAt: now,
    updatedAt: now,
  };
  store.monitors.push(created);
  saveStore(store);
  res.status(201).json({ monitor: sanitizeMonitor(created) });
});

app.put('/api/monitors/:id', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat mengubah akun monitoring pimpinan.' });
    return;
  }
  const monitor = store.monitors.find((m) => m.id === req.params.id);
  if (!monitor) {
    res.status(404).json({ error: 'Akun monitoring tidak ditemukan.' });
    return;
  }
  const name = clamp(req.body?.name ?? monitor.name, 100);
  const scope: MonitoringScope =
    req.body?.scope === 'kepala_kantor'
      ? 'kepala_kantor'
      : req.body?.scope === 'kepala_seksi'
      ? 'kepala_seksi'
      : monitor.scope;
  const username = req.body?.username !== undefined ? normalizeUsername(req.body.username) : monitor.username;
  const password = String(req.body?.password ?? '');

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama pejabat monitoring minimal 2 karakter.' });
    return;
  }
  if (username.length < 3) {
    res.status(400).json({ error: 'Username login minimal 3 karakter.' });
    return;
  }
  if (isUsernameTaken(username, monitor.id)) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
    return;
  }
  if (password && password.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }

  monitor.name = name;
  monitor.nip = clamp(req.body?.nip ?? monitor.nip, 30);
  monitor.scope = scope;
  monitor.title = clamp(req.body?.title ?? monitor.title, 100);
  monitor.assignedSection =
    scope === 'kepala_kantor'
      ? ''
      : req.body?.assignedSection !== undefined
      ? req.body.assignedSection
        ? normalizeCategory(req.body.assignedSection, 'Konsultasi Lainnya')
        : ''
      : monitor.assignedSection;
  monitor.username = username;
  if (typeof req.body?.accountActive === 'boolean') {
    monitor.accountActive = req.body.accountActive;
  }
  if (password) {
    const { salt, hash } = hashPassword(password);
    monitor.passwordSalt = salt;
    monitor.passwordHash = hash;
  }
  monitor.updatedAt = Date.now();
  saveStore(store);
  res.json({ monitor: sanitizeMonitor(monitor) });
});

app.delete('/api/monitors/:id', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menghapus akun monitoring pimpinan.' });
    return;
  }
  store.monitors = store.monitors.filter((m) => m.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// ---- Satker Management & Admin Approval ----
app.post('/api/satker/:id/approval', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menyetujui atau menolak registrasi Satker.' });
    return;
  }
  const satker = store.satkers.find((s) => s.id === req.params.id);
  if (!satker) {
    res.status(404).json({ error: 'Data satuan kerja tidak ditemukan.' });
    return;
  }
  const status = req.body?.status as ApprovalStatus;
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Status persetujuan tidak valid.' });
    return;
  }
  satker.approvalStatus = status;
  satker.approvalNote = clamp(req.body?.note || '', 240);
  satker.approvedAt = status === 'approved' ? Date.now() : null;
  satker.updatedAt = Date.now();
  saveStore(store);
  res.json({ satker: sanitizeSatker(satker, true) });
});

app.post('/api/satker', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageSatker) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses menambah satuan kerja.' });
    return;
  }

  const code = normalizeSatkerCode(req.body?.code);
  const name = clamp(req.body?.name, 140);
  const picWhatsapp = normalizeWhatsapp(req.body?.picWhatsapp);
  const username = normalizeUsername(req.body?.username || code.toLowerCase());
  const password = String(req.body?.password ?? '');

  if (code.length < 3 || name.length < 2 || !isValidWa(picWhatsapp)) {
    res.status(400).json({ error: 'Kode satker, nama, dan nomor WhatsApp wajib valid.' });
    return;
  }
  if (store.satkers.some((s) => s.code === code)) {
    res.status(409).json({ error: `Kode satker ${code} sudah terdaftar.` });
    return;
  }
  const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
  if (
    username &&
    ((envUser && username === envUser) ||
      (store.adminAccount && username === store.adminAccount.username) ||
      store.officers.some((o) => o.username === username) ||
      store.satkers.some((s) => s.username === username))
  ) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain. Pilih username berbeda.' });
    return;
  }
  if (password && password.length < 6) {
    res.status(400).json({ error: 'Password minimal 6 karakter.' });
    return;
  }

  const creds = password.length >= 6 ? hashPassword(password) : { salt: '', hash: '' };
  const now = Date.now();
  const satker: StoredSatker = {
    id: makeId('stk'),
    code,
    name,
    ministry: clamp(req.body?.ministry || 'Instansi Pemerintah', 140),
    region: clamp(req.body?.region || 'Indonesia', 80),
    picName: clamp(req.body?.picName || 'PIC Satker', 100),
    picWhatsapp,
    picEmail: clamp(req.body?.picEmail || '', 160).toLowerCase(),
    username,
    passwordSalt: creds.salt,
    passwordHash: creds.hash,
    approvalStatus: 'approved',
    approvalNote: 'Ditambahkan langsung oleh Admin',
    approvedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  store.satkers.push(satker);
  saveStore(store);
  res.status(201).json({ satker: sanitizeSatker(satker, req.session!.role === 'admin') });
});

app.put('/api/satker/:id', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageSatker) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses mengubah satuan kerja.' });
    return;
  }
  const satker = store.satkers.find((s) => s.id === req.params.id);
  if (!satker) {
    res.status(404).json({ error: 'Satuan kerja tidak ditemukan.' });
    return;
  }
  const code = normalizeSatkerCode(req.body?.code ?? satker.code);
  const picWhatsapp = normalizeWhatsapp(req.body?.picWhatsapp ?? satker.picWhatsapp);
  if (code.length < 3 || !isValidWa(picWhatsapp)) {
    res.status(400).json({ error: 'Kode satker atau nomor WhatsApp tidak valid.' });
    return;
  }
  if (store.satkers.some((s) => s.id !== satker.id && s.code === code)) {
    res.status(409).json({ error: `Kode satker ${code} sudah dipakai satuan kerja lain.` });
    return;
  }
  if (req.session!.role === 'admin' && req.body?.username !== undefined) {
    const nextUser = normalizeUsername(req.body.username);
    if (nextUser && nextUser !== satker.username) {
      const envUser = normalizeUsername(process.env.ADMIN_USERNAME);
      if (
        (envUser && nextUser === envUser) ||
        (store.adminAccount && nextUser === store.adminAccount.username) ||
        store.officers.some((o) => o.username === nextUser) ||
        store.satkers.some((s) => s.id !== satker.id && s.username === nextUser)
      ) {
        res.status(409).json({ error: 'Username sudah dipakai oleh akun lain.' });
        return;
      }
      satker.username = nextUser;
    }
  }
  const newPassword = req.body?.password !== undefined ? String(req.body.password) : '';
  if (newPassword && newPassword.length < 6 && req.session!.role === 'admin') {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }
  satker.code = code;
  satker.name = clamp(req.body?.name ?? satker.name, 140);
  satker.ministry = clamp(req.body?.ministry ?? satker.ministry, 140);
  satker.region = clamp(req.body?.region ?? satker.region, 80);
  satker.picName = clamp(req.body?.picName ?? satker.picName, 100);
  satker.picWhatsapp = picWhatsapp;
  satker.picEmail = clamp(req.body?.picEmail ?? satker.picEmail, 160).toLowerCase();
  if (newPassword && newPassword.length >= 6 && req.session!.role === 'admin') {
    const creds = hashPassword(newPassword);
    satker.passwordSalt = creds.salt;
    satker.passwordHash = creds.hash;
  }
  satker.updatedAt = Date.now();
  saveStore(store);
  res.json({ satker: sanitizeSatker(satker, req.session!.role === 'admin') });
});

app.delete('/api/satker/:id', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageSatker) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses menghapus satuan kerja.' });
    return;
  }
  store.satkers = store.satkers.filter((s) => s.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// ---- Tickets & Messages ----
app.post('/api/tickets', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  if (session.role === 'admin' || session.role === 'monitoring') {
    res.status(403).json({
      error:
        session.role === 'monitoring'
          ? 'Akun monitoring bersifat baca-saja dan tidak dapat membuat tiket.'
          : 'Fitur tambah tiket dinonaktifkan untuk Admin. Tiket diajukan melalui Portal Satker atau Petugas CSO.',
    });
    return;
  }
  const targetSatkerId =
    session.role === 'satker' ? session.satkerId : String(req.body?.satkerId ?? '');
  const satker = store.satkers.find((s) => s.id === targetSatkerId);
  if (!satker || (session.role === 'satker' && satker.approvalStatus !== 'approved')) {
    res.status(400).json({ error: 'Satuan kerja tidak valid atau belum disetujui Admin.' });
    return;
  }

  const category: ServiceCategory = normalizeCategory(req.body?.category, 'Konsultasi Lainnya');
  const officer =
    store.officers.find((o) => o.id === req.body?.csoId) ||
    store.officers.find((o) => o.status === 'aktif' && o.specialty === category) ||
    store.officers.find((o) => o.status === 'aktif' && o.specialty === 'Semua Konsultasi') ||
    store.officers[0];

  if (!officer) {
    res.status(400).json({ error: 'Belum ada petugas CSO yang tersedia.' });
    return;
  }

  const subject = clamp(req.body?.subject, 160);
  const description = clamp(req.body?.description, 2000);
  if (subject.length < 3 || description.length < 5) {
    res.status(400).json({ error: 'Perihal minimal 3 karakter dan uraian minimal 5 karakter.' });
    return;
  }

  const priority: TicketPriority = TICKET_PRIORITIES.includes(req.body?.priority)
    ? req.body.priority
    : 'normal';
  const channel: TicketChannel = TICKET_CHANNELS.includes(req.body?.channel)
    ? req.body.channel
    : session.role === 'satker'
    ? 'portal_satker'
    : 'live_chat';

  const year = new Date().getFullYear();
  const seq = String(store.tickets.length + 1).padStart(3, '0');
  const now = Date.now();
  const ticket: StoredTicket = {
    id: makeId('tkt'),
    ticketCode: `KSL-${year}-${seq}`,
    satkerId: satker.id,
    satkerCode: satker.code,
    satkerName: satker.name,
    picName: satker.picName,
    picWhatsapp: satker.picWhatsapp,
    subject,
    description,
    category,
    priority,
    status: 'menunggu',
    channel,
    csoId: officer.id,
    csoName: officer.name,
    csoWhatsapp: officer.whatsapp,
    lastMessagePreview: description.slice(0, 240),
    waRedirectCount: req.body?.initialWaRedirect ? 1 : 0,
    messages: [
      {
        id: makeId('msg'),
        senderType: 'satker',
        senderName: satker.picName,
        text: description,
        viaWhatsapp: Boolean(req.body?.initialWaRedirect || channel === 'whatsapp'),
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  store.tickets.push(ticket);
  saveStore(store);
  res.status(201).json({ ticket: sanitizeTicketSummary(ticket) });
});

app.patch('/api/tickets/:id', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const perms = getFreshSessionPermissions(session);
  const ticket = store.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Tiket tidak ditemukan.' });
    return;
  }
  if (session.role === 'satker' || session.role === 'monitoring') {
    res.status(403).json({
      error:
        session.role === 'monitoring'
          ? 'Akun monitoring bersifat baca-saja dan tidak dapat mengubah status tiket.'
          : 'Satker tidak dapat mengubah status atau petugas tiket.',
    });
    return;
  }
  if (!canAccessTicket(session, ticket) || (session.role === 'cso' && !perms.replyTickets)) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses memperbarui tiket ini.' });
    return;
  }
  if (ticket.status === 'selesai' && session.role !== 'admin') {
    res.status(403).json({ error: 'Tiket sudah selesai dan terkunci. Hubungi Admin untuk membuka kembali.' });
    return;
  }

  if (TICKET_STATUSES.includes(req.body?.status)) ticket.status = req.body.status;
  if (TICKET_PRIORITIES.includes(req.body?.priority)) ticket.priority = req.body.priority;
  if (req.body?.csoId && req.body.csoId !== ticket.csoId) {
    const newOfficer = store.officers.find((o) => o.id === req.body.csoId);
    if (newOfficer) {
      ticket.csoId = newOfficer.id;
      ticket.csoName = newOfficer.name;
      ticket.csoWhatsapp = newOfficer.whatsapp;
      ticket.messages.push({
        id: makeId('msg'),
        senderType: 'sistem',
        senderName: 'Sistem CRM',
        text: `Tiket dialihkan ke petugas CSO ${newOfficer.name}.`,
        viaWhatsapp: false,
        createdAt: Date.now(),
      });
    }
  }
  ticket.updatedAt = Date.now();
  saveStore(store);
  res.json({ ticket: sanitizeTicketSummary(ticket) });
});

app.get('/api/tickets/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const ticket = store.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Tiket tidak ditemukan.' });
    return;
  }
  if (!canAccessTicket(req.session!, ticket)) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke percakapan tiket ini.' });
    return;
  }
  res.json({ messages: ticket.messages });
});

app.post('/api/tickets/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const perms = getFreshSessionPermissions(session);
  const ticket = store.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Tiket tidak ditemukan.' });
    return;
  }
  if (!canAccessTicket(session, ticket)) {
    res.status(403).json({ error: 'Anda tidak memiliki akses mengirim pesan pada tiket ini.' });
    return;
  }
  if (session.role === 'monitoring') {
    res.status(403).json({ error: 'Akun monitoring bersifat baca-saja dan tidak dapat mengirim pesan.' });
    return;
  }
  if (session.role === 'cso' && !perms.replyTickets) {
    res.status(403).json({ error: 'Hak akses balas tiket tidak aktif untuk akun CSO Anda.' });
    return;
  }
  if (ticket.status === 'selesai' && session.role !== 'admin') {
    res.status(403).json({ error: 'Tiket sudah selesai dan terkunci.' });
    return;
  }

  const text = clamp(req.body?.text, 2000);
  if (!text) {
    res.status(400).json({ error: 'Isi pesan tidak boleh kosong.' });
    return;
  }

  const senderType: 'satker' | 'cso' | 'sistem' =
    session.role === 'satker'
      ? 'satker'
      : req.body?.senderType === 'satker' || req.body?.senderType === 'sistem'
      ? req.body.senderType
      : 'cso';
  const senderName =
    senderType === 'satker'
      ? ticket.picName
      : senderType === 'sistem'
      ? 'Catatan Internal'
      : session.displayName;
  const viaWhatsapp = Boolean(req.body?.viaWhatsapp);
  const now = Date.now();

  const msg: StoredMessage = {
    id: makeId('msg'),
    senderType,
    senderName,
    text,
    viaWhatsapp,
    createdAt: now,
  };
  ticket.messages.push(msg);
  ticket.lastMessagePreview = text.slice(0, 240);
  if (viaWhatsapp) ticket.waRedirectCount += 1;
  if (senderType === 'cso' && ticket.status === 'menunggu') ticket.status = 'diproses';
  ticket.updatedAt = now;
  saveStore(store);

  res.status(201).json({ message: msg, ticket: sanitizeTicketSummary(ticket) });
});

app.post('/api/tickets/:id/wa-redirect', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const ticket = store.tickets.find((t) => t.id === req.params.id);
  if (session.role === 'monitoring') {
    res.status(403).json({ error: 'Akun monitoring bersifat baca-saja.' });
    return;
  }
  if (!ticket || !canAccessTicket(session, ticket)) {
    res.status(404).json({ error: 'Tiket tidak ditemukan.' });
    return;
  }
  const targetLabel = clamp(req.body?.targetLabel || `CSO ${ticket.csoName}`, 100);
  const now = Date.now();
  const text = `Live chat dialihkan ke WhatsApp ${targetLabel}.`;
  ticket.messages.push({
    id: makeId('msg'),
    senderType: 'sistem',
    senderName: 'WhatsApp Gateway',
    text,
    viaWhatsapp: true,
    createdAt: now,
  });
  ticket.lastMessagePreview = text.slice(0, 240);
  ticket.waRedirectCount += 1;
  if (ticket.status === 'menunggu') ticket.status = 'diproses';
  ticket.updatedAt = now;
  saveStore(store);
  res.json({ ticket: sanitizeTicketSummary(ticket) });
});

// ---- In-Office Appointments CRUD (Agenda Temu Janji Kantor) ----
app.post('/api/appointments', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  if (session.role === 'monitoring') {
    res.status(403).json({ error: 'Akun monitoring bersifat baca-saja.' });
    return;
  }
  const targetSatkerId =
    session.role === 'satker' ? session.satkerId : String(req.body?.satkerId ?? '');
  const satker = store.satkers.find((s) => s.id === targetSatkerId);
  if (!satker || (session.role === 'satker' && satker.approvalStatus !== 'approved')) {
    res.status(400).json({ error: 'Satuan kerja tidak valid atau belum disetujui Admin.' });
    return;
  }

  const category: ServiceCategory = normalizeCategory(req.body?.category, 'Konsultasi Lainnya');
  const officer =
    store.officers.find((o) => o.id === req.body?.csoId) ||
    store.officers.find((o) => o.status === 'aktif' && o.specialty === category) ||
    store.officers.find((o) => o.status === 'aktif' && o.specialty === 'Semua Konsultasi') ||
    store.officers[0];

  if (!officer) {
    res.status(400).json({ error: 'Belum ada petugas CSO yang tersedia.' });
    return;
  }

  const topic = clamp(req.body?.topic, 160);
  const notes = clamp(req.body?.notes, 1000);
  const preferredDate = clamp(req.body?.preferredDate, 10);
  const timeSlot = clamp(req.body?.timeSlot, 40);
  const location = clamp(req.body?.location || 'Ruang Layanan CSO KPPN Garut', 140);

  if (topic.length < 3) {
    res.status(400).json({ error: 'Topik konsultasi tatap muka minimal 3 karakter.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
    res.status(400).json({ error: 'Pilih tanggal temu janji yang valid.' });
    return;
  }
  if (!timeSlot) {
    res.status(400).json({ error: 'Pilih sesi waktu kunjungan.' });
    return;
  }

  const year = new Date().getFullYear();
  const seq = String(store.appointments.length + 1).padStart(3, '0');
  const now = Date.now();
  const appointment: StoredAppointment = {
    id: makeId('apt'),
    appointmentCode: `TMJ-${year}-${seq}`,
    satkerId: satker.id,
    satkerCode: satker.code,
    satkerName: satker.name,
    picName: satker.picName,
    picWhatsapp: satker.picWhatsapp,
    csoId: officer.id,
    csoName: officer.name,
    csoWhatsapp: officer.whatsapp,
    category,
    topic,
    notes,
    preferredDate,
    timeSlot,
    location,
    status: 'menunggu',
    officerNote: '',
    createdAt: now,
    updatedAt: now,
  };

  store.appointments.push(appointment);
  saveStore(store);
  res.status(201).json({ appointment });
});

app.patch('/api/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const perms = getFreshSessionPermissions(session);
  const appointment = store.appointments.find((a) => a.id === req.params.id);
  if (!appointment) {
    res.status(404).json({ error: 'Agenda temu janji tidak ditemukan.' });
    return;
  }
  if (session.role === 'monitoring') {
    res.status(403).json({ error: 'Akun monitoring bersifat baca-saja.' });
    return;
  }
  if (session.role === 'satker') {
    if (appointment.satkerId !== session.satkerId) {
      res.status(403).json({ error: 'Anda tidak berwenang mengubah agenda ini.' });
      return;
    }
    if (req.body?.status !== 'dibatalkan') {
      res.status(403).json({ error: 'Satker hanya dapat membatalkan agenda temu janji miliknya.' });
      return;
    }
    appointment.status = 'dibatalkan';
    appointment.updatedAt = Date.now();
    saveStore(store);
    res.json({ appointment });
    return;
  }

  if (
    session.role === 'cso' &&
    !perms.viewAllTickets &&
    appointment.csoId !== session.officerId
  ) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses memperbarui agenda ini.' });
    return;
  }

  if (APPOINTMENT_STATUSES.includes(req.body?.status)) {
    appointment.status = req.body.status;
  }
  if (typeof req.body?.preferredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.preferredDate)) {
    appointment.preferredDate = req.body.preferredDate;
  }
  if (typeof req.body?.timeSlot === 'string' && req.body.timeSlot.trim()) {
    appointment.timeSlot = clamp(req.body.timeSlot, 40);
  }
  if (typeof req.body?.location === 'string' && req.body.location.trim()) {
    appointment.location = clamp(req.body.location, 140);
  }
  if (req.body?.officerNote !== undefined) {
    appointment.officerNote = clamp(req.body.officerNote, 500);
  }
  if (req.body?.csoId && req.body.csoId !== appointment.csoId) {
    const newOfficer = store.officers.find((o) => o.id === req.body.csoId);
    if (newOfficer) {
      appointment.csoId = newOfficer.id;
      appointment.csoName = newOfficer.name;
      appointment.csoWhatsapp = newOfficer.whatsapp;
    }
  }
  appointment.updatedAt = Date.now();
  saveStore(store);
  res.json({ appointment });
});

app.delete('/api/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  const appointment = store.appointments.find((a) => a.id === req.params.id);
  if (!appointment) {
    res.status(404).json({ error: 'Agenda temu janji tidak ditemukan.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Hanya Admin yang dapat menghapus data agenda temu janji.' });
    return;
  }
  store.appointments = store.appointments.filter((a) => a.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// ---- Templates CRUD ----
app.post('/api/templates', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageTemplates) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses menambah template.' });
    return;
  }
  const title = clamp(req.body?.title, 100);
  const content = clamp(req.body?.content, 1500);
  const category: TemplateCategory = TEMPLATE_CATEGORIES.includes(req.body?.category)
    ? req.body.category
    : 'Umum';
  if (title.length < 2 || content.length < 5) {
    res.status(400).json({ error: 'Judul atau isi template terlalu pendek.' });
    return;
  }
  const now = Date.now();
  const tpl: StoredTemplate = { id: makeId('tpl'), title, category, content, createdAt: now, updatedAt: now };
  store.templates.push(tpl);
  saveStore(store);
  res.status(201).json({ template: tpl });
});

app.put('/api/templates/:id', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageTemplates) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses mengubah template.' });
    return;
  }
  const tpl = store.templates.find((t) => t.id === req.params.id);
  if (!tpl) {
    res.status(404).json({ error: 'Template tidak ditemukan.' });
    return;
  }
  tpl.title = clamp(req.body?.title ?? tpl.title, 100);
  tpl.content = clamp(req.body?.content ?? tpl.content, 1500);
  if (TEMPLATE_CATEGORIES.includes(req.body?.category)) tpl.category = req.body.category;
  tpl.updatedAt = Date.now();
  saveStore(store);
  res.json({ template: tpl });
});

app.delete('/api/templates/:id', requireAuth, (req: AuthedRequest, res) => {
  const perms = getFreshSessionPermissions(req.session!);
  if (req.session!.role !== 'admin' && !perms.manageTemplates) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses menghapus template.' });
    return;
  }
  store.templates = store.templates.filter((t) => t.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// ---- Vite Middleware (dev) or Static Dist (prod) ----
async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SawalaCSO server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
