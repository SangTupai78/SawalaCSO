import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { ApiError, loginUnified, registerSatkerApi, setupAdmin } from '../lib/apiClient';
import {
  isValidEmail,
  isValidSatkerCode,
  isValidWhatsapp,
  normalizeSatkerCode,
  normalizeUsername,
  normalizeWhatsapp,
} from '../lib/validation';
import {
  CSO_AVATAR_PRESETS,
  type AuthStatus,
  type AuthUser,
  type PortalRoute,
} from '../types/crm';
import { Avatar } from './Avatar';
import { IntressLockup, KPPN_GARUT_BACKDROP_SRC } from './BrandMark';

interface AuthGateProps {
  route: PortalRoute;
  authStatus: AuthStatus | null;
  onNavigateRoute: (route: PortalRoute) => void;
  onAuthenticated: (user: AuthUser, message: string) => void;
  onRefreshAuthStatus: () => Promise<void>;
}

type GateView = 'login' | 'register' | 'setup-admin';

export function AuthGate({
  route,
  authStatus,
  onNavigateRoute,
  onAuthenticated,
  onRefreshAuthStatus,
}: AuthGateProps) {
  const initialView: GateView = route === 'register' ? 'register' : 'login';
  const [view, setView] = useState<GateView>(initialView);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorTone, setErrorTone] = useState<'error' | 'pending'>('error');
  const [showPassword, setShowPassword] = useState(false);

  // Unified login form
  const [loginUser, setLoginUser] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // First-run Admin Setup form
  const [adminUser, setAdminUser] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');

  // Satker Registration form
  const [satkerCode, setSatkerCode] = useState('');
  const [satkerName, setSatkerName] = useState('');
  const [ministry, setMinistry] = useState('');
  const [region, setRegion] = useState('');
  const [picName, setPicName] = useState('');
  const [picWhatsapp, setPicWhatsapp] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [regSuccessMsg, setRegSuccessMsg] = useState<string | null>(null);

  const effectiveView: GateView = route === 'register' ? 'register' : view;

  const switchView = (next: GateView) => {
    setErrorMsg(null);
    setErrorTone('error');
    setRegSuccessMsg(null);
    setShowPassword(false);
    setView(next);
    if (next === 'register') {
      onNavigateRoute('register');
    } else if (route === 'register') {
      onNavigateRoute('home');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorTone('error');

    const cleanUser = normalizeUsername(loginUser);
    if (!cleanUser || !loginPassword) {
      setErrorMsg('Masukkan username/email dan password Anda.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginUnified(cleanUser, loginPassword);
      const roleLabel =
        res.user.role === 'admin'
          ? 'Dashboard Admin'
          : res.user.role === 'monitoring'
          ? 'Dashboard Monitoring Pimpinan'
          : res.user.role === 'cso'
          ? 'Ruang Kerja Petugas CSO'
          : 'Portal Satuan Kerja';
      onAuthenticated(res.user, `Berhasil masuk ke ${roleLabel}.`);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        setErrorTone(err.code === 'SATKER_PENDING' ? 'pending' : 'error');
      } else {
        setErrorMsg('Gagal menghubungi server autentikasi. Coba kembali beberapa saat lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorTone('error');

    const cleanUser = normalizeUsername(adminUser);
    if (cleanUser.length < 3) {
      setErrorMsg('Username admin minimal 3 karakter.');
      return;
    }
    if (adminPassword.length < 6) {
      setErrorMsg('Password admin minimal 6 karakter.');
      return;
    }
    if (adminPassword !== adminPasswordConfirm) {
      setErrorMsg('Konfirmasi password admin tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await setupAdmin(cleanUser, adminPassword);
      await onRefreshAuthStatus();
      onAuthenticated(res.user, 'Akun Admin berhasil disiapkan dan masuk ke Dashboard CRM.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Gagal menyiapkan akun Admin awal.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSatkerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorTone('error');
    setRegSuccessMsg(null);

    const cleanCode = normalizeSatkerCode(satkerCode);
    const cleanWa = normalizeWhatsapp(picWhatsapp);
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanUsername = normalizeUsername(regUsername);

    if (!isValidSatkerCode(cleanCode)) {
      setErrorMsg('Kode satker minimal 3 karakter (huruf kapital/angka).');
      return;
    }
    if (satkerName.trim().length < 3 || picName.trim().length < 2) {
      setErrorMsg('Lengkapi nama satuan kerja dan nama PIC.');
      return;
    }
    if (!isValidWhatsapp(cleanWa)) {
      setErrorMsg('Nomor WhatsApp PIC harus valid (9–15 digit, contoh: 081234567890).');
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setErrorMsg('Format email tidak valid.');
      return;
    }
    if (cleanUsername.length < 3) {
      setErrorMsg('Username login minimal 3 karakter.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerSatkerApi({
        code: cleanCode,
        name: satkerName.trim(),
        ministry: ministry.trim() || 'Instansi Pemerintah',
        region: region.trim() || 'Indonesia',
        picName: picName.trim(),
        picWhatsapp: cleanWa,
        email: cleanEmail,
        username: cleanUsername,
        password: regPassword,
      });
      setRegSuccessMsg(res.message);
      setLoginUser(cleanUsername);
      setSatkerCode('');
      setSatkerName('');
      setMinistry('');
      setRegion('');
      setPicName('');
      setPicWhatsapp('');
      setRegEmail('');
      setRegUsername('');
      setRegPassword('');
      setRegPasswordConfirm('');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Gagal mengirim registrasi satuan kerja.'
      );
    } finally {
      setLoading(false);
    }
  };

  // ---- SATKER REGISTRATION VIEW (/#/daftar) ----
  if (effectiveView === 'register') {
    return (
      <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative overflow-hidden bg-[#0F352E] text-white p-8 sm:p-12 flex flex-col justify-between">
          <img
            src={KPPN_GARUT_BACKDROP_SRC}
            alt="Gedung KPPN Garut"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-45 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#07182E]/88 via-[#0C2D27]/78 to-[#0B1E38]/92 pointer-events-none" />

          <div className="relative z-10">
            <button
              type="button"
              onClick={() => switchView('login')}
              className="inline-flex items-center gap-2 text-xs font-medium text-emerald-100/85 hover:text-white mb-10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Halaman Masuk
            </button>

            <div className="mb-8 space-y-4">
              <IntressLockup tone="light" />
              <p className="font-display text-lg font-bold tracking-tight text-[#F5D072]">
                SawalaCSO
              </p>
            </div>

            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance mb-4">
              Registrasi Akun Satuan Kerja
            </h1>
            <p className="text-sm text-emerald-50/90 leading-relaxed mb-8">
              Wilujeng sumping di KPPN Garut. Daftarkan satuan kerja Anda beserta username dan password pilihan. Setelah diverifikasi dan disetujui Admin, akun Anda dapat langsung masuk melalui pintu login yang sama.
            </p>

            <div className="space-y-4 border-t border-white/15 pt-6 text-xs text-emerald-100/90">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>1. Lengkapi kode satker, nama instansi, PIC, dan nomor WhatsApp aktif.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>2. Tentukan username dan password login satuan kerja (minimal 6 karakter).</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>3. Tunggu persetujuan Admin sebelum masuk ke portal konsultasi.</span>
              </div>
            </div>
          </div>

          <p className="relative z-10 text-xs text-emerald-100/80 mt-10">
            KPPN Garut · InTress DJPb · Layanan Konsultasi Satuan Kerja
          </p>
        </div>

        <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-7 sm:p-9">
            {regSuccessMsg ? (
              <div className="space-y-5 text-center py-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-amber-700 mb-1">
                    Status: Menunggu Persetujuan Admin
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-900">
                    Pendaftaran Berhasil Dikirim
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed mt-2">
                    {regSuccessMsg}
                  </p>
                </div>
                <div className="pt-3 flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button
                    type="button"
                    onClick={() => switchView('login')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] rounded-lg cursor-pointer"
                  >
                    Ke Halaman Masuk
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegSuccessMsg(null)}
                    className="px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    Daftarkan Satker Lain
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="font-display text-2xl font-bold text-slate-900 mb-1.5">
                  Formulir Pendaftaran Satker
                </h2>
                <p className="text-sm text-slate-600 mb-6">
                  Setelah dikirim, pendaftaran akan ditinjau oleh Admin untuk aktivasi akses.
                </p>

                <form onSubmit={handleSatkerRegister} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kode Satker
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={24}
                        value={satkerCode}
                        onChange={(e) => setSatkerCode(e.target.value.toUpperCase())}
                        placeholder="410234"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Satuan Kerja
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={satkerName}
                        onChange={(e) => setSatkerName(e.target.value)}
                        placeholder="Contoh: KPPN Jakarta II"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kementerian / Instansi Induk
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={ministry}
                        onChange={(e) => setMinistry(e.target.value)}
                        placeholder="Contoh: Kementerian Keuangan"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kota / Wilayah
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        placeholder="Contoh: DKI Jakarta"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama PIC Satker
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={picName}
                        onChange={(e) => setPicName(e.target.value)}
                        placeholder="Nama lengkap PIC"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        No. WhatsApp PIC
                      </label>
                      <input
                        type="tel"
                        required
                        value={picWhatsapp}
                        onChange={(e) => setPicWhatsapp(e.target.value)}
                        placeholder="081234567890"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Username Login
                        </label>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="contoh: satker410234"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Email Resmi (Opsional)
                        </label>
                        <input
                          type="email"
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="pic@satker.go.id"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Buat Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Minimal 6 karakter"
                            className="w-full px-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label="Tampilkan atau sembunyikan password"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Konfirmasi Password
                        </label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={regPasswordConfirm}
                          onChange={(e) => setRegPasswordConfirm(e.target.value)}
                          placeholder="Ulangi password"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#12453B]"
                        />
                      </div>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#12453B] hover:bg-[#0D332B] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    {loading ? 'Mengirim Pendaftaran...' : 'Kirim Registrasi Satker'}
                  </button>
                </form>

                <p className="text-xs text-slate-500 text-center mt-5">
                  Sudah terdaftar dan disetujui Admin?{' '}
                  <button
                    type="button"
                    onClick={() => switchView('login')}
                    className="font-semibold text-[#12453B] hover:underline cursor-pointer"
                  >
                    Masuk di sini
                  </button>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---- FIRST-RUN ADMIN SETUP VIEW ----
  if (effectiveView === 'setup-admin' && authStatus?.needsAdminSetup) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div>
            <button
              type="button"
              onClick={() => switchView('login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Halaman Masuk
            </button>
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#1E3A5F] flex items-center justify-center mb-4">
              <KeyRound className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Setup Awal Akun Admin
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Tentukan username dan password khusus administrator untuk membuka dashboard CRM. Formulir ini hanya tersedia satu kali sebelum admin dikonfigurasi.
            </p>
          </div>

          <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username Admin
              </label>
              <input
                type="text"
                required
                minLength={3}
                autoComplete="username"
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                placeholder="Contoh: admin-utama"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Password Admin
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Konfirmasi Password Admin
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={adminPasswordConfirm}
                onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                placeholder="Ulangi password admin"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {loading ? 'Menyimpan...' : 'Simpan & Masuk sebagai Admin'}
            </button>
          </form>

          <p className="text-xs text-slate-500 border-t border-slate-100 pt-4 leading-relaxed">
            Untuk lingkungan produksi, atur juga variabel <span className="font-mono text-slate-700">ADMIN_USERNAME</span> dan <span className="font-mono text-slate-700">ADMIN_PASSWORD</span> di pengaturan Secrets agar selalu menjadi kredensial utama.
          </p>
        </div>
      </div>
    );
  }

  // ---- SINGLE UNIFIED LOGIN DOOR (Admin · Petugas CSO · Satker) ----
  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12 items-stretch">
      <div className="lg:col-span-7 relative overflow-hidden bg-[#102A4C] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <img
          src={KPPN_GARUT_BACKDROP_SRC}
          alt="Gedung KPPN Garut"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#07182E]/90 via-[#0D2849]/76 to-[#0B2E29]/82 pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-12 pb-6 border-b border-white/15">
            <IntressLockup tone="light" />
            <span className="font-display text-base font-bold tracking-tight text-[#F5D072]">
              SawalaCSO
            </span>
          </div>

          <p className="text-xs font-medium text-[#F5D072] mb-2.5">
            Wilujeng Sumping di KPPN Garut
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.15] tracking-tight text-balance max-w-xl mb-5">
            Satu Pintu Layanan Konsultasi Satuan Kerja & Live Chat CSO
          </h1>
          <p className="text-slate-200/95 text-base leading-relaxed max-w-lg mb-10">
            SawalaCSO — Admin, Petugas CSO, dan Pengguna Satuan Kerja masuk melalui pintu yang sama. Sistem otomatis membuka ruang kerja sesuai peran dan hak akses Anda.
          </p>

          <div className="space-y-4 border-t border-white/15 pt-8 max-w-lg text-sm text-slate-100">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#F5D072] shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-white">Administrator & Pimpinan (Monitoring)</p>
                <p className="text-xs text-slate-200/85 mt-0.5">
                  Admin mengelola akun & persetujuan satker; Kepala Kantor dan Kepala Seksi memantau statistik penyelesaian serta progres tiket.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-emerald-300 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-white">Petugas CSO</p>
                <p className="text-xs text-slate-200/85 mt-0.5">
                  Menggunakan user & password yang diberikan Admin sesuai hak akses layanan yang ditetapkan.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Building2 className="w-4 h-4 text-sky-300 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-white">Pengguna Satuan Kerja</p>
                <p className="text-xs text-slate-200/85 mt-0.5">
                  Wajib registrasi terlebih dahulu dan dapat masuk setelah akun disetujui oleh Admin.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-12 pt-8 border-t border-white/15 flex items-center gap-3">
          <div className="flex -space-x-2.5">
            {CSO_AVATAR_PRESETS.map((preset) => (
              <Avatar
                key={preset.label}
                name={preset.label}
                src={preset.url}
                size="md"
                className="ring-2 ring-[#102A4C] border-0"
              />
            ))}
          </div>
          <div>
            <p className="text-sm font-medium text-white">Terintegrasi WhatsApp Petugas CSO</p>
            <p className="text-xs text-slate-200/85">
              Seksi Veraki · Seksi PDMS · Seksi Bank · Teknis Aplikasi · Lainnya
            </p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 sm:p-9 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#102A4C] mb-1.5">Masuk Satu Pintu · KPPN Garut</p>
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Masuk ke SawalaCSO
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Masukkan user atau email serta password akun Admin, Pimpinan, CSO, atau Satker Anda.
            </p>
          </div>

          {authStatus?.needsAdminSetup && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <KeyRound className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Akun Administrator awal belum disiapkan di ruang kerja ini.
                </span>
              </div>
              <button
                type="button"
                onClick={() => switchView('setup-admin')}
                className="w-full py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
              >
                Konfigurasi Akun Admin Awal
              </button>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                User / Email
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="Username atau email terdaftar"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 focus:border-[#1E3A5F]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full px-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 focus:border-[#1E3A5F]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  errorTone === 'pending'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {errorTone === 'pending' ? (
                  <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {loading ? (
                <span>Memverifikasi...</span>
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-5 border-t border-slate-100 text-center space-y-2.5">
            <p className="text-xs text-slate-600">
              Pengguna Satuan Kerja belum memiliki akun?
            </p>
            <button
              type="button"
              onClick={() => switchView('register')}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#12453B] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Registrasi Satker Baru
            </button>
            <p className="text-xs text-slate-500 leading-relaxed pt-1">
              Akun petugas CSO didaftarkan langsung oleh Admin beserta hak aksesnya.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
