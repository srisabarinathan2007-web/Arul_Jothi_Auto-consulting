import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import type { VehicleRecord } from '../../types/rto';
import { importFleetVehiclesBatch } from '../../services/rtoService';
import {
  PDF_FLEET_SOURCE_NAME,
  PDF_FLEET_VEHICLES,
} from '../../data/pdfFleetRecords';
import {
  normalizeDateInput,
  normalizeVehicleNumber,
} from '../../utils/rtoDates';
import {
  downloadVehicleTemplateExcel,
  exportFailedRowsToExcel,
} from '../../utils/exportUtils';

interface BulkImportViewProps {
  existingVehicles: VehicleRecord[];
  actor: { uid: string; email: string };
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

interface ParsedRow {
  rowNumber: number;
  vehicleNumber: string;
  ownerName: string;
  phoneNumber: string;
  vehicleType: string;
  customerEmail: string;
  fcDate: string;
  insuranceDate: string;
  permitDate: string;
  nationalPermitDate: string;
  errors: string[];
  raw: Record<string, unknown>;
}

function pickField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const match = keys.find(
      (k) => k.trim().toLowerCase() === cand.trim().toLowerCase()
    );
    if (match !== undefined) return row[match];
  }
  return '';
}

export const BulkImportView: React.FC<BulkImportViewProps> = ({
  existingVehicles,
  actor,
  onRefresh,
  onToast,
}) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<{
    successCount: number;
    failedCount: number;
    failedRows: Array<Record<string, unknown>>;
  } | null>(null);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setSummary(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        onToast('error', 'Empty Workbook', 'No worksheet found inside the file.');
        return;
      }

      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[sheetName],
        { defval: '' }
      );

      const existingSet = new Set(
        existingVehicles.map((v) => normalizeVehicleNumber(v.vehicleNumber))
      );
      const seenInFile = new Set<string>();

      const validated: ParsedRow[] = rawJson.map((raw, idx) => {
        const rowNumber = idx + 2; // Excel header is row 1
        const errors: string[] = [];

        const rawVeh = String(
          pickField(raw, ['Vehicle Number', 'vehicleNumber', 'Vehicle No', 'Reg No'])
        );
        const vehicleNumber = normalizeVehicleNumber(rawVeh);
        const ownerName = String(
          pickField(raw, ['Owner Name', 'ownerName', 'Owner'])
        ).trim();
        const phoneNumber = String(
          pickField(raw, ['Phone Number', 'phoneNumber', 'Phone', 'Mobile'])
        ).trim();
        const vehicleType =
          String(pickField(raw, ['Vehicle Type', 'vehicleType', 'Type'])).trim() ||
          'Goods Carrier';
        const customerEmail = String(
          pickField(raw, ['Customer Email', 'customerEmail', 'Email'])
        )
          .trim()
          .toLowerCase();

        const rawFc = pickField(raw, ['FC Expiry Date', 'FC Date', 'fcDate']);
        const rawIns = pickField(raw, [
          'Insurance Expiry Date',
          'Insurance Date',
          'insuranceDate',
        ]);
        const rawPermit = pickField(raw, [
          'Permit Expiry Date',
          'Permit Date',
          'permitDate',
        ]);
        const rawNp = pickField(raw, [
          'National Permit Expiry Date',
          'National Permit Date',
          'nationalPermitDate',
        ]);

        const fcDate = normalizeDateInput(rawFc);
        const insuranceDate = normalizeDateInput(rawIns);
        const permitDate = normalizeDateInput(rawPermit);
        const nationalPermitDate = normalizeDateInput(rawNp);

        if (!vehicleNumber || vehicleNumber.length < 4) {
          errors.push('Missing or invalid Vehicle Number');
        } else if (existingSet.has(vehicleNumber)) {
          errors.push(`Duplicate: ${vehicleNumber} already exists in database`);
        } else if (seenInFile.has(vehicleNumber)) {
          errors.push(`Duplicate: ${vehicleNumber} appears multiple times in file`);
        } else {
          seenInFile.add(vehicleNumber);
        }

        if (!ownerName) errors.push('Owner Name is required');
        if (!phoneNumber || phoneNumber.length < 7) {
          errors.push('Valid Phone Number is required');
        }
        if (String(rawFc).trim() && !fcDate) {
          errors.push('Invalid FC Expiry Date (use YYYY-MM-DD)');
        }
        if (String(rawIns).trim() && !insuranceDate) {
          errors.push('Invalid Insurance Expiry Date (use YYYY-MM-DD)');
        }
        if (String(rawPermit).trim() && !permitDate) {
          errors.push('Invalid Permit Expiry Date (use YYYY-MM-DD)');
        }
        if (String(rawNp).trim() && !nationalPermitDate) {
          errors.push('Invalid National Permit Date (use YYYY-MM-DD)');
        }

        return {
          rowNumber,
          vehicleNumber,
          ownerName,
          phoneNumber,
          vehicleType,
          customerEmail,
          fcDate,
          insuranceDate,
          permitDate,
          nationalPermitDate,
          errors,
          raw,
        };
      });

      setParsedRows(validated);
      if (validated.length === 0) {
        onToast('info', 'No Rows Found', 'The uploaded sheet contains 0 data rows.');
      }
    } catch (err) {
      onToast(
        'error',
        'Parse Error',
        err instanceof Error ? err.message : 'Could not read Excel/CSV file.'
      );
    }
  };

  const handleLoadUploadedPdf = () => {
    setSummary(null);
    setFileName(PDF_FLEET_SOURCE_NAME);
    const existingSet = new Set(
      existingVehicles.map((v) => normalizeVehicleNumber(v.vehicleNumber))
    );
    const validated: ParsedRow[] = PDF_FLEET_VEHICLES.map((item, idx) => {
      const errors: string[] = [];
      if (existingSet.has(item.vehicleNumber)) {
        errors.push(`Already registered: ${item.vehicleNumber}`);
      }
      return {
        rowNumber: idx + 1,
        vehicleNumber: item.vehicleNumber,
        ownerName: item.ownerName,
        phoneNumber: item.phoneNumber,
        vehicleType: item.vehicleType,
        customerEmail: '',
        fcDate: item.fcDate,
        insuranceDate: item.insuranceDate,
        permitDate: item.permitDate,
        nationalPermitDate: item.nationalPermitDate,
        errors,
        raw: item as unknown as Record<string, unknown>,
      };
    });
    setParsedRows(validated);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    const failedRows: Array<Record<string, unknown>> = [];
    const validRows = parsedRows.filter((r) => r.errors.length === 0);

    parsedRows
      .filter((r) => r.errors.length > 0)
      .forEach((row) => {
        failedRows.push({
          Row: row.rowNumber,
          'Vehicle Number': row.vehicleNumber || '—',
          'Owner Name': row.ownerName || '—',
          'Phone Number': row.phoneNumber || '—',
          'FC Expiry Date': row.fcDate || '—',
          'Insurance Expiry Date': row.insuranceDate || '—',
          'Permit Expiry Date': row.permitDate || '—',
          'National Permit Expiry Date': row.nationalPermitDate || '—',
          'Error Reason': row.errors.join('; '),
        });
      });

    let successCount = 0;
    try {
      if (validRows.length > 0) {
        const res = await importFleetVehiclesBatch(
          validRows.map((row) => ({
            vehicleNumber: row.vehicleNumber,
            ownerName: row.ownerName,
            phoneNumber: row.phoneNumber,
            customerId: '',
            customerUid: '',
            customerEmail: row.customerEmail,
            vehicleType: row.vehicleType,
            fcDate: row.fcDate,
            insuranceDate: row.insuranceDate,
            permitDate: row.permitDate,
            nationalPermitDate: row.nationalPermitDate,
          })),
          existingVehicles,
          actor,
          fileName ? `Imported ${fileName}` : 'Bulk fleet import'
        );
        successCount = res.addedCount;
      }
    } catch (err) {
      onToast(
        'error',
        'Bulk Import Error',
        err instanceof Error ? err.message : 'Database batch insert failed.'
      );
    }

    setSummary({
      successCount,
      failedCount: failedRows.length,
      failedRows,
    });
    setImporting(false);
    await onRefresh();
    onToast(
      successCount > 0 ? 'success' : 'info',
      'Bulk Import Completed',
      `${successCount} imported, ${failedRows.length} skipped.`
    );
  };

  const validCount = parsedRows.filter((r) => r.errors.length === 0).length;
  const invalidCount = parsedRows.length - validCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Bulk Vehicle Excel &amp; CSV Import
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload .xlsx or .csv sheets, preview validation errors, prevent duplicates, and export failed rows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadUploadedPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Sync Uploaded Fleet PDF ({PDF_FLEET_VEHICLES.length})
          </button>
          <button
            type="button"
            onClick={downloadVehicleTemplateExcel}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-blue-600" />
            Download Sample Template
          </button>
        </div>
      </div>

      {/* Upload Dropzone */}
      <label className="block rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center hover:border-blue-500 hover:bg-blue-50/20 transition-colors cursor-pointer">
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          className="hidden"
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 mb-3">
          <Upload className="h-6 w-6" />
        </div>
        <div className="font-display text-sm font-semibold text-slate-900">
          {fileName ? `Selected: ${fileName}` : 'Click to upload Excel (.xlsx) or CSV (.csv)'}
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Required columns: Vehicle Number, Owner Name, Phone Number · Dates in YYYY-MM-DD or DD/MM/YYYY
        </p>
      </label>

      {/* Import Result Summary */}
      {summary && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              <div>
                <div className="font-mono text-lg font-bold">{summary.successCount}</div>
                <div className="text-xs">Successfully Imported</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-red-700">
              <AlertCircle className="h-5 w-5" />
              <div>
                <div className="font-mono text-lg font-bold">{summary.failedCount}</div>
                <div className="text-xs">Failed / Skipped Rows</div>
              </div>
            </div>
          </div>

          {summary.failedRows.length > 0 && (
            <button
              type="button"
              onClick={() => exportFailedRowsToExcel(summary.failedRows)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download Failed Rows (.xlsx)
            </button>
          )}
        </div>
      )}

      {/* Preview Table */}
      {parsedRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
            <div className="text-xs text-slate-700 font-medium">
              Previewing <strong>{parsedRows.length}</strong> rows ·{' '}
              <span className="text-emerald-700 font-semibold">{validCount} valid</span> ·{' '}
              <span className="text-red-700 font-semibold">{invalidCount} invalid/duplicate</span>
            </div>

            <button
              type="button"
              disabled={importing || validCount === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {importing
                ? 'Importing Vehicles...'
                : `Import ${validCount} Valid Vehicle(s)`}
            </button>
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Row</th>
                  <th className="px-3.5 py-2.5 font-semibold">Vehicle Number</th>
                  <th className="px-3.5 py-2.5 font-semibold">Owner Name</th>
                  <th className="px-3.5 py-2.5 font-semibold">Phone</th>
                  <th className="px-3.5 py-2.5 font-semibold">FC Date</th>
                  <th className="px-3.5 py-2.5 font-semibold">Insurance</th>
                  <th className="px-3.5 py-2.5 font-semibold">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsedRows.map((r) => (
                  <tr
                    key={r.rowNumber}
                    className={r.errors.length > 0 ? 'bg-red-50/50' : ''}
                  >
                    <td className="px-3.5 py-2.5 font-mono text-slate-500">
                      #{r.rowNumber}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">
                      {r.vehicleNumber || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-800">
                      {r.ownerName || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700">
                      {r.phoneNumber || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700">
                      {r.fcDate || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700">
                      {r.insuranceDate || '—'}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {r.errors.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Valid
                        </span>
                      ) : (
                        <span className="text-red-700 font-medium">
                          {r.errors.join(' · ')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
