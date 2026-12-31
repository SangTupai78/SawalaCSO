import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { IntressEmblem, KPPN_GARUT_BACKDROP_SRC } from './BrandMark';

interface WelcomeSplashProps {
  mode: 'boot' | 'welcome';
  userName?: string;
  roleLabel?: string;
  onFinish: () => void;
  durationMs?: number;
}

const BOOT_CAPTIONS = [
  'Memuat identitas InTress · Indonesian Treasury...',
  'Menyiapkan layanan konsultasi KPPN Garut...',
  'SawalaCSO siap menghubungkan Anda dengan petugas CSO...',
];

const WELCOME_CAPTIONS = [
  'Memverifikasi akses ruang kerja...',
  'Membuka dashboard layanan KPPN Garut...',
];

export function WelcomeSplash({
  mode,
  userName,
  roleLabel,
  onFinish,
  durationMs,
}: WelcomeSplashProps) {
  const [exiting, setExiting] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [captionIndex, setCaptionIndex] = useState(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const totalMs = durationMs ?? (mode === 'boot' ? 5400 : 3600);
  const captions = mode === 'boot' ? BOOT_CAPTIONS : WELCOME_CAPTIONS;

  useEffect(() => {
    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const ratio = Math.min(1, elapsed / Math.max(1, totalMs - 300));
      // Smooth ease-out curve for the numeric counter
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgressPct(Math.round(eased * 100));

      const nextCaption = Math.min(
        captions.length - 1,
        Math.floor(ratio * captions.length)
      );
      setCaptionIndex(nextCaption);
    }, 60);

    const fadeTimer = window.setTimeout(() => {
      setProgressPct(100);
      setExiting(true);
    }, Math.max(500, totalMs - 420));

    const doneTimer = window.setTimeout(() => {
      onFinishRef.current();
    }, totalMs);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [totalMs, captions.length]);

  const handleSkip = () => {
    setExiting(true);
    window.setTimeout(() => onFinishRef.current(), 180);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-6 sm:p-10 overflow-hidden transition-all duration-500 ${
        exiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Real KPPN Garut Building Photo with subtle Ken Burns slow zoom */}
      <div className="absolute inset-0 bg-[#081A33]">
        {!bgFailed && (
          <img
            src={KPPN_GARUT_BACKDROP_SRC}
            alt="Gedung KPPN Garut — Kementerian Keuangan RI"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-center animate-sawala-kenburns"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#07182E]/82 via-[#0B2344]/68 to-[#07182E]/90" />
      </div>

      {/* Subtle Top Institutional Context */}
      <div className="relative z-10 text-center animate-sawala-fade">
        <p className="text-xs font-medium tracking-wide text-slate-200/90">
          Kementerian Keuangan RI · Direktorat Jenderal Perbendaharaan
        </p>
      </div>

      {/* Center Choreographed Intro Stage */}
      <div className="relative z-10 w-full max-w-2xl text-center flex flex-col items-center">
        {/* Stage 1: Real Transparent InTress Logo (No White Box, No Duplicate Text) */}
        <div className="animate-sawala-logo">
          <IntressEmblem size="xl" onDark className="mx-auto" />
        </div>

        {/* Stage 3: Unfolding Gold Hairline Divider */}
        <div
          className={`w-24 h-px bg-[#F5B935]/85 my-6 ${
            mode === 'boot' ? 'animate-sawala-hairline' : 'animate-sawala-fade'
          }`}
          aria-hidden="true"
        />

        {/* Stage 4: Sundanese Greeting */}
        <div
          className={
            mode === 'boot' ? 'animate-sawala-fade-late' : 'animate-sawala-fade-welcome'
          }
        >
          {mode === 'welcome' && userName ? (
            <>
              <p className="text-xs font-medium text-[#F5D072] mb-2">
                SawalaCSO · {roleLabel || 'KPPN Garut'}
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight tracking-tight text-balance">
                Wilujeng Sumping, {userName}
              </h1>
              <p className="text-sm sm:text-base text-slate-100/90 mt-2.5 max-w-md mx-auto leading-relaxed">
                Haturnuhun tos sumping di KPPN Garut. Ruang kerja anjeun nuju disiapkeun.
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#F5D072] mb-2">
                SawalaCSO · Layanan Konsultasi Satuan Kerja
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight tracking-tight text-balance">
                Wilujeng Sumping di KPPN Garut
              </h1>
              <p className="text-sm sm:text-base text-slate-100/90 mt-2.5 max-w-lg mx-auto leading-relaxed">
                Someah, profesional, sareng terhubung langsung ka petugas CSO melalui WhatsApp resmi.
              </p>
            </>
          )}
        </div>

        {/* Progress Bar + Tabular Percentage */}
        <div className="w-full max-w-sm mt-8 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-200/90">
            <span className="truncate pr-3 text-left">{captions[captionIndex]}</span>
            <span className="font-mono tabular-nums font-medium text-[#F5D072] shrink-0">
              {progressPct}%
            </span>
          </div>
          <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
            <div
              className={`h-full w-full bg-gradient-to-r from-sky-400 via-[#F5B935] to-[#F5B935] ${
                mode === 'boot'
                  ? 'animate-sawala-progress-boot'
                  : 'animate-sawala-progress-welcome'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Bottom Action & Office Footer */}
      <div className="relative z-10 w-full max-w-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-200/80">
        <span>Kantor Pelayanan Perbendaharaan Negara Garut</span>
        <button
          type="button"
          onClick={handleSkip}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          {mode === 'welcome' ? 'Langsung Masuk' : 'Lewati Intro'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
