import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'dark',
  compact = false,
}) => {
  const isDark = variant === 'dark';

  return (
    <div className="flex items-center gap-3 select-none shrink-0">
      {/* Precision automotive emblem */}
      <div
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
          isDark
            ? 'bg-blue-600/15 border-blue-400/30 text-blue-400'
            : 'bg-slate-900 border-slate-800 text-white'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="h-6 w-6"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5 23L9.2 12.5C9.8 11 11.2 10 12.8 10H23.2C24.8 10 26.2 11 26.8 12.5L31 23"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 23H32V26.5C32 27.6 31.1 28.5 30 28.5H27.5C26.4 28.5 25.5 27.6 25.5 26.5V25.5H10.5V26.5C10.5 27.6 9.6 28.5 8.5 28.5H6C4.9 28.5 4 27.6 4 26.5V23Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 17.5H24.5"
            stroke="#3B82F6"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="9.5" cy="21" r="1.5" fill="#60A5FA" />
          <circle cx="26.5" cy="21" r="1.5" fill="#60A5FA" />
        </svg>
      </div>

      <div className="min-w-0">
        <div
          className={`font-display text-sm font-extrabold tracking-tight leading-tight whitespace-nowrap ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}
        >
          ARUL JOTHI AUTO CONSULTING
        </div>
        {!compact && (
          <div
            className={`text-[11px] font-medium tracking-wider leading-tight mt-0.5 whitespace-nowrap ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            RTO Services &amp; Vehicle Management
          </div>
        )}
      </div>
    </div>
  );
};
