import type { PortalRoute, SatkerRegistrationDraft } from '../types/crm';

export const REG_DRAFT_STORAGE_KEY = 'sapacso_satker_reg_draft';

const HASH_BY_ROUTE: Record<PortalRoute, string> = {
  home: '#/',
  admin: '#/admin',
  satker: '#/satker',
  register: '#/daftar',
};

export function parsePortalRoute(): PortalRoute {
  const hash = window.location.hash.toLowerCase().replace(/^#\/?/, '').split('?')[0];
  if (hash === 'admin') return 'admin';
  if (hash === 'satker' || hash === 'pengguna' || hash === 'user') return 'satker';
  if (hash === 'daftar' || hash === 'register' || hash === 'registrasi') return 'register';

  const params = new URLSearchParams(window.location.search);
  const queryPortal = (params.get('portal') || '').toLowerCase();
  if (queryPortal === 'admin') return 'admin';
  if (queryPortal === 'satker' || queryPortal === 'pengguna') return 'satker';
  if (queryPortal === 'daftar' || queryPortal === 'register') return 'register';

  const path = window.location.pathname.toLowerCase().replace(/^\/|\/$/g, '');
  if (path === 'admin') return 'admin';
  if (path === 'satker' || path === 'pengguna') return 'satker';
  if (path === 'daftar' || path === 'register' || path === 'registrasi') return 'register';

  return 'home';
}

export function navigatePortalRoute(route: PortalRoute): void {
  const nextHash = HASH_BY_ROUTE[route];
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}

export function buildPortalFullUrl(route: PortalRoute): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${cleanBase}/${HASH_BY_ROUTE[route]}`;
}

export function saveRegistrationDraft(draft: SatkerRegistrationDraft): void {
  try {
    window.localStorage.setItem(REG_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or iframe restrictions
  }
}

export function loadRegistrationDraft(): SatkerRegistrationDraft | null {
  try {
    const raw = window.localStorage.getItem(REG_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SatkerRegistrationDraft>;
    if (!parsed.code || !parsed.name || !parsed.picName || !parsed.picWhatsapp) {
      return null;
    }
    return {
      code: String(parsed.code),
      name: String(parsed.name),
      ministry: String(parsed.ministry || 'Instansi Pemerintah'),
      region: String(parsed.region || 'Indonesia'),
      picName: String(parsed.picName),
      picWhatsapp: String(parsed.picWhatsapp),
    };
  } catch {
    return null;
  }
}

export function clearRegistrationDraft(): void {
  try {
    window.localStorage.removeItem(REG_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
