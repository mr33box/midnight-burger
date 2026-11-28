import React from 'react';

interface BrandLogoProps {
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({
  logoUrl,
  size = 'md',
  className = '',
}: BrandLogoProps) {
  const dims =
    size === 'lg'
      ? 'w-20 h-20'
      : size === 'sm'
      ? 'w-10 h-10'
      : 'w-14 h-14';

  if (logoUrl && logoUrl.trim().length > 0) {
    return (
      <div
        className={`${dims} rounded-2xl overflow-hidden border border-orange-500/30 bg-[#1a1a1a] flex items-center justify-center shrink-0 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt="شعار برغر منتصف ليل"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} rounded-2xl bg-gradient-to-br from-orange-500/15 to-amber-500/5 border border-orange-500/30 flex items-center justify-center shadow-[0_0_24px_rgba(249,115,22,0.18)] shrink-0 ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[72%] h-[72%]"
        aria-hidden="true"
      >
        {/* Crescent moon (midnight touch) */}
        <path
          d="M47 10C43.5 10.6 41 13.7 41.5 17.3C42 20.8 45.2 23.2 48.7 22.7C49.9 22.5 51 22 51.9 21.2C49.7 23.8 46.2 25.1 42.6 24.3C38.4 23.3 35.5 19.3 36.2 15C36.8 11.4 39.8 8.7 43.4 8.5C44.7 8.4 45.9 9 47 10Z"
          fill="#FB923C"
        />
        {/* Sparkle */}
        <circle cx="53" cy="12" r="1.6" fill="#FDBA74" />
        {/* Top burger bun */}
        <path
          d="M14 31C14 23.2 22 18 32 18C42 18 50 23.2 50 31H14Z"
          stroke="#F97316"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Sesame seeds */}
        <circle cx="25" cy="24" r="1.2" fill="#FDBA74" />
        <circle cx="32" cy="22" r="1.2" fill="#FDBA74" />
        <circle cx="39" cy="24.5" r="1.2" fill="#FDBA74" />
        {/* Lettuce wave */}
        <path
          d="M12 35.5C15 33.5 18 37.5 21 35.5C24 33.5 27 37.5 30 35.5C33 33.5 36 37.5 39 35.5C42 33.5 45 37.5 48 35.5C50 34 51.5 35 52 35.5"
          stroke="#FB923C"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Patty + melted cheese */}
        <rect
          x="13"
          y="39.5"
          width="38"
          height="6"
          rx="3"
          fill="#F97316"
        />
        {/* Bottom bun */}
        <path
          d="M15 49.5H49C49 52.8 46.3 55 42.5 55H21.5C17.7 55 15 52.8 15 49.5Z"
          stroke="#F97316"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
