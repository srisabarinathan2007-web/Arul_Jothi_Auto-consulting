import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Car,
  Edit3,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type {
  CustomerSection,
  CustomerVehicleSession,
  JoinedTaxRecord,
  QuarterCode,
  ServiceRequestRecord,
  ServiceStatus,
  ServiceType,
  TaxRecord,
  UserProfile,
  VehicleRecord,
} from '../../types/rto';
import {
  createServiceRequest,
  fetchCustomerServiceRequests,
  fetchCustomerTaxRecords,
  fetchCustomerVehicles,
  fetchVehiclePortalData,
  updateOwnProfile,
  updateVehicle,
} from '../../services/rtoService';
import {
  FINANCIAL_YEARS,
  formatDisplayDate,
  formatINR,
  getCurrentFinancialYear,
  getDaysUntilDate,
  getExpiryStatus,
  getQuarterOrder,
  getTodayISO,
  QUARTER_LABELS,
  VEHICLE_TYPES,
} from '../../utils/rtoDates';
import {
  exportTaxRecordsToExcel,
  exportTaxRecordsToPDF,
  exportVehiclesToExcel,
  exportVehiclesToPDF,
} from '../../utils/exportUtils';
import { BrandLogo } from '../BrandLogo';
import { ExpiryBadge } from '../ExpiryBadge';

interface CustomerPortalProps {
  profile: UserProfile;
  vehicleSession?: CustomerVehicleSession | null;
  onProfileUpdated: (updated: UserProfile) => void;
  onLogout: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const CUSTOMER_NAV: Array<{
  id: CustomerSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
  { id: 'vehicles', label: 'My Vehicles', icon: Car },
  { id: 'expiry', label: 'Document Expiry', icon: CalendarClock },
  { id: 'tax', label: 'My Tax Details', icon: IndianRupee },
  { id: 'service-requests', label: 'Service Requests', icon: Wrench },
  { id: 'profile', label: 'My Profile', icon: User },
];

const SERVICE_TYPES: ServiceType[] = [
  'FC Renewal',
  'Insurance Renewal',
  'Permit Renewal',
  'National Permit Renewal',
  'Tax Payment',
  'Other RTO Services',
];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  profile,
  vehicleSession,
  onProfileUpdated,
  onLogout,
  onToast,
}) => {
  const [section, setSection] = useState<CustomerSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [rawTaxes, setRawTaxes] = useState<TaxRecord[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Tax filters
  const [selectedFY, setSelectedFY] = useState(getCurrentFinancialYear());
  const [quarterFilter, setQuarterFilter] = useState<'ALL' | QuarterCode>('ALL');

  // Vehicle optional edit modal (only if admin granted canEditOwn)
  const [editingVehicle, setEditingVehicle] = useState<VehicleRecord | null>(null);
  const [vehForm, setVehForm] = useState({
    ownerName: '',
    phoneNumber: '',
    vehicleType: '',
    fcDate: '',
    insuranceDate: '',
    permitDate: '',
    nationalPermitDate: '',
  });
  const [saving, setSaving] = useState(false);

  // Service request form
  const [reqVehicleId, setReqVehicleId] = useState('');
  const [reqServiceType, setReqServiceType] = useState<ServiceType>('FC Renewal');
  const [reqDescription, setReqDescription] = useState('');
  const [reqDate, setReqDate] = useState(getTodayISO());
  const [reqPhone, setReqPhone] = useState(profile.phone || '');

  // Profile form
  const [profName, setProfName] = useState(profile.name);
  const [profPhone, setProfPhone] = useState(profile.phone);
  const [profUsername, setProfUsername] = useState(profile.username);

  const loadCustomerData = useCallback(async () => {
    setLoading(true);
    try {
      if (vehicleSession?.vehicleId) {
        const portalData = await fetchVehiclePortalData(vehicleSession.vehicleId);
        setVehicles(portalData.vehicles);
        setRawTaxes(portalData.taxes);
        setServiceRequests(portalData.serviceRequests);
        if (portalData.vehicles.length > 0 && !reqVehicleId) {
          setReqVehicleId(portalData.vehicles[0].id);
        }
      } else {
        const [vList, tList, rList] = await Promise.all([
          fetchCustomerVehicles(profile.uid, profile.email),
          fetchCustomerTaxRecords(profile.uid, profile.email),
          fetchCustomerServiceRequests(profile.uid),
        ]);
        setVehicles(vList);
        setRawTaxes(tList);
        setServiceRequests(rList);
        if (vList.length > 0 && !reqVehicleId) {
          setReqVehicleId(vList[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [profile.uid, profile.email, vehicleSession?.vehicleId, reqVehicleId]);

  useEffect(() => {
    loadCustomerData();
  }, [loadCustomerData]);

  const joinedTaxes = useMemo<JoinedTaxRecord[]>(() => {
    const vMap = new Map(vehicles.map((v) => [v.id, v]));
    return rawTaxes.map((t) => {
      const v = vMap.get(t.vehicleId);
      return {
        ...t,
        vehicleNumber: v?.vehicleNumber || t.vehicleNumber,
        ownerName: v?.ownerName || profile.name,
        phoneNumber: v?.phoneNumber || profile.phone || '—',
        vehicleExists: Boolean(v),
      };
    });
  }, [rawTaxes, vehicles, profile.name, profile.phone]);

  const filteredTaxes = useMemo(() => {
    return joinedTaxes
      .filter((t) => {
        if (t.financialYear !== selectedFY) return false;
        if (quarterFilter !== 'ALL' && t.quarter !== quarterFilter) return false;
        if (searchQuery.trim()) {
          return t.vehicleNumber
            .toLowerCase()
            .includes(searchQuery.trim().toLowerCase());
        }
        return true;
      })
      .sort((a, b) => getQuarterOrder(a.quarter) - getQuarterOrder(b.quarter));
  }, [joinedTaxes, selectedFY, quarterFilter, searchQuery]);

  // Expiry Timeline across customer's vehicles
  const expiryTimeline = useMemo(() => {
    const items: Array<{
      id: string;
      vehicleNumber: string;
      docLabel: string;
      date: string;
      daysLeft: number;
    }> = [];
    vehicles.forEach((v) => {
      const docs: Array<[string, string]> = [
        ['Fitness Certificate (FC)', v.fcDate],
        ['Insurance Policy', v.insuranceDate],
        ['State Permit', v.permitDate],
        ['National Permit', v.nationalPermitDate],
      ];
      docs.forEach(([docLabel, date]) => {
        const days = getDaysUntilDate(date);
        if (days !== null) {
          items.push({
            id: `${v.id}_${docLabel}`,
            vehicleNumber: v.vehicleNumber,
            docLabel,
            date,
            daysLeft: days,
          });
        }
      });
    });
    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [vehicles]);

  const findNextExpiry = (
    field: 'fcDate' | 'insuranceDate' | 'permitDate' | 'nationalPermitDate'
  ) => {
    const valid = vehicles
      .filter((v) => Boolean(v[field]))
      .map((v) => ({
        vehicleNumber: v.vehicleNumber,
        date: v[field],
        days: getDaysUntilDate(v[field]) ?? 9999,
      }))
      .sort((a, b) => a.days - b.days);
    return valid[0] || null;
  };

  const nextFc = findNextExpiry('fcDate');
  const nextIns = findNextExpiry('insuranceDate');
  const nextPermit = findNextExpiry('permitDate');
  const nextNp = findNextExpiry('nationalPermitDate');

  const handleOpenVehicleEdit = (v: VehicleRecord) => {
    setEditingVehicle(v);
    setVehForm({
      ownerName: v.ownerName,
      phoneNumber: v.phoneNumber,
      vehicleType: v.vehicleType || 'Goods Carrier',
      fcDate: v.fcDate,
      insuranceDate: v.insuranceDate,
      permitDate: v.permitDate,
      nationalPermitDate: v.nationalPermitDate,
    });
  };

  const handleSaveCustomerVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle || !profile.canEditOwn) return;
    setSaving(true);
    try {
      await updateVehicle(
        editingVehicle.id,
        editingVehicle.vehicleNumber,
        {
          vehicleNumber: editingVehicle.vehicleNumber,
          ownerName: vehForm.ownerName,
          phoneNumber: vehForm.phoneNumber,
          customerId: editingVehicle.customerId,
          customerUid: editingVehicle.customerUid,
          customerEmail: editingVehicle.customerEmail,
          vehicleType: vehForm.vehicleType,
          fcDate: vehForm.fcDate,
          insuranceDate: vehForm.insuranceDate,
          permitDate: vehForm.permitDate,
          nationalPermitDate: vehForm.nationalPermitDate,
        },
        { uid: profile.uid, email: profile.email },
        false
      );
      onToast(
        'success',
        'Vehicle Updated',
        `${editingVehicle.vehicleNumber} updated successfully.`
      );
      setEditingVehicle(null);
      await loadCustomerData();
    } catch (err) {
      onToast(
        'error',
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update vehicle.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateServiceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const vehicle = vehicles.find((v) => v.id === reqVehicleId);
    if (!vehicle) {
      onToast('error', 'Select Vehicle', 'Please choose one of your vehicles.');
      return;
    }
    if (!reqDescription.trim() || reqPhone.trim().length < 7) {
      onToast(
        'error',
        'Incomplete Details',
        'Enter a description and valid contact number.'
      );
      return;
    }
    setSaving(true);
    try {
      await createServiceRequest({
        customerId: vehicle.customerId || profile.uid,
        customerUid: profile.uid,
        customerName: profile.name,
        vehicle,
        serviceType: reqServiceType,
        description: reqDescription,
        requestDate: reqDate,
        contactNumber: reqPhone,
      });
      setReqDescription('');
      onToast(
        'success',
        'Service Request Submitted',
        `${reqServiceType} request logged for ${vehicle.vehicleNumber}.`
      );
      await loadCustomerData();
    } catch (err) {
      onToast(
        'error',
        'Submission Failed',
        err instanceof Error ? err.message : 'Unable to submit service request.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOwnProfile(profile.uid, {
        name: profName,
        phone: profPhone,
        username: profUsername,
      });
      onProfileUpdated({
        ...profile,
        name: profName.trim(),
        phone: profPhone.trim(),
        username: profUsername.trim(),
      });
      onToast('success', 'Profile Saved', 'Your contact details were updated.');
    } catch (err) {
      onToast(
        'error',
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const statusPill = (status: ServiceStatus) => {
    const map: Record<ServiceStatus, string> = {
      Pending: 'bg-amber-50 border-amber-200 text-amber-800',
      'In Progress': 'bg-blue-50 border-blue-200 text-blue-700',
      Completed: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      Rejected: 'bg-red-50 border-red-200 text-red-700',
    };
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-medium ${map[status]}`}
      >
        {status}
      </span>
    );
  };

  const urgentCount = expiryTimeline.filter((i) => i.daysLeft <= 30).length;

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Clean Light Customer Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-5 py-5 border-b border-slate-200">
          <BrandLogo variant="light" compact />
          <div className="text-[11px] font-medium text-blue-600 mt-1.5">
            Customer Self-Service Portal
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Customer navigation">
          {CUSTOMER_NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="font-semibold text-slate-900 truncate">{profile.name}</div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {vehicleSession?.vehicleNumber || profile.email || profile.username}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-white border-r border-slate-200 flex flex-col h-full z-10">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <BrandLogo variant="light" compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {CUSTOMER_NAV.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-semibold text-slate-500">
              Customer Portal /{' '}
              <span className="text-slate-900">
                {CUSTOMER_NAV.find((n) => n.id === section)?.label}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search my vehicle..."
                className="w-56 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((p) => !p)}
                className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="My expiry alerts"
              >
                <Bell className="h-4 w-4" />
                {urgentCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-amber-600 text-[10px] font-mono font-bold text-white flex items-center justify-center">
                    {urgentCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold">
                    <span>Upcoming Renewals</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {expiryTimeline.slice(0, 6).length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">
                        No vehicle documents tracked yet.
                      </div>
                    ) : (
                      expiryTimeline.slice(0, 6).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSection('expiry');
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            {item.vehicleNumber} · {item.docLabel}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatDisplayDate(item.date)} (
                            {item.daysLeft < 0
                              ? 'Expired'
                              : item.daysLeft === 0
                              ? 'Due Today'
                              : `${item.daysLeft}d remaining`}
                            )
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSection('service-requests')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Request RTO Service
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto space-y-6">
          {section === 'dashboard' && (
            <>
              {/* Personalized Light Welcome Hero */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden grid md:grid-cols-5 items-stretch">
                <div className="md:col-span-3 p-6 sm:p-8 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-blue-600">
                      ARUL JOTHI AUTO CONSULTING · CLIENT PORTAL
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 [text-wrap:balance]">
                      Welcome back, {profile.name}
                    </h1>
                    <p className="text-sm text-slate-500 mt-2 max-w-lg leading-relaxed">
                      Monitor your assigned vehicle certificates, upcoming renewal dates,
                      quarterly tax receipts, and active RTO service requests.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSection('vehicles')}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      View My Vehicles ({vehicles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('service-requests')}
                      className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Submit Service Request
                    </button>
                  </div>
                </div>

                <div className="md:col-span-2 relative min-h-[180px] bg-slate-100">
                  <img
                    src="/src/assets/images/customer_welcome_banner_1796789691387.jpg"
                    alt="ARUL JOTHI AUTO CONSULTING Service Pavilion"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Customer Metrics Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    My Vehicle Count
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                    {loading ? '—' : vehicles.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Assigned fleet</div>
                </div>

                {(
                  [
                    ['Upcoming FC Expiry', nextFc],
                    ['Upcoming Insurance', nextIns],
                    ['Upcoming Permit', nextPermit],
                    ['National Permit', nextNp],
                  ] as const
                ).map(([label, item]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      {label}
                    </div>
                    <div className="mt-2 font-mono text-sm font-bold text-slate-900">
                      {item ? formatDisplayDate(item.date) : 'No Record'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1 font-mono">
                      {item ? item.vehicleNumber : '—'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Expiry Timeline & Service Status */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Document Expiry Timeline
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('expiry')}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Full Timeline
                    </button>
                  </div>

                  {expiryTimeline.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-500">
                      No expiry documents are recorded for{' '}
                      {vehicleSession?.vehicleNumber || profile.email || profile.username} yet.
                      Contact ARUL JOTHI AUTO CONSULTING for assistance.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {expiryTimeline.slice(0, 6).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              <span className="font-mono">{item.vehicleNumber}</span> ·{' '}
                              {item.docLabel}
                            </div>
                            <div className="text-xs font-mono text-slate-500 mt-0.5">
                              {formatDisplayDate(item.date)}
                            </div>
                          </div>
                          <ExpiryBadge
                            status={getExpiryStatus(item.date)}
                            daysLeft={item.daysLeft}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Service Request Status
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('service-requests')}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      New Request
                    </button>
                  </div>

                  {serviceRequests.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-500">
                      You have no active RTO service requests.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {serviceRequests.slice(0, 5).map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {r.serviceType} ·{' '}
                              <span className="font-mono">{r.vehicleNumber}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Requested {formatDisplayDate(r.requestDate)}
                            </div>
                          </div>
                          {statusPill(r.status)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {section === 'vehicles' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    My Registered Vehicles
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {profile.canEditOwn
                      ? 'You have permission to update document dates on your vehicles.'
                      : 'Read-only official vehicle records assigned to your account.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportVehiclesToExcel(vehicles, 'My_Vehicles_Report.xlsx')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportVehiclesToPDF(
                        vehicles,
                        `Customer Fleet Report (${profile.name})`,
                        'Assigned Vehicles'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-red-600" />
                    PDF
                  </button>
                </div>
              </div>

              {vehicles.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  No vehicles are currently linked to{' '}
                  {vehicleSession?.vehicleNumber || profile.email || profile.username}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {vehicles
                    .filter((v) =>
                      searchQuery
                        ? v.vehicleNumber
                            .toLowerCase()
                            .includes(searchQuery.toLowerCase())
                        : true
                    )
                    .map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-mono text-lg font-bold text-slate-900">
                              {v.vehicleNumber}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {v.ownerName} · {v.vehicleType} · {v.phoneNumber}
                            </div>
                          </div>
                          {profile.canEditOwn && (
                            <button
                              type="button"
                              onClick={() => handleOpenVehicleEdit(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                          <div>
                            <div className="text-slate-500">FC Expiry</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {formatDisplayDate(v.fcDate)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Insurance Expiry</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {formatDisplayDate(v.insuranceDate)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">State Permit</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {formatDisplayDate(v.permitDate)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">National Permit</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {formatDisplayDate(v.nationalPermitDate)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {section === 'expiry' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  My Document Expiry Timeline
                </h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Chronological renewal schedule across your assigned vehicles.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Vehicle Number</th>
                        <th className="px-4 py-3 font-semibold">Document</th>
                        <th className="px-4 py-3 font-semibold">Expiry Date</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expiryTimeline.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                            No expiry dates recorded for your account.
                          </td>
                        </tr>
                      ) : (
                        expiryTimeline.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                              {item.vehicleNumber}
                            </td>
                            <td className="px-4 py-3 text-slate-800">
                              {item.docLabel}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-700">
                              {formatDisplayDate(item.date)}
                            </td>
                            <td className="px-4 py-3">
                              <ExpiryBadge
                                status={getExpiryStatus(item.date)}
                                daysLeft={item.daysLeft}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'tax' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    My Quarterly Tax Details
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Authorized tax payment history for your assigned vehicles.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const totalTax = filteredTaxes.reduce((s, r) => s + r.taxAmount, 0);
                      const totalPaid = filteredTaxes
                        .filter((r) => r.paymentStatus === 'Paid')
                        .reduce((s, r) => s + r.taxAmount, 0);
                      exportTaxRecordsToExcel(
                        filteredTaxes,
                        {
                          totalTax,
                          totalPaid,
                          outstanding: totalTax - totalPaid,
                        },
                        `My_Tax_Statement_${selectedFY}.xlsx`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const totalTax = filteredTaxes.reduce((s, r) => s + r.taxAmount, 0);
                      const totalPaid = filteredTaxes
                        .filter((r) => r.paymentStatus === 'Paid')
                        .reduce((s, r) => s + r.taxAmount, 0);
                      exportTaxRecordsToPDF(
                        filteredTaxes,
                        `Customer Tax Statement (${profile.name})`,
                        `FY ${selectedFY} · ${quarterFilter}`,
                        {
                          totalTax,
                          totalPaid,
                          outstanding: totalTax - totalPaid,
                          vehicleCount: new Set(filteredTaxes.map((r) => r.vehicleId)).size,
                        },
                        'ARUL JOTHI AUTO CONSULTING',
                        `My_Tax_Statement_${selectedFY}.pdf`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-red-600" />
                    PDF
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuarterFilter('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      quarterFilter === 'ALL'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    All Records
                  </button>
                  {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuarterFilter(q)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        quarterFilter === q
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {QUARTER_LABELS[q]}
                    </button>
                  ))}
                </div>

                <select
                  value={selectedFY}
                  onChange={(e) => setSelectedFY(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-semibold"
                >
                  {FINANCIAL_YEARS.map((fy) => (
                    <option key={fy} value={fy}>
                      {fy}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">S.No</th>
                        <th className="px-4 py-3 font-semibold">Vehicle Number</th>
                        <th className="px-4 py-3 font-semibold">Tax Type</th>
                        <th className="px-4 py-3 font-semibold text-right">Tax Amount</th>
                        <th className="px-4 py-3 font-semibold text-right">GT</th>
                        <th className="px-4 py-3 font-semibold">In Date</th>
                        <th className="px-4 py-3 font-semibold">Paid Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTaxes.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                            No tax records found for FY {selectedFY}.
                          </td>
                        </tr>
                      ) : (
                        filteredTaxes.map((t, idx) => (
                          <tr key={t.id}>
                            <td className="px-4 py-3 font-mono text-slate-500">{idx + 1}</td>
                            <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                              {t.vehicleNumber}
                            </td>
                            <td className="px-4 py-3 text-slate-800">{t.taxTypeLabel}</td>
                            <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900">
                              {formatINR(t.taxAmount)}
                            </td>
                            <td className="px-4 py-3 font-mono text-right text-slate-700">
                              {formatINR(t.gtAmount)}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600">
                              {formatDisplayDate(t.inDate)}
                            </td>
                            <td className="px-4 py-3 font-mono">
                              {t.paidDate ? formatDisplayDate(t.paidDate) : 'Pending'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'service-requests' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form
                onSubmit={handleCreateServiceRequest}
                className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 space-y-4 h-fit"
              >
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Request RTO Service
                </h2>
                <p className="text-xs text-slate-500">
                  Submit a renewal or tax payment request directly to ARUL JOTHI AUTO CONSULTING.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Vehicle *
                  </label>
                  <select
                    required
                    value={reqVehicleId}
                    onChange={(e) => setReqVehicleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-semibold"
                  >
                    {vehicles.length === 0 ? (
                      <option value="">No assigned vehicles</option>
                    ) : (
                      vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicleNumber}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Type *
                  </label>
                  <select
                    value={reqServiceType}
                    onChange={(e) => setReqServiceType(e.target.value as ServiceType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Request Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={reqDate}
                      onChange={(e) => setReqDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={reqPhone}
                      onChange={(e) => setReqPhone(e.target.value)}
                      placeholder="9842211001"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description / Notes *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reqDescription}
                    onChange={(e) => setReqDescription(e.target.value)}
                    placeholder="Specify preferred RTO date or renewal requirements..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || vehicles.length === 0}
                  className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Submitting...' : 'Submit Service Request'}
                </button>
              </form>

              <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    My Service Request History ({serviceRequests.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {serviceRequests.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No service requests submitted yet.
                    </div>
                  ) : (
                    serviceRequests.map((r) => (
                      <div key={r.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-slate-900">
                            {r.serviceType} ·{' '}
                            <span className="font-mono">{r.vehicleNumber}</span>
                          </div>
                          {statusPill(r.status)}
                        </div>
                        <p className="text-xs text-slate-600">{r.description}</p>
                        <div className="text-[11px] text-slate-500 font-mono">
                          Submitted {formatDisplayDate(r.requestDate)} · Contact:{' '}
                          {r.contactNumber}
                        </div>
                        {r.adminNotes && (
                          <div className="rounded-lg bg-blue-50 border border-blue-100 p-2.5 text-xs text-blue-900">
                            <strong>RTO Desk Note:</strong> {r.adminNotes}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'profile' &&
            (vehicleSession ? (
              <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900">
                    Vehicle Account Summary
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Signed in via Vehicle Number{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {vehicleSession.vehicleNumber}
                    </span>
                    .
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="text-slate-500">Vehicle Number</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {vehicleSession.vehicleNumber}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="text-slate-500">Registered Owner</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {profile.name}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="text-slate-500">Phone Number</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {profile.phone || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="text-slate-500">Customer Email</div>
                    <div className="font-semibold text-slate-900 mt-0.5 truncate">
                      {profile.email || '—'}
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-xs text-blue-900">
                  To update owner details or contact numbers, reach out to Sundararajan M (7373531010) at ARUL JOTHI AUTO CONSULTING.
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSaveProfile}
                className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <h1 className="font-display text-xl font-bold text-slate-900">
                  My Customer Profile
                </h1>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Email
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={profile.email}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={profUsername}
                    onChange={(e) => setProfUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Update Profile'}
                </button>
              </form>
            ))}
        </main>
      </div>

      {/* Customer Vehicle Edit Modal (Only if Admin Granted Edit Permission) */}
      {editingVehicle && profile.canEditOwn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Edit Vehicle — {editingVehicle.vehicleNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomerVehicle} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    required
                    value={vehForm.ownerName}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, ownerName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={vehForm.phoneNumber}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, phoneNumber: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={vehForm.vehicleType}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, vehicleType: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FC Date
                  </label>
                  <input
                    type="date"
                    value={vehForm.fcDate}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, fcDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Insurance Date
                  </label>
                  <input
                    type="date"
                    value={vehForm.insuranceDate}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, insuranceDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Permit Date
                  </label>
                  <input
                    type="date"
                    value={vehForm.permitDate}
                    onChange={(e) =>
                      setVehForm((p) => ({ ...p, permitDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    National Permit Date
                  </label>
                  <input
                    type="date"
                    value={vehForm.nationalPermitDate}
                    onChange={(e) =>
                      setVehForm((p) => ({
                        ...p,
                        nationalPermitDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-semibold text-white"
                >
                  {saving ? 'Saving...' : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
