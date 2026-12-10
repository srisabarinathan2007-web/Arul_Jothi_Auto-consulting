import React, { useState } from 'react';
import type { QuarterCode, VehicleRecord } from '../types/rto';
import { formatINR, getExpiryStatus } from '../utils/rtoDates';

interface DocumentExpiryChartProps {
  vehicles: VehicleRecord[];
}

export const DocumentExpiryChart: React.FC<DocumentExpiryChartProps> = ({
  vehicles,
}) => {
  const categories = [
    { key: 'fcDate' as const, label: 'FC (Fitness)' },
    { key: 'insuranceDate' as const, label: 'Insurance' },
    { key: 'permitDate' as const, label: 'State Permit' },
    { key: 'nationalPermitDate' as const, label: 'National Permit' },
  ];

  const stats = categories.map((cat) => {
    let expired = 0;
    let dueSoon = 0;
    let healthy = 0;
    vehicles.forEach((v) => {
      const st = getExpiryStatus(v[cat.key], 30);
      if (st === 'Expired') expired++;
      else if (st === 'Due Today' || st === 'Due Soon') dueSoon++;
      else if (st === 'Upcoming') healthy++;
    });
    const total = expired + dueSoon + healthy;
    return { ...cat, expired, dueSoon, healthy, total };
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>Document compliance status across registered fleet</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Upcoming (&gt;30d)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Due Soon / Today
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
            Expired
          </span>
        </div>
      </div>

      <div className="space-y-3.5">
        {stats.map((row) => {
          const safeTotal = row.total || 1;
          const healthyPct = (row.healthy / safeTotal) * 100;
          const soonPct = (row.dueSoon / safeTotal) * 100;
          const expPct = (row.expired / safeTotal) * 100;

          return (
            <div key={row.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">{row.label}</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {row.healthy} valid · {row.dueSoon} due · {row.expired} expired
                </span>
              </div>
              <div className="h-3 w-full rounded-md bg-slate-100 overflow-hidden flex">
                {row.total > 0 ? (
                  <>
                    <div
                      style={{ width: `${healthyPct}%` }}
                      className="bg-emerald-600 transition-all duration-300"
                      title={`Upcoming: ${row.healthy}`}
                    />
                    <div
                      style={{ width: `${soonPct}%` }}
                      className="bg-amber-500 transition-all duration-300"
                      title={`Due Soon/Today: ${row.dueSoon}`}
                    />
                    <div
                      style={{ width: `${expPct}%` }}
                      className="bg-red-600 transition-all duration-300"
                      title={`Expired: ${row.expired}`}
                    />
                  </>
                ) : (
                  <div className="w-full bg-slate-200" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface QuarterlyCollectionDatum {
  quarter: QuarterCode;
  label: string;
  total: number;
  paid: number;
  pending: number;
  count: number;
}

export const QuarterlyTaxChart: React.FC<{
  data: QuarterlyCollectionDatum[];
  financialYear: string;
}> = ({ data, financialYear }) => {
  const [hovered, setHovered] = useState<QuarterCode | null>(null);
  const maxVal = Math.max(...data.map((d) => d.total), 1000);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>Quarter-wise Tax Collection — FY {financialYear}</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
            Paid Amount
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" />
            Outstanding
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4 items-end h-52 pt-6 pb-2 border-b border-slate-200">
        {data.map((item) => {
          const paidHeight = Math.round((item.paid / maxVal) * 140);
          const pendingHeight = Math.round((item.pending / maxVal) * 140);
          const isHovered = hovered === item.quarter;

          return (
            <div
              key={item.quarter}
              onMouseEnter={() => setHovered(item.quarter)}
              onMouseLeave={() => setHovered(null)}
              className="relative flex flex-col items-center justify-end h-full group cursor-pointer"
            >
              {isHovered && (
                <div className="absolute -top-2 z-10 bg-slate-900 text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-lg whitespace-nowrap pointer-events-none">
                  <div className="font-semibold">{item.quarter} ({item.count} entries)</div>
                  <div className="font-mono tabular-nums text-blue-300">
                    Paid: {formatINR(item.paid)}
                  </div>
                  <div className="font-mono tabular-nums text-amber-300">
                    Due: {formatINR(item.pending)}
                  </div>
                </div>
              )}

              <div className="w-full max-w-[56px] flex flex-col justify-end items-stretch rounded-t-md overflow-hidden transition-transform duration-150 group-hover:-translate-y-0.5">
                {item.pending > 0 && (
                  <div
                    style={{ height: `${Math.max(pendingHeight, 4)}px` }}
                    className="bg-slate-300 w-full"
                  />
                )}
                {item.paid > 0 && (
                  <div
                    style={{ height: `${Math.max(paidHeight, 4)}px` }}
                    className="bg-blue-600 w-full"
                  />
                )}
                {item.total === 0 && (
                  <div className="h-1 bg-slate-200 w-full" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-4 text-center">
        {data.map((item) => (
          <div key={item.quarter}>
            <div className="text-xs font-semibold text-slate-900">
              {item.quarter}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{item.label}</div>
            <div className="text-xs font-mono tabular-nums font-medium text-slate-700 mt-0.5">
              {formatINR(item.total)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
