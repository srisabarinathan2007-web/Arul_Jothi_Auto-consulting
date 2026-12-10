export type UserRole = 'admin' | 'customer';

export type QuarterCode = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type TaxTypeOption =
  | 'Q1'
  | 'Q2'
  | 'Q3'
  | 'Q4'
  | 'ALL_4_QUARTERS';

export type DocumentType =
  | 'fcDate'
  | 'insuranceDate'
  | 'permitDate'
  | 'nationalPermitDate';

export type ExpiryFilterPeriod =
  | 'this_month'
  | 'one_month'
  | 'today'
  | 'tomorrow'
  | 'one_week'
  | 'seven_days'
  | 'one_day_before';

export type ExpiryStatus =
  | 'Expired'
  | 'Due Today'
  | 'Due Soon'
  | 'Upcoming';

export type ServiceType =
  | 'FC Renewal'
  | 'Insurance Renewal'
  | 'Permit Renewal'
  | 'National Permit Renewal'
  | 'Tax Payment'
  | 'Other RTO Services';

export type ServiceStatus =
  | 'Pending'
  | 'In Progress'
  | 'Completed'
  | 'Rejected';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  phone: string;
  username: string;
  role: UserRole;
  canEditOwn: boolean;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  username: string;
  linkedUid: string;
  address: string;
  canEditRecords: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VehicleRecord {
  id: string;
  vehicleNumber: string;
  ownerName: string;
  phoneNumber: string;
  customerId: string;
  customerUid: string;
  customerEmail: string;
  vehicleType: string;
  fcDate: string;
  insuranceDate: string;
  permitDate: string;
  nationalPermitDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaxRecord {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  customerUid: string;
  customerEmail: string;
  financialYear: string;
  quarter: QuarterCode;
  taxTypeLabel: string;
  taxAmount: number;
  gtAmount: number;
  inDate: string;
  paidDate: string;
  paymentStatus: 'Paid' | 'Pending';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JoinedTaxRecord extends TaxRecord {
  ownerName: string;
  phoneNumber: string;
  vehicleExists: boolean;
}

export interface ServiceRequestRecord {
  id: string;
  customerId: string;
  customerUid: string;
  customerName: string;
  vehicleId: string;
  vehicleNumber: string;
  serviceType: ServiceType;
  description: string;
  requestDate: string;
  contactNumber: string;
  status: ServiceStatus;
  adminNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface AgencySettingsRecord {
  businessName: string;
  subtitle: string;
  defaultFinancialYear: string;
  expiryWarningDays: number;
  officePhone: string;
  officeEmail: string;
  officeAddress: string;
  updatedAt?: unknown;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface CustomerVehicleSession {
  vehicleId: string;
  vehicleNumber: string;
}

export type AdminSection =
  | 'overview'
  | 'vehicles'
  | 'bulk-import'
  | 'expiry-alerts'
  | 'tax-management'
  | 'quarterly-reports'
  | 'customers'
  | 'reports'
  | 'settings';

export type CustomerSection =
  | 'dashboard'
  | 'vehicles'
  | 'expiry'
  | 'tax'
  | 'service-requests'
  | 'profile';
