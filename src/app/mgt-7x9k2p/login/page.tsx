'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { Loader2, Lock, LogIn, ShieldCheck, User } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { AdminPwaInstallButton } from '@/components/admin/AdminPwaInstallButton';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

export default function ManagementLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = setInterval(() => {
      setCooldownSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSeconds]);

  const initTurnstile = () => {
    if (
      !TURNSTILE_SITE_KEY ||
      !turnstileRef.current ||
      !window.turnstile ||
      widgetIdRef.current
    ) {
      return;
    }
    widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'dark',
      callback: (token: string) => setTurnstileToken(token),
      'expired-callback': () => setTurnstileToken(''),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/mgt-7x9k2p/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          turnstileToken: TURNSTILE_SITE_KEY ? turnstileToken : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (res.status === 429 && data.retryAfterSeconds) {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        if (TURNSTILE_SITE_KEY && window.turnstile && widgetIdRef.current) {
          window.turnstile.reset(widgetIdRef.current);
          setTurnstileToken('');
        }
        setError(data.error || 'بيانات الدخول غير صحيحة');
        setLoading(false);
        return;
      }
      router.replace('/mgt-7x9k2p');
      router.refresh();
    } catch {
      setError('خطأ في الاتصال بالخادم');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111111] text-white flex items-center justify-center p-4">
      {TURNSTILE_SITE_KEY && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={initTurnstile}
        />
      )}

      <div className="w-full max-w-md bg-[#171717] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo size="lg" />
          <div>
            <h1 className="text-2xl font-black text-white flex items-center justify-center gap-2">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
              بوابة الإدارة المحمية
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              برغر منتصف ليل — دخول الإدارة المصرح لها فقط
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-username"
              className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5 text-orange-400" />
              اسم المستخدم
            </label>
            <input
              id="admin-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              dir="ltr"
              className="w-full h-12 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none px-4 text-sm text-white text-right placeholder:text-zinc-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-orange-400" />
              كلمة المرور
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              dir="ltr"
              className="w-full h-12 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none px-4 text-sm text-white text-right placeholder:text-zinc-600"
            />
          </div>

          {TURNSTILE_SITE_KEY && (
            <div className="flex justify-center pt-1">
              <div ref={turnstileRef} />
            </div>
          )}

          {(error || cooldownSeconds > 0) && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs font-semibold text-red-300 text-center">
              {cooldownSeconds > 0
                ? `تم تفعيل الحماية مؤقتاً. أعد المحاولة بعد ${cooldownSeconds} ثانية.`
                : error}
            </div>
          )}

          <button
            type="submit"
            disabled={
              loading ||
              cooldownSeconds > 0 ||
              (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)
            }
            className="w-full h-12 rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-black font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري التحقق...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>دخول لوحة التحكم</span>
              </>
            )}
          </button>

          <AdminPwaInstallButton variant="full" />
        </form>
      </div>
    </div>
  );
}
