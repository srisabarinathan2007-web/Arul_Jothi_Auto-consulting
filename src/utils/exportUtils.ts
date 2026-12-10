import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  DocumentType,
  JoinedTaxRecord,
  VehicleRecord,
} from '../types/rto';
import {
  DOCUMENT_TYPE_LABELS,
  formatDisplayDate,
  getExpiryStatus,
} from './rtoDates';

function formatCurrencyForPdf(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadVehicleTemplateExcel(): void {
  const sampleRows = [
    {
      'Vehicle Number': 'TN38AB1234',
      'Owner Name': 'Senthil Kumar',
      'Phone Number': '9842211001',
      'Vehicle Type': 'Goods Carrier',
      'Customer Email': 'senthil.fleet@example.com',
      'FC Expiry Date': '2027-02-15',
      'Insurance Expiry Date': '2026-12-28',
      'Permit Expiry Date': '2027-05-10',
      'National Permit Expiry Date': '2027-08-20',
    },
    {
      'Vehicle Number': 'TN37CD5678',
      'Owner Name': 'Lakshmi Narayanan',
      'Phone Number': '9842299002',
      'Vehicle Type': 'Cab / Taxi',
      'Customer Email': 'lakshmi.cabs@example.com',
      'FC Expiry Date': '2026-12-18',
      'Insurance Expiry Date': '2027-03-01',
      'Permit Expiry Date': '2026-12-30',
      'National Permit Expiry Date': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Vehicles_Template');
  XLSX.writeFile(wb, 'ArulJothi_Vehicle_Import_Template.xlsx');
}

export function exportVehiclesToExcel(
  vehicles: VehicleRecord[],
  filename = 'ArulJothi_Vehicles_Report.xlsx'
): void {
  const rows = vehicles.map((v, idx) => ({
    'S.No': idx + 1,
    'Vehicle Number': v.vehicleNumber,
    'Owner Name': v.ownerName,
    'Phone Number': v.phoneNumber,
    'Vehicle Type': v.vehicleType || '—',
    'FC Date': v.fcDate || '—',
    'Insurance Date': v.insuranceDate || '—',
    'Permit Date': v.permitDate || '—',
    'National Permit Date': v.nationalPermitDate || '—',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Vehicles');
  XLSX.writeFile(wb, filename);
}

export function exportExpiryAlertsToExcel(
  vehicles: VehicleRecord[],
  docType: DocumentType,
  periodLabel: string,
  filename = 'ArulJothi_Expiry_Alerts.xlsx'
): void {
  const rows = vehicles.map((v, idx) => {
    const expiryDate = v[docType];
    const status = getExpiryStatus(expiryDate) || '—';
    return {
      'S.No': idx + 1,
      'Vehicle Number': v.vehicleNumber,
      'Owner Name': v.ownerName,
      'Phone Number': v.phoneNumber,
      'Document Type': DOCUMENT_TYPE_LABELS[docType],
      'Expiry Date': expiryDate || '—',
      Status: status,
      'Filter Period': periodLabel,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Expiry_Alerts');
  XLSX.writeFile(wb, filename);
}

export function exportVehiclesToPDF(
  vehicles: VehicleRecord[],
  reportTitle: string,
  periodLabel: string,
  businessName = 'ARUL JOTHI AUTO CONSULTING',
  filename = 'ArulJothi_Vehicles_Report.pdf'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const generatedOn = new Date().toLocaleString('en-IN');

  const tableRows = vehicles.map((v, idx) => [
    String(idx + 1),
    v.vehicleNumber,
    v.ownerName,
    v.phoneNumber,
    v.fcDate ? formatDisplayDate(v.fcDate) : '—',
    v.insuranceDate ? formatDisplayDate(v.insuranceDate) : '—',
    v.permitDate ? formatDisplayDate(v.permitDate) : '—',
    v.nationalPermitDate ? formatDisplayDate(v.nationalPermitDate) : '—',
  ]);

  autoTable(doc, {
    startY: 92,
    head: [
      [
        'S.No',
        'Vehicle Number',
        'Owner Name',
        'Phone Number',
        'FC Date',
        'Insurance Date',
        'Permit Date',
        'National Permit Date',
      ],
    ],
    body: tableRows,
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [11, 22, 44],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { top: 92, left: 36, right: 36, bottom: 42 },
    didDrawPage: (data) => {
      doc.setFillColor(11, 22, 44);
      doc.rect(0, 0, doc.internal.pageSize.getWidth(), 68, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(businessName, 36, 28);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${reportTitle}  |  Period: ${periodLabel}`, 36, 48);
      doc.text(
        `Generated: ${generatedOn}`,
        doc.internal.pageSize.getWidth() - 36,
        48,
        { align: 'right' }
      );

      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8.5);
      doc.text(
        `${businessName} — RTO Services & Vehicle Management`,
        36,
        pageHeight - 20
      );
      doc.text(
        `Page ${data.pageNumber}`,
        doc.internal.pageSize.getWidth() - 36,
        pageHeight - 20,
        { align: 'right' }
      );
    },
  });

  // Update total page count in footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFillColor(255, 255, 255);
    doc.rect(
      doc.internal.pageSize.getWidth() - 120,
      pageHeight - 32,
      90,
      20,
      'F'
    );
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8.5);
    doc.text(
      `Page ${i} of ${totalPages}`,
      doc.internal.pageSize.getWidth() - 36,
      pageHeight - 20,
      { align: 'right' }
    );
  }

  doc.save(filename);
}

export function exportTaxRecordsToExcel(
  records: JoinedTaxRecord[],
  summary: { totalTax: number; totalPaid: number; outstanding: number },
  filename = 'ArulJothi_Tax_Report.xlsx'
): void {
  const rows = records.map((r, idx) => ({
    'S.No': idx + 1,
    'Vehicle Number': r.vehicleNumber,
    'Owner Name': r.ownerName,
    'Phone Number': r.phoneNumber,
    'Financial Year': r.financialYear,
    Quarter: r.quarter,
    'Tax Type': r.taxTypeLabel,
    'Tax Amount (INR)': Number(r.taxAmount.toFixed(2)),
    'GT (INR)': Number(r.gtAmount.toFixed(2)),
    'In Date': r.inDate || '—',
    'Paid Date': r.paidDate || 'Pending',
    Status: r.paymentStatus,
  }));

  rows.push({
    'S.No': 0,
    'Vehicle Number': 'TOTAL',
    'Owner Name': `${records.length} Records`,
    'Phone Number': '',
    'Financial Year': '',
    Quarter: 'Q1',
    'Tax Type': 'Summary Totals',
    'Tax Amount (INR)': Number(summary.totalTax.toFixed(2)),
    'GT (INR)': 0,
    'In Date': `Paid: ${summary.totalPaid.toFixed(2)}`,
    'Paid Date': `Due: ${summary.outstanding.toFixed(2)}`,
    Status: 'Paid',
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 18 },
    { wch: 22 },
    { wch: 15 },
    { wch: 14 },
    { wch: 10 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tax_Records');
  XLSX.writeFile(wb, filename);
}

export function exportTaxRecordsToPDF(
  records: JoinedTaxRecord[],
  reportTitle: string,
  periodLabel: string,
  summary: {
    totalTax: number;
    totalPaid: number;
    outstanding: number;
    vehicleCount: number;
  },
  businessName = 'ARUL JOTHI AUTO CONSULTING',
  filename = 'ArulJothi_Tax_Report.pdf'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const generatedOn = new Date().toLocaleString('en-IN');

  const body = records.map((r, idx) => [
    String(idx + 1),
    r.vehicleNumber,
    r.ownerName,
    r.phoneNumber,
    r.financialYear,
    r.taxTypeLabel,
    formatCurrencyForPdf(r.taxAmount),
    formatCurrencyForPdf(r.gtAmount),
    r.inDate ? formatDisplayDate(r.inDate) : '—',
    r.paidDate ? formatDisplayDate(r.paidDate) : 'Pending',
  ]);

  autoTable(doc, {
    startY: 118,
    head: [
      [
        'S.No',
        'Vehicle Number',
        'Owner Name',
        'Phone Number',
        'FY',
        'Tax Type',
        'Tax Amount',
        'GT',
        'In Date',
        'Paid Date',
      ],
    ],
    body,
    styles: {
      fontSize: 8.2,
      cellPadding: 5.5,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [11, 22, 44],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { top: 118, left: 32, right: 32, bottom: 42 },
    didDrawPage: (data) => {
      const pageWidth = doc.internal.pageSize.getWidth();
      doc.setFillColor(11, 22, 44);
      doc.rect(0, 0, pageWidth, 68, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(businessName, 32, 28);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${reportTitle}  |  Period: ${periodLabel}`, 32, 48);
      doc.text(`Generated: ${generatedOn}`, pageWidth - 32, 48, {
        align: 'right',
      });

      if (data.pageNumber === 1) {
        doc.setFillColor(241, 245, 249);
        doc.rect(32, 78, pageWidth - 64, 28, 'F');
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text(
          `Total Tax: ${formatCurrencyForPdf(summary.totalTax)}    |    Total Paid: ${formatCurrencyForPdf(summary.totalPaid)}    |    Outstanding: ${formatCurrencyForPdf(summary.outstanding)}    |    Vehicles: ${summary.vehicleCount}`,
          44,
          96
        );
      }

      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `${businessName} — RTO Services & Tax Management`,
        32,
        pageHeight - 20
      );
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8.5);
    doc.text(
      `Page ${i} of ${totalPages}`,
      doc.internal.pageSize.getWidth() - 32,
      pageHeight - 20,
      { align: 'right' }
    );
  }

  doc.save(filename);
}

export function exportFailedRowsToExcel(
  failedRows: Array<Record<string, unknown>>
): void {
  const ws = XLSX.utils.json_to_sheet(failedRows);
  ws['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 42 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Failed_Import_Rows');
  XLSX.writeFile(wb, 'ArulJothi_Bulk_Import_Failed_Rows.xlsx');
}
