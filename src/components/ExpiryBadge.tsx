import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { ExpiryStatus } from '../types/rto';

interface ExpiryBadgeProps {
  status: ExpiryStatus | null;
  daysLeft?: number | null;
}

export const ExpiryBadge: React.FC<ExpiryBadgeProps> = ({ status, daysLeft }) => {
  if (!status) {
    return <span className="text-xs text-slate-400">Not Applicable</span>;
  }

  const styles: Record<ExpiryStatus, { text: string; bg: string; icon: React.ReactNode }> = {
    Expired: {
      text: 'text-red-700',
      bg: 'bg-red-50 border-red-200',
      icon: <XCircle className="h-3.5 w-3.5 shrink-0" />,
    },
    'Due Today': {
      text: 'text-red-700',
      bg: 'bg-red-50 border-red-200',
      icon: <AlertCircle className="h-3.5 w-3.5 shrink-0" />,
    },
    'Due Soon': {
      text: 'text-amber-800',
      bg: 'bg-amber-50 border-amber-200',
      icon: <Clock className="h-3.5 w-3.5 shrink-0" />,
    },
    Upcoming: {
      text: 'text-emerald-700',
      bg: 'bg-emerald-50 border-emerald-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />,
    },
  };

  const cfg = styles[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${cfg.bg} ${cfg.text}`}
    >
      {cfg.icon}
      <span>{status}</span>
      {typeof daysLeft === 'number' && (
        <span className="font-mono tabular-nums opacity-80">
          ({daysLeft === 0 ? 'Today' : daysLeft < 0 ? `${Math.abs(daysLeft)}d ago` : `${daysLeft}d`})
        </span>
      )}
    </span>
  );
};
