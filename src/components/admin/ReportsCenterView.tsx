import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { JoinedTaxRecord, VehicleRecord } from '../../types/rto';
import {
  FINANCIAL_YEARS,
  getCurrentFinancialYear,
  QUARTER_LABELS,
} from '../../utils/rtoDates';
import {
  downloadVehicleTemplateExcel,
  exportTaxRecordsToExcel,
  exportTaxRecordsToPDF,
  exportVehiclesToExcel,
  exportVehiclesToPDF,
} from '../../utils/exportUtils';

interface ReportsCenterViewProps {
  vehicles: VehicleRecord[];
  taxRecords: JoinedTaxRecord[];
  businessName: string;
}

export const ReportsCenterView: React.FC<ReportsCenterViewProps> = ({
  vehicles,
  taxRecords,
  businessName,
}) => {
  const [fy, setFy] = useState(getCurrentFinancialYear());
  const fyTax = taxRecords.filter((t) => t.financialYear === fy);
  const fySummary = {
    totalTax: fyTax.reduce((s, r) => s + r.taxAmount, 0),
    totalPaid: fyTax
      .filter((r) => r.paymentStatus === 'Paid')
      .reduce((s, r) => s + r.taxAmount, 0),
    outstanding: 0,
    vehicleCount: new Set(fyTax.map((r) => r.vehicleId)).size,
  };
  fySummary.outstanding = fySummary.totalTax - fySummary.totalPaid;

  const allSummary = {
    totalTax: taxRecords.reduce((s, r) => s + r.taxAmount, 0),
    totalPaid: taxRecords
      .filter((r) => r.paymentStatus === 'Paid')
      .reduce((s, r) => s + r.taxAmount, 0),
    outstanding: 0,
    vehicleCount: new Set(taxRecords.map((r) => r.vehicleId)).size,
  };
  allSummary.outstanding = allSummary.totalTax - allSummary.totalPaid;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          PDF &amp; Excel Reports Center
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Generate branded PDF statements with page numbers and formatted Excel workbooks.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Vehicle Exports */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Vehicle Master Exports
            </h2>
            <span className="font-mono text-xs text-slate-500">
              {vehicles.length} vehicles
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Export the full fleet directory including FC, Insurance, State Permit, and National Permit expiry dates.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => exportVehiclesToExcel(vehicles)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              All Vehicles (.xlsx)
            </button>
            <button
              type="button"
              onClick={() =>
                exportVehiclesToPDF(
                  vehicles,
                  'Complete Vehicle Registry',
                  'All Registered Vehicles',
                  businessName
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B162C] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              All Vehicles (.pdf)
            </button>
            <button
              type="button"
              onClick={downloadVehicleTemplateExcel}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-4 w-4 text-blue-600" />
              Import Template
            </button>
          </div>
        </div>

        {/* Financial Year Tax Exports */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Financial Year Tax Exports
            </h2>
            <select
              value={fy}
              onChange={(e) => setFy(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono font-semibold"
            >
              {FINANCIAL_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Download FY {fy} consolidated or all-time tax ledgers with Indian Rupee totals and payment dates.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() =>
                exportTaxRecordsToExcel(
                  fyTax,
                  fySummary,
                  `ArulJothi_Tax_FY_${fy}.xlsx`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              FY {fy} Excel
            </button>
            <button
              type="button"
              onClick={() =>
                exportTaxRecordsToPDF(
                  fyTax,
                  `Financial Year ${fy} Tax Report`,
                  `FY ${fy} (Q1–Q4)`,
                  fySummary,
                  businessName,
                  `ArulJothi_Tax_FY_${fy}.pdf`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              FY {fy} PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportTaxRecordsToPDF(
                  taxRecords,
                  'All-Time Tax Ledger',
                  'All Financial Years',
                  allSummary,
                  businessName,
                  'ArulJothi_All_Tax_Records.pdf'
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileText className="h-4 w-4 text-red-600" />
              All-Time PDF
            </button>
          </div>
        </div>
      </div>

      {/* Quarter-by-Quarter Quick Export Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Quarter-Wise Quick Downloads (FY {fy})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => {
            const qList = fyTax.filter((r) => r.quarter === q);
            const qTotal = qList.reduce((s, r) => s + r.taxAmount, 0);
            const qPaid = qList
              .filter((r) => r.paymentStatus === 'Paid')
              .reduce((s, r) => s + r.taxAmount, 0);
            const qSum = {
              totalTax: qTotal,
              totalPaid: qPaid,
              outstanding: qTotal - qPaid,
              vehicleCount: new Set(qList.map((r) => r.vehicleId)).size,
            };

            return (
              <div
                key={q}
                className="rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {QUARTER_LABELS[q]}
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    {qList.length} records
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportTaxRecordsToExcel(
                        qList,
                        qSum,
                        `ArulJothi_${q}_${fy}.xlsx`
                      )
                    }
                    className="flex-1 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportTaxRecordsToPDF(
                        qList,
                        `${q} Tax Report`,
                        `${QUARTER_LABELS[q]} · FY ${fy}`,
                        qSum,
                        businessName,
                        `ArulJothi_${q}_${fy}.pdf`
                      )
                    }
                    className="flex-1 py-1.5 rounded-lg bg-[#0B162C] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    PDF
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
