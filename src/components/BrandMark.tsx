import { useState } from 'react';
import { Landmark } from 'lucide-react';

export const INTRESS_EMBLEM_SRC = '/assets/aistudio/intress_transparent.png';
export const KPPN_GARUT_BACKDROP_SRC = '/assets/aistudio/KPPN_096_0ca4153f.jpeg';

interface IntressEmblemProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onDark?: boolean;
  className?: string;
}

const HEIGHT_CLASSES: Record<NonNullable<IntressEmblemProps['size']>, string> = {
  sm: 'h-7 w-auto',
  md: 'h-10 w-auto',
  lg: 'h-14 w-auto',
  xl: 'h-24 sm:h-28 w-auto',
};

export function IntressEmblem({
  size = 'md',
  onDark = false,
  className = '',
}: IntressEmblemProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`inline-flex items-center gap-2 shrink-0 ${
          onDark ? 'text-[#F5B935]' : 'text-[#102A4C]'
        } ${className}`}
        aria-label="Logo InTress Indonesian Treasury"
      >
        <Landmark className={size === 'xl' ? 'w-8 h-8' : 'w-5 h-5'} />
        <span className="font-display font-bold text-sm">InTress</span>
      </div>
    );
  }

  return (
    <img
      src={INTRESS_EMBLEM_SRC}
      alt="Logo InTress — Indonesian Treasury DJPb"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${HEIGHT_CLASSES[size]} max-w-full object-contain shrink-0 select-none ${
        onDark
          ? 'drop-shadow-[0_2px_10px_rgba(255,255,255,0.42)] brightness-110'
          : ''
      } ${className}`}
    />
  );
}

interface IntressLockupProps {
  tone?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export function IntressLockup({
  tone = 'light',
  compact = false,
  className = '',
}: IntressLockupProps) {
  const isLight = tone === 'light';

  return (
    <div className={`inline-flex flex-wrap items-center gap-3 min-w-0 ${className}`}>
      <IntressEmblem size={compact ? 'sm' : 'md'} onDark={isLight} />
      <div className="min-w-0 leading-tight">
        <p
          className={`font-display font-semibold tracking-tight truncate ${
            compact ? 'text-xs' : 'text-sm'
          } ${isLight ? 'text-white' : 'text-[#102A4C]'}`}
        >
          DJPb · KPPN Garut
        </p>
        <p
          className={`text-[11px] truncate ${
            isLight ? 'text-slate-200/85' : 'text-slate-500'
          }`}
        >
          Direktorat Jenderal Perbendaharaan
        </p>
      </div>
    </div>
  );
}
