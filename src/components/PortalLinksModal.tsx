import { useState } from 'react';
import { Check, Copy, ExternalLink, LogIn, MessageCircle, UserPlus, X } from 'lucide-react';
import { buildPortalFullUrl } from '../lib/portalRoutes';

interface PortalLinksModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PortalLinksModal({ open, onClose, onNotify }: PortalLinksModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const loginUrl = buildPortalFullUrl('home');
  const satkerRegisterUrl = buildPortalFullUrl('register');

  const handleCopy = async (key: string, url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      onNotify(`Tautan ${label} berhasil disalin.`, 'success');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify('Tidak dapat menyalin tautan otomatis. Silakan salin manual.', 'error');
    }
  };

  const shareText = [
    'Wilujeng Sumping di Layanan Konsultasi Satuan Kerja KPPN Garut — SawalaCSO',
    '',
    `Registrasi Satker Baru: ${satkerRegisterUrl}`,
    `Masuk (Satu Pintu): ${loginUrl}`,
    '',
    'Silakan daftar terlebih dahulu. Akun satuan kerja dapat digunakan setelah disetujui Admin.',
  ].join('\n');

  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const items = [
    {
      key: 'login',
      title: 'Tautan Masuk Satu Pintu',
      subtitle: 'Digunakan bersama oleh Admin, Petugas CSO, dan Satker yang sudah disetujui.',
      url: loginUrl,
      icon: LogIn,
      badge: 'Pintu Utama',
      badgeColor: 'text-[#1E3A5F]',
    },
    {
      key: 'register',
      title: 'Tautan Registrasi Satuan Kerja Baru',
      subtitle: 'Bagikan ke Satker baru untuk mengajukan pendaftaran (aktif setelah disetujui Admin).',
      url: satkerRegisterUrl,
      icon: UserPlus,
      badge: 'Untuk Satker Baru',
      badgeColor: 'text-emerald-700',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Tautan Masuk & Registrasi Satker
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bagikan tautan registrasi kepada pengguna satuan kerja yang belum memiliki akun
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {item.title}
                    </h3>
                  </div>
                  <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${item.badgeColor}`}>
                    {item.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={item.url}
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg select-all focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.key, item.url, item.title)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Disalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin
                      </>
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Buka ${item.title}`}
                    aria-label={`Buka ${item.title}`}
                    className="p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Kirim tautan registrasi & masuk satu pintu sekaligus via WhatsApp.
            </p>
            <a
              href={waShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Bagikan via WA
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
