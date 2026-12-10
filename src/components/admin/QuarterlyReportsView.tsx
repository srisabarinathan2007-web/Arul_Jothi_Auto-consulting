import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { JoinedTaxRecord, QuarterCode } from '../../types/rto';
import {
  FINANCIAL_YEARS,
  formatDisplayDate,
  formatINR,
  getCurrentFinancialYear,
  getQuarterDateRangeText,
  getQuarterOrder,
  QUARTER_LABELS,
} from '../../utils/rtoDates';
import {
  exportTaxRecordsToExcel,
  exportTaxRecordsToPDF,
} from '../../utils/exportUtils';
import { QuarterlyTaxChart } from '../Charts';

interface QuarterlyReportsViewProps {
  taxRecords: JoinedTaxRecord[];
  businessName: string;
  defaultFinancialYear: string;
}

type ReportScope = 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'FY';

const QUARTERS: QuarterCode[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export const QuarterlyReportsView: React.FC<QuarterlyReportsViewProps> = ({
  taxRecords,
  businessName,
  defaultFinancialYear,
}) => {
  const [financialYear, setFinancialYear] = useState(
    defaultFinancialYear || getCurrentFinancialYear()
  );
  const [reportScope, setReportScope] = useState<ReportScope>('FY');

  const scopedRecords = useMemo(() => {
    return taxRecords
      .filter((r) => {
        if (reportScope === 'ALL') return true;
        if (r.financialYear !== financialYear) return false;
        if (reportScope === 'FY') return true;
        return r.quarter === reportScope;
      })
      .sort((a, b) => {
        if (a.financialYear !== b.financialYear) {
          return b.financialYear.localeCompare(a.financialYear);
        }
        return getQuarterOrder(a.quarter) - getQuarterOrder(b.quarter);
      });
  }, [taxRecords, financialYear, reportScope]);

  const summary = useMemo(() => {
    const totalTax = scopedRecords.reduce((s, r) => s + r.taxAmount, 0);
    const totalPaid = scopedRecords
      .filter((r) => r.paymentStatus === 'Paid')
      .reduce((s, r) => s + r.taxAmount, 0);
    const outstanding = totalTax - totalPaid;
    const vehicleCount = new Set(scopedRecords.map((r) => r.vehicleId)).size;
    return { totalTax, totalPaid, outstanding, vehicleCount };
  }, [scopedRecords]);

  const chartData = useMemo(() => {
    return QUARTERS.map((q) => {
      const items = taxRecords.filter(
        (r) => r.financialYear === financialYear && r.quarter === q
      );
      const total = items.reduce((s, r) => s + r.taxAmount, 0);
      const paid = items
        .filter((r) => r.paymentStatus === 'Paid')
        .reduce((s, r) => s + r.taxAmount, 0);
      return {
        quarter: q,
        label: getQuarterDateRangeText(financialYear, q),
        total,
        paid,
        pending: total - paid,
        count: items.length,
      };
    });
  }, [taxRecords, financialYear]);

  const reportTitleMap: Record<ReportScope, string> = {
    ALL: 'All Records Tax Report',
    Q1: 'Q1 Tax Report (April to June)',
    Q2: 'Q2 Tax Report (July to September)',
    Q3: 'Q3 Tax Report (October to December)',
    Q4: 'Q4 Tax Report (January to March)',
    FY: `Financial Year Report (${financialYear})`,
  };

  const periodLabel =
    reportScope === 'ALL'
      ? 'All Financial Years'
      : reportScope === 'FY'
      ? `Financial Year ${financialYear}`
      : `${QUARTER_LABELS[reportScope]} · FY ${financialYear}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Quarterly &amp; Financial Year Tax Reports
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Comprehensive collection summaries, outstanding balances, and audit-ready PDF/Excel exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportTaxRecordsToExcel(
                scopedRecords,
                summary,
                `ArulJothi_${reportScope}_Report_${financialYear}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Download Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportTaxRecordsToPDF(
                scopedRecords,
                reportTitleMap[reportScope],
                periodLabel,
                summary,
                businessName,
                `ArulJothi_${reportScope}_Report_${financialYear}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B162C] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ALL', 'All Records'],
              ['Q1', 'Q1 Report'],
              ['Q2', 'Q2 Report'],
              ['Q3', 'Q3 Report'],
              ['Q4', 'Q4 Report'],
              ['FY', 'Financial Year Report'],
            ] as Array<[ReportScope, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setReportScope(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                reportScope === key
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {reportScope !== 'ALL' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">FY:</span>
            <select
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {FINANCIAL_YEARS.map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Total Tax Amount</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {formatINR(summary.totalTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Total Paid Amount</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            {formatINR(summary.totalPaid)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Outstanding Amount</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-amber-700">
            {formatINR(summary.outstanding)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Number of Vehicles</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {summary.vehicleCount}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
          Quarter-Wise Tax Collection Chart (FY {financialYear})
        </h2>
        <QuarterlyTaxChart data={chartData} financialYear={financialYear} />
      </div>

      {/* Report Ledger Preview */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800">
            {reportTitleMap[reportScope]} ({scopedRecords.length} entries)
          </span>
          <span className="text-slate-500">{periodLabel}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">S.No</th>
                <th className="px-4 py-2.5 font-semibold">Vehicle Number</th>
                <th className="px-4 py-2.5 font-semibold">Owner Name</th>
                <th className="px-4 py-2.5 font-semibold">FY</th>
                <th className="px-4 py-2.5 font-semibold">Tax Type</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tax Amount</th>
                <th className="px-4 py-2.5 font-semibold text-right">GT</th>
                <th className="px-4 py-2.5 font-semibold">Paid Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    No records match this report scope.
                  </td>
                </tr>
              ) : (
                scopedRecords.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {r.vehicleNumber}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{r.ownerName}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {r.financialYear}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{r.taxTypeLabel}</td>
                    <td className="px-4 py-2.5 font-mono text-right font-semibold text-slate-900">
                      {formatINR(r.taxAmount)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-slate-700">
                      {formatINR(r.gtAmount)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {r.paidDate ? formatDisplayDate(r.paidDate) : 'Pending'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
