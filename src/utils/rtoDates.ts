import type {
  DocumentType,
  ExpiryFilterPeriod,
  ExpiryStatus,
  QuarterCode,
} from '../types/rto';

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  fcDate: 'FC Date',
  insuranceDate: 'Insurance Date',
  permitDate: 'Permit Date',
  nationalPermitDate: 'National Permit Date',
};

export const EXPIRY_PERIOD_LABELS: Record<ExpiryFilterPeriod, string> = {
  this_month: 'This Month',
  one_month: 'One Month (Next 30 Days)',
  today: 'Today',
  tomorrow: 'Tomorrow',
  one_week: 'One Week',
  seven_days: '7 Days',
  one_day_before: 'One Day Before',
};

export const QUARTER_LABELS: Record<QuarterCode, string> = {
  Q1: 'Q1 – April to June',
  Q2: 'Q2 – July to September',
  Q3: 'Q3 – October to December',
  Q4: 'Q4 – January to March',
};

export const FINANCIAL_YEARS = [
  '2024-2025',
  '2025-2026',
  '2026-2027',
  '2027-2028',
];

export const VEHICLE_TYPES = [
  'Goods Carrier',
  'Truck',
  'Bus',
  'Cab / Taxi',
  'Auto Rickshaw',
  'Maxi Cab',
  'Tractor / Trailer',
  'Private Car',
  'Two Wheeler',
];

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(isoDate: string): Date | null {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const trimmed = isoDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function normalizeDateInput(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Handle Excel serial date numbers (epoch 1899-12-30)
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const ms = excelEpoch.getTime() + Math.round(raw) * 86400000;
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  const str = String(raw).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return parseLocalDate(str) ? str : '';
  }
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(str);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    const candidate = `${year}-${month}-${day}`;
    return parseLocalDate(candidate) ? candidate : '';
  }
  // Support YYYY/MM/DD
  const ymd = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/.exec(str);
  if (ymd) {
    const candidate = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    return parseLocalDate(candidate) ? candidate : '';
  }
  // Support MMM-YY (e.g. Dec-26 -> 2026-12-01)
  const monMap: Record<string, string> = {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12',
  };
  const mmmYy = /^([A-Za-z]{3})[\/\-](\d{2})$/.exec(str);
  if (mmmYy) {
    const mm = monMap[mmmYy[1].toLowerCase()];
    if (mm) {
      const candidate = `20${mmmYy[2]}-${mm}-01`;
      return parseLocalDate(candidate) ? candidate : '';
    }
  }
  return '';
}

export function formatDisplayDate(isoDate: string): string {
  const dt = parseLocalDate(isoDate);
  if (!dt) return '—';
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDaysUntilDate(isoDate: string, referenceDate?: Date): number | null {
  const target = parseLocalDate(isoDate);
  if (!target) return null;
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / 86400000);
}

export function getExpiryStatus(isoDate: string, soonThresholdDays = 30): ExpiryStatus | null {
  const diff = getDaysUntilDate(isoDate);
  if (diff === null) return null;
  if (diff < 0) return 'Expired';
  if (diff === 0) return 'Due Today';
  if (diff <= soonThresholdDays) return 'Due Soon';
  return 'Upcoming';
}

export function matchesExpiryFilter(
  isoDate: string,
  period: ExpiryFilterPeriod,
  referenceDate?: Date
): boolean {
  const target = parseLocalDate(isoDate);
  if (!target) return false;

  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);

  switch (period) {
    case 'today':
      return diffDays === 0;
    case 'tomorrow':
      return diffDays === 1;
    case 'one_day_before':
      // One day before expiry date means 1 day left before expiry
      return diffDays === 1;
    case 'one_week':
    case 'seven_days':
      return diffDays >= 0 && diffDays <= 7;
    case 'one_month':
      return diffDays >= 0 && diffDays <= 30;
    case 'this_month':
      return (
        target.getFullYear() === today.getFullYear() &&
        target.getMonth() === today.getMonth()
      );
    default:
      return false;
  }
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function normalizeVehicleNumber(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9\-]/g, '').trim();
}

export function getQuarterDateRangeText(
  financialYear: string,
  quarter: QuarterCode
): string {
  const match = /^(\d{4})-(\d{4})$/.exec(financialYear);
  if (!match) return QUARTER_LABELS[quarter];
  const startYear = match[1];
  const endYear = match[2];
  switch (quarter) {
    case 'Q1':
      return `April ${startYear} to June ${startYear}`;
    case 'Q2':
      return `July ${startYear} to September ${startYear}`;
    case 'Q3':
      return `October ${startYear} to December ${startYear}`;
    case 'Q4':
      return `January ${endYear} to March ${endYear}`;
  }
}

export function getQuarterFilterLabel(
  financialYear: string,
  quarter: QuarterCode
): string {
  const match = /^(\d{4})-(\d{4})$/.exec(financialYear);
  const currentY = new Date().getFullYear();
  const startYear = match ? match[1] : String(currentY);
  const endYear = match ? match[2] : String(currentY + 1);
  switch (quarter) {
    case 'Q1':
      return `Q1 APR-${startYear} TO JUN-${startYear}`;
    case 'Q2':
      return `Q2 JUL-${startYear} TO SEP-${startYear}`;
    case 'Q3':
      return `Q3 OCT-${startYear} TO DEC-${startYear}`;
    case 'Q4':
      return `Q4 JAN-${endYear} TO MAR-${endYear}`;
  }
}

export function getQuarterOrder(quarter: QuarterCode): number {
  switch (quarter) {
    case 'Q1':
      return 1;
    case 'Q2':
      return 2;
    case 'Q3':
      return 3;
    case 'Q4':
      return 4;
  }
}

export function getDefaultQuarterInDate(
  financialYear: string,
  quarter: QuarterCode
): string {
  const match = /^(\d{4})-(\d{4})$/.exec(financialYear);
  if (!match) return getTodayISO();
  const startYear = match[1];
  const endYear = match[2];
  switch (quarter) {
    case 'Q1':
      return `${startYear}-04-01`;
    case 'Q2':
      return `${startYear}-07-01`;
    case 'Q3':
      return `${startYear}-10-01`;
    case 'Q4':
      return `${endYear}-01-01`;
  }
}

export function getCurrentFinancialYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (m >= 4) {
    return `${y}-${y + 1}`;
  }
  return `${y - 1}-${y}`;
}
