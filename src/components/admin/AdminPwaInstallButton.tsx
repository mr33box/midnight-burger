'use client';

import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function AdminPwaInstallButton({
  variant = 'compact',
}: {
  variant?: 'compact' | 'full';
}) {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [showManualHint, setShowManualHint] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
    };

    const timer = window.setTimeout(checkStandalone, 0);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/mgt-7x9k2p/sw.js', { scope: '/mgt-7x9k2p' })
        .catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
      setIsStandalone(false);
    };

    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      setShowManualHint(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isStandalone) return null;

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
        setIsStandalone(true);
      }
      return;
    }
    setShowManualHint((prev) => !prev);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void handleInstall()}
        className={
          variant === 'full'
            ? 'w-full h-11 rounded-2xl bg-white/8 hover:bg-white/12 border border-white/10 text-zinc-200 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer'
            : 'px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 text-orange-300 text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer'
        }
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>تثبيت كتطبيق على الهاتف</span>
      </button>

      {showManualHint && (
        <div className="mt-2 p-3 rounded-xl bg-[#1f1f1f] border border-orange-500/35 text-[11px] text-zinc-200 leading-relaxed flex items-start justify-between gap-2 shadow-xl">
          <span>
            من قائمة المتصفح اضغط <strong>(⋮)</strong> في Chrome أو زر المشاركة{' '}
            <strong>(⬆️)</strong> في Safari ثم اختر{' '}
            <strong className="text-orange-300">
              &quot;تثبيت التطبيق&quot; / &quot;إضافة إلى الشاشة الرئيسية&quot;
            </strong>
            .
          </span>
          <button
            type="button"
            onClick={() => setShowManualHint(false)}
            className="text-zinc-400 hover:text-white shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
