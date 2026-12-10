import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Car,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminSection,
  AgencySettingsRecord,
  AuditLogRecord,
  CustomerRecord,
  JoinedTaxRecord,
  ServiceRequestRecord,
  TaxRecord,
  UserProfile,
  VehicleRecord,
} from '../../types/rto';
import {
  DEFAULT_SETTINGS,
  fetchAgencySettings,
  fetchAllCustomers,
  fetchAllServiceRequests,
  fetchAllTaxRecords,
  fetchAllVehicles,
  fetchAuditLogs,
  importFleetVehiclesBatch,
  seedDemoRtoData,
  syncMissingVehicleLedgers,
} from '../../services/rtoService';
import {
  PDF_FLEET_SOURCE_NAME,
  PDF_FLEET_VEHICLES,
} from '../../data/pdfFleetRecords';
import { getDaysUntilDate, normalizeVehicleNumber } from '../../utils/rtoDates';
import { BrandLogo } from '../BrandLogo';
import { AdminOverview } from './AdminOverview';
import { VehicleDetailsView } from './VehicleDetailsView';
import { BulkImportView } from './BulkImportView';
import { ExpiryAlertsView } from './ExpiryAlertsView';
import { TaxManagementView } from './TaxManagementView';
import { QuarterlyReportsView } from './QuarterlyReportsView';
import { CustomerManagementView } from './CustomerManagementView';
import { ReportsCenterView } from './ReportsCenterView';
import { SettingsView } from './SettingsView';

interface AdminDashboardProps {
  profile: UserProfile;
  onLogout: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const SIDEBAR_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'vehicles', label: 'Vehicle Details', icon: Car },
  { id: 'bulk-import', label: 'Bulk Import', icon: Upload },
  { id: 'expiry-alerts', label: 'Expiry Alerts', icon: AlertTriangle },
  { id: 'tax-management', label: 'Tax Management', icon: IndianRupee },
  { id: 'quarterly-reports', label: 'Quarterly Reports', icon: BarChart3 },
  { id: 'customers', label: 'Customer Management', icon: Users },
  { id: 'reports', label: 'PDF & Excel Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  profile,
  onLogout,
  onToast,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [rawTaxes, setRawTaxes] = useState<TaxRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequestRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [settings, setSettings] = useState<AgencySettingsRecord>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const pdfSyncStartedRef = useRef(false);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [vList, tList, cList, rList, logs, agencyCfg] = await Promise.all([
        fetchAllVehicles(),
        fetchAllTaxRecords(),
        fetchAllCustomers(),
        fetchAllServiceRequests(),
        fetchAuditLogs(),
        fetchAgencySettings(),
      ]);
      setVehicles(vList);
      setRawTaxes(tList);
      setCustomers(cList);
      setServiceRequests(rList);
      setAuditLogs(logs);
      setSettings(agencyCfg);
      void syncMissingVehicleLedgers(vList, tList, rList);
      return { vList, tList, rList };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const loaded = await loadAllData();
      if (!active || !loaded || pdfSyncStartedRef.current) return;

      let alreadySynced = false;
      try {
        alreadySynced =
          window.localStorage.getItem('aj_pdf_fleet_synced_v1') === 'true';
      } catch {
        alreadySynced = false;
      }

      const existingSet = new Set(
        loaded.vList.map((v) => normalizeVehicleNumber(v.vehicleNumber))
      );
      const matchedCount = PDF_FLEET_VEHICLES.filter((p) =>
        existingSet.has(p.vehicleNumber)
      ).length;

      if (!alreadySynced && matchedCount < 10) {
        pdfSyncStartedRef.current = true;
        try {
          const res = await importFleetVehiclesBatch(
            PDF_FLEET_VEHICLES,
            loaded.vList,
            { uid: profile.uid, email: profile.email },
            `Uploaded ${PDF_FLEET_SOURCE_NAME}`
          );
          try {
            window.localStorage.setItem('aj_pdf_fleet_synced_v1', 'true');
          } catch {
            // Ignore localStorage failure
          }
          if (!active) return;
          if (res.addedCount > 0) {
            await loadAllData();
            onToast(
              'success',
              'Vehicle Details Uploaded',
              `Uploaded ${res.addedCount} vehicle records from your PDF into the Admin Dashboard.`
            );
          }
        } catch (err) {
          if (!active) return;
          onToast(
            'error',
            'PDF Fleet Upload Failed',
            err instanceof Error ? err.message : 'Unable to upload vehicle details.'
          );
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadAllData, onToast, profile.email, profile.uid]);

  // Join tax records with live Vehicle Details via vehicleId foreign key
  const joinedTaxRecords = useMemo<JoinedTaxRecord[]>(() => {
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
    return rawTaxes.map((t) => {
      const veh = vehicleMap.get(t.vehicleId);
      return {
        ...t,
        vehicleNumber: veh?.vehicleNumber || t.vehicleNumber,
        ownerName: veh?.ownerName || 'Unlinked Vehicle',
        phoneNumber: veh?.phoneNumber || '—',
        vehicleExists: Boolean(veh),
      };
    });
  }, [rawTaxes, vehicles]);

  const notifications = useMemo(() => {
    const items: Array<{ id: string; title: string; sub: string; target: AdminSection }> = [];
    vehicles.forEach((v) => {
      const checks: Array<[string, string]> = [
        ['FC', v.fcDate],
        ['Insurance', v.insuranceDate],
        ['Permit', v.permitDate],
        ['National Permit', v.nationalPermitDate],
      ];
      checks.forEach(([docName, dt]) => {
        const days = getDaysUntilDate(dt);
        if (days !== null && days <= 7) {
          items.push({
            id: `${v.id}_${docName}`,
            title: `${v.vehicleNumber} — ${docName} ${
              days < 0 ? 'Expired' : days === 0 ? 'Due Today' : `in ${days}d`
            }`,
            sub: `${v.ownerName} (${dt})`,
            target: 'expiry-alerts',
          });
        }
      });
    });
    serviceRequests
      .filter((r) => r.status === 'Pending')
      .forEach((r) => {
        items.push({
          id: `req_${r.id}`,
          title: `New ${r.serviceType}: ${r.vehicleNumber}`,
          sub: `${r.customerName} · ${r.requestDate}`,
          target: 'customers',
        });
      });
    return items.slice(0, 12);
  }, [vehicles, serviceRequests]);

  const handleLoadDemoData = async () => {
    setSeedingDemo(true);
    try {
      const res = await seedDemoRtoData({
        uid: profile.uid,
        email: profile.email,
      });
      await loadAllData();
      if (res.vehiclesAdded === 0 && res.taxAdded === 0) {
        onToast(
          'info',
          'Sample Data Already Loaded',
          'Demo vehicles and tax records already exist in your registry.'
        );
      } else {
        onToast(
          'success',
          'Sample RTO Data Loaded',
          `Added ${res.vehiclesAdded} vehicles and ${res.taxAdded} tax entries.`
        );
      }
    } catch (err) {
      onToast(
        'error',
        'Seed Failed',
        err instanceof Error ? err.message : 'Unable to load sample data.'
      );
    } finally {
      setSeedingDemo(false);
    }
  };

  const actor = { uid: profile.uid, email: profile.email };

  const renderSection = () => {
    switch (section) {
      case 'overview':
        return (
          <AdminOverview
            vehicles={vehicles}
            customers={customers}
            taxRecords={joinedTaxRecords}
            serviceRequests={serviceRequests}
            expiryWarningDays={settings.expiryWarningDays}
            loading={loading}
            onNavigate={setSection}
            onLoadDemoData={handleLoadDemoData}
            seedingDemo={seedingDemo}
          />
        );
      case 'vehicles':
        return (
          <VehicleDetailsView
            vehicles={vehicles}
            customers={customers}
            taxRecords={joinedTaxRecords}
            actor={actor}
            businessName={settings.businessName}
            globalSearch={globalSearch}
            onRefresh={async () => {
              await loadAllData();
            }}
            onToast={onToast}
          />
        );
      case 'bulk-import':
        return (
          <BulkImportView
            existingVehicles={vehicles}
            actor={actor}
            onRefresh={async () => {
              await loadAllData();
            }}
            onToast={onToast}
          />
        );
      case 'expiry-alerts':
        return (
          <ExpiryAlertsView
            vehicles={vehicles}
            businessName={settings.businessName}
            expiryWarningDays={settings.expiryWarningDays}
          />
        );
      case 'tax-management':
        return (
          <TaxManagementView
            vehicles={vehicles}
            taxRecords={joinedTaxRecords}
            actor={actor}
            businessName={settings.businessName}
            defaultFinancialYear={settings.defaultFinancialYear}
            globalSearch={globalSearch}
            onRefresh={async () => {
              await loadAllData();
            }}
            onToast={onToast}
          />
        );
      case 'quarterly-reports':
        return (
          <QuarterlyReportsView
            taxRecords={joinedTaxRecords}
            businessName={settings.businessName}
            defaultFinancialYear={settings.defaultFinancialYear}
          />
        );
      case 'customers':
        return (
          <CustomerManagementView
            customers={customers}
            vehicles={vehicles}
            serviceRequests={serviceRequests}
            actor={actor}
            onRefresh={async () => {
              await loadAllData();
            }}
            onToast={onToast}
          />
        );
      case 'reports':
        return (
          <ReportsCenterView
            vehicles={vehicles}
            taxRecords={joinedTaxRecords}
            businessName={settings.businessName}
          />
        );
      case 'settings':
        return (
          <SettingsView
            settings={settings}
            auditLogs={auditLogs}
            actor={actor}
            onRefresh={async () => {
              await loadAllData();
            }}
            onLoadDemoData={handleLoadDemoData}
            seedingDemo={seedingDemo}
            onToast={onToast}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Dark Navy Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B162C] text-white border-r border-slate-800">
        <div className="px-5 py-5 border-b border-white/10">
          <BrandLogo variant="dark" compact />
          <div className="text-[11px] text-slate-400 mt-1.5">
            RTO Admin Console
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Admin navigation">
          {SIDEBAR_ITEMS.map((item) => {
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
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-white/5 text-xs">
            <div className="font-semibold text-white truncate">{profile.name}</div>
            <div className="text-[11px] text-slate-400 truncate">{profile.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-red-500/15 hover:text-red-300 transition-colors cursor-pointer"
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
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-[#0B162C] text-white flex flex-col h-full z-10">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <BrandLogo variant="dark" compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {SIDEBAR_ITEMS.map((item) => {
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
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs font-semibold text-slate-500 whitespace-nowrap hidden sm:block">
              Admin Portal /{' '}
              <span className="text-slate-900">
                {SIDEBAR_ITEMS.find((i) => i.id === section)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-1 justify-end max-w-xl">
            <div className="relative flex-1 max-w-xs hidden sm:block">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (section === 'overview' && e.target.value.trim()) {
                    setSection('vehicles');
                  }
                }}
                placeholder="Global search (Vehicle, Owner, Phone)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((p) => !p)}
                className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-[10px] font-mono font-bold text-white flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
                    <span className="text-xs font-semibold text-slate-900">
                      Alerts &amp; Pending Requests ({notifications.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">
                        All documents and requests are up to date.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setSection(n.target);
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-900">
                            {n.title}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {n.sub}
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
              onClick={() => setSection('bulk-import')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B162C] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Import Excel
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {renderSection()}
        </main>
      </div>
    </div>
  );
};
