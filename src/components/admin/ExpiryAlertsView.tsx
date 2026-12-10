import React, { useMemo, useState } from 'react';
import { CalendarClock, FileSpreadsheet, FileText } from 'lucide-react';
import type {
  DocumentType,
  ExpiryFilterPeriod,
  VehicleRecord,
} from '../../types/rto';
import {
  DOCUMENT_TYPE_LABELS,
  EXPIRY_PERIOD_LABELS,
  formatDisplayDate,
  getDaysUntilDate,
  getExpiryStatus,
  matchesExpiryFilter,
} from '../../utils/rtoDates';
import {
  exportExpiryAlertsToExcel,
  exportVehiclesToPDF,
} from '../../utils/exportUtils';
import { ExpiryBadge } from '../ExpiryBadge';

interface ExpiryAlertsViewProps {
  vehicles: VehicleRecord[];
  businessName: string;
  expiryWarningDays: number;
}

const DOC_OPTIONS: DocumentType[] = [
  'fcDate',
  'insuranceDate',
  'permitDate',
  'nationalPermitDate',
];

const PERIOD_OPTIONS: ExpiryFilterPeriod[] = [
  'this_month',
  'one_month',
  'today',
  'tomorrow',
  'one_week',
  'seven_days',
  'one_day_before',
];

export const ExpiryAlertsView: React.FC<ExpiryAlertsViewProps> = ({
  vehicles,
  businessName,
  expiryWarningDays,
}) => {
  const [docType, setDocType] = useState<DocumentType>('fcDate');
  const [period, setPeriod] = useState<ExpiryFilterPeriod>('one_month');
  const [includeExpired, setIncludeExpired] = useState(false);

  const matchingVehicles = useMemo(() => {
    return vehicles
      .filter((v) => {
        const dateStr = v[docType];
        if (!dateStr) return false;
        const diff = getDaysUntilDate(dateStr);
        if (includeExpired && diff !== null && diff < 0) return true;
        return matchesExpiryFilter(dateStr, period);
      })
      .sort((a, b) => a[docType].localeCompare(b[docType]));
  }, [vehicles, docType, period, includeExpired]);

  const periodLabel = EXPIRY_PERIOD_LABELS[period];
  const docLabel = DOCUMENT_TYPE_LABELS[docType];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Document Expiry Alerts
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Dependent date-comparison filters across FC, Insurance, Permit, and National Permit records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportExpiryAlertsToExcel(
                matchingVehicles,
                docType,
                periodLabel,
                `ArulJothi_Expiry_${docType}_${period}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportVehiclesToPDF(
                matchingVehicles,
                `Expiry Alerts: ${docLabel}`,
                periodLabel,
                businessName,
                `ArulJothi_Expiry_${docType}_${period}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Dependent Two-Stage Filter Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              1. Document Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DOC_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDocType(opt)}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer whitespace-nowrap ${
                    docType === opt
                      ? 'bg-[#0B162C] border-[#0B162C] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {DOCUMENT_TYPE_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              2. Time Period ({docLabel})
            </label>
            <div className="flex flex-wrap gap-2">
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    period === p
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {EXPIRY_PERIOD_LABELS[p]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <CalendarClock className="h-4 w-4 text-blue-600" />
            <span>
              Active Rule: <strong>{docLabel}</strong> falling in{' '}
              <strong>{periodLabel}</strong>
            </span>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
            <input
              type="checkbox"
              checked={includeExpired}
              onChange={(e) => setIncludeExpired(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Also include already Expired documents
          </label>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 text-xs">
          <span className="font-semibold text-slate-800">
            Matching Vehicles ({matchingVehicles.length})
          </span>
          <span className="text-slate-500">
            Sorted chronologically by {docLabel}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">S.No</th>
                <th className="px-4 py-3 font-semibold">Vehicle Number</th>
                <th className="px-4 py-3 font-semibold">Owner Name</th>
                <th className="px-4 py-3 font-semibold">Phone Number</th>
                <th className="px-4 py-3 font-semibold">{docLabel}</th>
                <th className="px-4 py-3 font-semibold">Expiry Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchingVehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                    No vehicles have a {docLabel} matching &ldquo;{periodLabel}&rdquo;.
                  </td>
                </tr>
              ) : (
                matchingVehicles.map((v, idx) => {
                  const dateVal = v[docType];
                  const status = getExpiryStatus(dateVal, expiryWarningDays);
                  const daysLeft = getDaysUntilDate(dateVal);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {v.vehicleNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {v.ownerName}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                        {v.phoneNumber}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatDisplayDate(dateVal)} ({dateVal})
                      </td>
                      <td className="px-4 py-3">
                        <ExpiryBadge status={status} daysLeft={daysLeft} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
