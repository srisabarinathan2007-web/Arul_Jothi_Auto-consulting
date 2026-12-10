import React from 'react';
import {
  ArrowUpRight,
  Car,
  Database,
  FileSpreadsheet,
  IndianRupee,
  Receipt,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  AdminSection,
  CustomerRecord,
  JoinedTaxRecord,
  ServiceRequestRecord,
  VehicleRecord,
} from '../../types/rto';
import {
  formatDisplayDate,
  formatINR,
  getCurrentFinancialYear,
  getDaysUntilDate,
  getExpiryStatus,
  QUARTER_LABELS,
} from '../../utils/rtoDates';
import { DocumentExpiryChart, QuarterlyTaxChart } from '../Charts';
import { ExpiryBadge } from '../ExpiryBadge';

interface AdminOverviewProps {
  vehicles: VehicleRecord[];
  customers: CustomerRecord[];
  taxRecords: JoinedTaxRecord[];
  serviceRequests: ServiceRequestRecord[];
  expiryWarningDays: number;
  loading: boolean;
  onNavigate: (section: AdminSection) => void;
  onLoadDemoData: () => Promise<void>;
  seedingDemo: boolean;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  vehicles,
  customers,
  taxRecords,
  serviceRequests,
  expiryWarningDays,
  loading,
  onNavigate,
  onLoadDemoData,
  seedingDemo,
}) => {
  const countExpiringSoon = (
    field: 'fcDate' | 'insuranceDate' | 'permitDate' | 'nationalPermitDate'
  ) => {
    return vehicles.filter((v) => {
      const st = getExpiryStatus(v[field], expiryWarningDays);
      return st === 'Due Soon' || st === 'Due Today' || st === 'Expired';
    }).length;
  };

  const pendingTaxRecords = taxRecords.filter(
    (t) => t.paymentStatus === 'Pending'
  );
  const pendingTaxAmount = pendingTaxRecords.reduce(
    (sum, t) => sum + t.taxAmount,
    0
  );

  const currentFY = getCurrentFinancialYear();
  const quarters: Array<'Q1' | 'Q2' | 'Q3' | 'Q4'> = ['Q1', 'Q2', 'Q3', 'Q4'];
  const quarterlyChartData = quarters.map((q) => {
    const items = taxRecords.filter(
      (t) => t.financialYear === currentFY && t.quarter === q
    );
    const total = items.reduce((s, r) => s + r.taxAmount, 0);
    const paid = items
      .filter((r) => r.paymentStatus === 'Paid')
      .reduce((s, r) => s + r.taxAmount, 0);
    const pending = total - paid;
    return {
      quarter: q,
      label: QUARTER_LABELS[q].replace(`${q} – `, ''),
      total,
      paid,
      pending,
      count: items.length,
    };
  });

  const kpis = [
    {
      label: 'Total Vehicles',
      value: vehicles.length,
      sub: 'Registered fleet records',
      icon: Car,
      accent: 'text-blue-600 bg-blue-50',
      action: () => onNavigate('vehicles'),
    },
    {
      label: 'Total Customers',
      value: customers.length,
      sub: 'Active consulting clients',
      icon: Users,
      accent: 'text-slate-700 bg-slate-100',
      action: () => onNavigate('customers'),
    },
    {
      label: 'Total Tax Records',
      value: taxRecords.length,
      sub: `FY ${currentFY} & prior`,
      icon: Receipt,
      accent: 'text-indigo-600 bg-indigo-50',
      action: () => onNavigate('tax-management'),
    },
    {
      label: 'Pending Tax Payments',
      value: pendingTaxRecords.length,
      sub: `${formatINR(pendingTaxAmount)} due`,
      icon: IndianRupee,
      accent: 'text-amber-700 bg-amber-50',
      action: () => onNavigate('tax-management'),
    },
    {
      label: 'FC Expiring Soon',
      value: countExpiringSoon('fcDate'),
      sub: `Within ${expiryWarningDays}d or expired`,
      icon: ShieldAlert,
      accent: 'text-red-600 bg-red-50',
      action: () => onNavigate('expiry-alerts'),
    },
    {
      label: 'Insurance Expiring Soon',
      value: countExpiringSoon('insuranceDate'),
      sub: `Within ${expiryWarningDays}d or expired`,
      icon: ShieldAlert,
      accent: 'text-amber-700 bg-amber-50',
      action: () => onNavigate('expiry-alerts'),
    },
    {
      label: 'Permit Expiring Soon',
      value: countExpiringSoon('permitDate'),
      sub: `Within ${expiryWarningDays}d or expired`,
      icon: ShieldAlert,
      accent: 'text-orange-700 bg-orange-50',
      action: () => onNavigate('expiry-alerts'),
    },
    {
      label: 'National Permit Expiring',
      value: countExpiringSoon('nationalPermitDate'),
      sub: `Within ${expiryWarningDays}d or expired`,
      icon: ShieldAlert,
      accent: 'text-rose-700 bg-rose-50',
      action: () => onNavigate('expiry-alerts'),
    },
  ];

  const recentVehicles = [...vehicles].slice(0, 6);
  const recentTaxes = [...taxRecords].slice(0, 6);
  const openServiceCount = serviceRequests.filter(
    (r) => r.status === 'Pending' || r.status === 'In Progress'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Executive RTO Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live fleet compliance, expiring certificates, and quarterly tax collections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {vehicles.length === 0 && !loading && (
            <button
              type="button"
              onClick={onLoadDemoData}
              disabled={seedingDemo}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Database className="h-4 w-4" />
              {seedingDemo ? 'Loading Demo Data...' : 'Load Sample RTO Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('bulk-import')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk Import
          </button>
          <button
            type="button"
            onClick={() => onNavigate('vehicles')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B162C] text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Manage Vehicles
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.action}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-500">
                  {kpi.label}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {loading ? '—' : kpi.value}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>{kpi.sub}</span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-blue-600 transition-opacity" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Document Expiry Health
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('expiry-alerts')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Open Alerts Filter
            </button>
          </div>
          <DocumentExpiryChart vehicles={vehicles} />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Quarterly Tax Collections
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('quarterly-reports')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              View Reports
            </button>
          </div>
          <QuarterlyTaxChart data={quarterlyChartData} financialYear={currentFY} />
        </div>
      </div>

      {/* Recent Vehicle Records & Recent Tax Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Vehicle Records
              </h2>
              <p className="text-xs text-slate-500">
                Quick view of fitness and insurance timelines
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vehicles')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              All Vehicles
            </button>
          </div>

          {recentVehicles.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No vehicles registered yet. Add a vehicle or load sample data to begin.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Vehicle No.</th>
                    <th className="px-4 py-2.5 font-semibold">Owner</th>
                    <th className="px-4 py-2.5 font-semibold">FC Expiry</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentVehicles.map((v) => {
                    const fcStatus = getExpiryStatus(v.fcDate, expiryWarningDays);
                    const fcDays = getDaysUntilDate(v.fcDate);
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {v.vehicleNumber}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 truncate max-w-[140px]">
                          {v.ownerName}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatDisplayDate(v.fcDate)}
                        </td>
                        <td className="px-4 py-2.5">
                          <ExpiryBadge status={fcStatus} daysLeft={fcDays} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Tax Transactions
              </h2>
              <p className="text-xs text-slate-500">
                {openServiceCount} open customer service request(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tax-management')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Tax Ledger
            </button>
          </div>

          {recentTaxes.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No quarterly tax records logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Vehicle No.</th>
                    <th className="px-4 py-2.5 font-semibold">Quarter</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTaxes.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {t.vehicleNumber}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                        {t.quarter} · {t.financialYear}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right font-medium text-slate-900 whitespace-nowrap">
                        {formatINR(t.taxAmount)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                            t.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {t.paymentStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
