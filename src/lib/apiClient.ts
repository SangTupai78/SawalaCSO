import type {
  AppointmentStatus,
  ApprovalStatus,
  AuthStatus,
  AuthUser,
  ChatMessage,
  ConsultationAppointment,
  ConsultationTicket,
  CsoOfficer,
  CsoPermissions,
  MonitorAccount,
  MonitoringScope,
  OfficerSpecialty,
  OfficerStatus,
  Satker,
  ServiceCategory,
  TemplateCategory,
  TicketChannel,
  TicketPriority,
  TicketStatus,
  WaTemplate,
} from '../types/crm';

// Strictly held in JS module memory — never persisted to localStorage or sessionStorage.
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function clearAuthToken(): void {
  authToken = null;
}

export function hasAuthToken(): boolean {
  return Boolean(authToken);
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string'
        ? data.error
        : 'Terjadi kesalahan saat menghubungi server.';
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new ApiError(msg, res.status, code);
  }

  return data as T;
}

// ---- Auth Endpoints ----
export async function getAuthStatus(): Promise<AuthStatus> {
  return apiRequest<AuthStatus>('/api/auth/status');
}

export async function setupAdmin(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setAuthToken(res.token);
  return res;
}

export async function loginUnified(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setAuthToken(res.token);
  return res;
}

export async function registerSatkerApi(payload: {
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
  email: string;
  username: string;
  password: string;
}): Promise<{ message: string; satker: Satker }> {
  return apiRequest<{ message: string; satker: Satker }>('/api/auth/register-satker', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMe(): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/me');
}

export async function updateAdminCredentials(username: string, password: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/api/admin/credentials', {
    method: 'PUT',
    body: JSON.stringify({ username, password }),
  });
}

// ---- Dashboard ----
export interface DashboardResponse {
  officers: CsoOfficer[];
  satkers: Satker[];
  tickets: ConsultationTicket[];
  appointments?: ConsultationAppointment[];
  templates: WaTemplate[];
  monitors?: MonitorAccount[];
  permissions: CsoPermissions;
}

export async function fetchDashboard(): Promise<DashboardResponse> {
  return apiRequest<DashboardResponse>('/api/dashboard');
}

export async function seedDemoData(): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/api/seed-demo', {
    method: 'POST',
  });
}

// ---- CSO Officers ----
export async function saveOfficerApi(payload: {
  id?: string;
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
  password?: string;
  accountActive?: boolean;
  permissions?: CsoPermissions;
}): Promise<{ officer: CsoOfficer }> {
  if (payload.id) {
    return apiRequest<{ officer: CsoOfficer }>(`/api/officers/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  return apiRequest<{ officer: CsoOfficer }>('/api/officers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateOfficerStatusApi(officerId: string, status: OfficerStatus): Promise<{ officer: CsoOfficer }> {
  return apiRequest<{ officer: CsoOfficer }>(`/api/officers/${encodeURIComponent(officerId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteOfficerApi(officerId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/officers/${encodeURIComponent(officerId)}`, {
    method: 'DELETE',
  });
}

// ---- Monitoring Accounts (Kepala Kantor & Kepala Seksi — Admin only) ----
export async function saveMonitorApi(payload: {
  id?: string;
  name: string;
  nip?: string;
  title: string;
  scope: MonitoringScope;
  assignedSection?: ServiceCategory | '';
  username: string;
  password?: string;
  accountActive: boolean;
}): Promise<{ monitor: MonitorAccount }> {
  if (payload.id) {
    return apiRequest<{ monitor: MonitorAccount }>(`/api/monitors/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  return apiRequest<{ monitor: MonitorAccount }>('/api/monitors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteMonitorApi(monitorId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/monitors/${encodeURIComponent(monitorId)}`, {
    method: 'DELETE',
  });
}

// ---- Satker & Admin Approval ----
export async function approveSatkerApi(
  satkerId: string,
  status: ApprovalStatus,
  note = ''
): Promise<{ satker: Satker }> {
  return apiRequest<{ satker: Satker }>(`/api/satker/${encodeURIComponent(satkerId)}/approval`, {
    method: 'POST',
    body: JSON.stringify({ status, note }),
  });
}

export async function saveSatkerApi(payload: {
  id?: string;
  code: string;
  name: string;
  ministry: string;
  region: string;
  picName: string;
  picWhatsapp: string;
  picEmail?: string;
  username?: string;
  password?: string;
}): Promise<{ satker: Satker }> {
  if (payload.id) {
    return apiRequest<{ satker: Satker }>(`/api/satker/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  return apiRequest<{ satker: Satker }>('/api/satker', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteSatkerApi(satkerId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/satker/${encodeURIComponent(satkerId)}`, {
    method: 'DELETE',
  });
}

// ---- Tickets & Live Chat ----
export async function createTicketApi(payload: {
  satkerId?: string;
  csoId?: string;
  subject: string;
  description: string;
  category: ServiceCategory;
  priority: TicketPriority;
  channel: TicketChannel;
  initialWaRedirect?: boolean;
}): Promise<{ ticket: ConsultationTicket }> {
  return apiRequest<{ ticket: ConsultationTicket }>('/api/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTicketApi(
  ticketId: string,
  patch: {
    status?: TicketStatus;
    priority?: TicketPriority;
    csoId?: string;
  }
): Promise<{ ticket: ConsultationTicket }> {
  return apiRequest<{ ticket: ConsultationTicket }>(`/api/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function fetchTicketMessagesApi(ticketId: string): Promise<{ messages: ChatMessage[] }> {
  return apiRequest<{ messages: ChatMessage[] }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/messages`
  );
}

export async function sendTicketMessageApi(
  ticketId: string,
  payload: {
    text: string;
    senderType?: 'satker' | 'cso' | 'sistem';
    viaWhatsapp?: boolean;
  }
): Promise<{ message: ChatMessage; ticket: ConsultationTicket }> {
  return apiRequest<{ message: ChatMessage; ticket: ConsultationTicket }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function logWaRedirectApi(
  ticketId: string,
  targetLabel: string
): Promise<{ ticket: ConsultationTicket }> {
  return apiRequest<{ ticket: ConsultationTicket }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/wa-redirect`,
    {
      method: 'POST',
      body: JSON.stringify({ targetLabel }),
    }
  );
}

// ---- Templates ----
export async function saveTemplateApi(payload: {
  id?: string;
  title: string;
  category: TemplateCategory;
  content: string;
}): Promise<{ template: WaTemplate }> {
  if (payload.id) {
    return apiRequest<{ template: WaTemplate }>(`/api/templates/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  return apiRequest<{ template: WaTemplate }>('/api/templates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteTemplateApi(templateId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
  });
}

// ---- Appointments (Agenda Temu Janji Kantor) ----
export async function createAppointmentApi(payload: {
  satkerId?: string;
  csoId?: string;
  category: ServiceCategory;
  topic: string;
  notes?: string;
  preferredDate: string;
  timeSlot: string;
  location?: string;
}): Promise<{ appointment: ConsultationAppointment }> {
  return apiRequest<{ appointment: ConsultationAppointment }>('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAppointmentApi(
  appointmentId: string,
  patch: {
    status?: AppointmentStatus;
    preferredDate?: string;
    timeSlot?: string;
    location?: string;
    officerNote?: string;
    csoId?: string;
  }
): Promise<{ appointment: ConsultationAppointment }> {
  return apiRequest<{ appointment: ConsultationAppointment }>(
    `/api/appointments/${encodeURIComponent(appointmentId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export async function deleteAppointmentApi(appointmentId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/appointments/${encodeURIComponent(appointmentId)}`, {
    method: 'DELETE',
  });
}
