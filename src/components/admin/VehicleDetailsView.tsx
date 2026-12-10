import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CustomerRecord,
  JoinedTaxRecord,
  VehicleRecord,
} from '../../types/rto';
import {
  createVehicle,
  deleteVehicle,
  updateVehicle,
} from '../../services/rtoService';
import {
  formatDisplayDate,
  formatINR,
  getDaysUntilDate,
  getExpiryStatus,
  normalizeVehicleNumber,
  VEHICLE_TYPES,
} from '../../utils/rtoDates';
import {
  downloadVehicleTemplateExcel,
  exportVehiclesToExcel,
  exportVehiclesToPDF,
} from '../../utils/exportUtils';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExpiryBadge } from '../ExpiryBadge';

interface VehicleDetailsViewProps {
  vehicles: VehicleRecord[];
  customers: CustomerRecord[];
  taxRecords: JoinedTaxRecord[];
  actor: { uid: string; email: string };
  businessName: string;
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type SortKey =
  | 'vehicleNumber'
  | 'ownerName'
  | 'phoneNumber'
  | 'fcDate'
  | 'insuranceDate'
  | 'permitDate'
  | 'nationalPermitDate';

const PAGE_SIZE = 25;

export const VehicleDetailsView: React.FC<VehicleDetailsViewProps> = ({
  vehicles,
  customers,
  taxRecords,
  actor,
  businessName,
  globalSearch,
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('vehicleNumber');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleRecord | null>(null);
  const [viewingVehicle, setViewingVehicle] = useState<VehicleRecord | null>(null);
  const [deletingVehicle, setDeletingVehicle] = useState<VehicleRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [vehicleType, setVehicleType] = useState('Goods Carrier');
  const [fcDate, setFcDate] = useState('');
  const [insuranceDate, setInsuranceDate] = useState('');
  const [permitDate, setPermitDate] = useState('');
  const [nationalPermitDate, setNationalPermitDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filteredAndSorted = useMemo(() => {
    const filtered = vehicles.filter((v) => {
      if (!effectiveSearch) return true;
      return (
        v.vehicleNumber.toLowerCase().includes(effectiveSearch) ||
        v.ownerName.toLowerCase().includes(effectiveSearch) ||
        v.phoneNumber.toLowerCase().includes(effectiveSearch)
      );
    });

    return [...filtered].sort((a, b) => {
      const valA = (a[sortKey] || '').toLowerCase();
      const valB = (b[sortKey] || '').toLowerCase();
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [vehicles, effectiveSearch, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filteredAndSorted.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const openAddModal = () => {
    setEditingVehicle(null);
    setVehicleNumber('');
    setOwnerName('');
    setPhoneNumber('');
    setCustomerId('');
    setCustomerEmail('');
    setVehicleType('Goods Carrier');
    setFcDate('');
    setInsuranceDate('');
    setPermitDate('');
    setNationalPermitDate('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (v: VehicleRecord) => {
    setEditingVehicle(v);
    setVehicleNumber(v.vehicleNumber);
    setOwnerName(v.ownerName);
    setPhoneNumber(v.phoneNumber);
    setCustomerId(v.customerId);
    setCustomerEmail(v.customerEmail);
    setVehicleType(v.vehicleType || 'Goods Carrier');
    setFcDate(v.fcDate);
    setInsuranceDate(v.insuranceDate);
    setPermitDate(v.permitDate);
    setNationalPermitDate(v.nationalPermitDate);
    setFormError(null);
    setFormOpen(true);
  };

  const handleCustomerSelect = (selectedCustId: string) => {
    setCustomerId(selectedCustId);
    const found = customers.find((c) => c.id === selectedCustId);
    if (found) {
      if (!ownerName.trim()) setOwnerName(found.name);
      if (!phoneNumber.trim()) setPhoneNumber(found.phone);
      setCustomerEmail(found.email);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normNum = normalizeVehicleNumber(vehicleNumber);
    if (normNum.length < 4) {
      setFormError('Enter a valid Vehicle Number (minimum 4 characters, e.g. TN38AB1234).');
      return;
    }
    if (!ownerName.trim()) {
      setFormError('Owner Name is required.');
      return;
    }
    if (phoneNumber.trim().length < 7) {
      setFormError('Enter a valid Phone Number (at least 7 digits).');
      return;
    }

    const duplicate = vehicles.find(
      (v) =>
        normalizeVehicleNumber(v.vehicleNumber) === normNum &&
        v.id !== editingVehicle?.id
    );
    if (duplicate) {
      setFormError(`Duplicate Vehicle Number: ${normNum} already exists.`);
      return;
    }

    const linkedCustomer = customers.find((c) => c.id === customerId);

    setSubmitting(true);
    try {
      const payload = {
        vehicleNumber: normNum,
        ownerName: ownerName.trim(),
        phoneNumber: phoneNumber.trim(),
        customerId: customerId.trim(),
        customerUid: linkedCustomer?.linkedUid || editingVehicle?.customerUid || '',
        customerEmail: (customerEmail || linkedCustomer?.email || '').trim().toLowerCase(),
        vehicleType,
        fcDate,
        insuranceDate,
        permitDate,
        nationalPermitDate,
      };

      if (editingVehicle) {
        await updateVehicle(
          editingVehicle.id,
          editingVehicle.vehicleNumber,
          payload,
          actor,
          true
        );
        onToast('success', 'Vehicle Updated', `${normNum} saved successfully.`);
      } else {
        await createVehicle(payload, actor);
        onToast('success', 'Vehicle Added', `${normNum} registered successfully.`);
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save vehicle.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingVehicle) return;
    setSubmitting(true);
    try {
      await deleteVehicle(deletingVehicle, actor);
      onToast(
        'success',
        'Vehicle Deleted',
        `${deletingVehicle.vehicleNumber} was removed.`
      );
      setDeletingVehicle(null);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Unable to delete vehicle.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const vehicleTaxHistory = useMemo(() => {
    if (!viewingVehicle) return [];
    return taxRecords.filter((t) => t.vehicleId === viewingVehicle.id);
  }, [viewingVehicle, taxRecords]);

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Vehicle Details Registry
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Master vehicle database with FC, Insurance, State Permit, and National Permit tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadVehicleTemplateExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Template
          </button>
          <button
            type="button"
            onClick={() =>
              exportVehiclesToExcel(
                filteredAndSorted,
                'ArulJothi_Vehicles_List.xlsx'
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
                filteredAndSorted,
                'Vehicle Registry Report',
                effectiveSearch ? `Filtered: "${effectiveSearch}"` : 'All Vehicles',
                businessName
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Vehicle
          </button>
        </div>
      </div>

      {/* Search & Count Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by vehicle number, owner name, or phone..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500">
          Showing {pagedRows.length} of {filteredAndSorted.length} vehicle(s)
        </div>
      </div>

      {/* 9-Column Data Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-3 font-semibold whitespace-nowrap">S.No</th>
                {(
                  [
                    ['vehicleNumber', 'Vehicle Number'],
                    ['ownerName', 'Owner Name'],
                    ['phoneNumber', 'Phone Number'],
                    ['fcDate', 'FC Date'],
                    ['insuranceDate', 'Insurance Date'],
                    ['permitDate', 'Permit Date'],
                    ['nationalPermitDate', 'National Permit Date'],
                  ] as Array<[SortKey, string]>
                ).map(([key, label]) => (
                  <th key={key} className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="h-3 w-3 text-slate-400" />
                    </button>
                  </th>
                ))}
                <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">
                    No matching vehicles found. Click &ldquo;Add Vehicle&rdquo; to create a record.
                  </td>
                </tr>
              ) : (
                pagedRows.map((v, idx) => {
                  const sNo = (currentPage - 1) * PAGE_SIZE + idx + 1;
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-500">
                        {sNo}
                      </td>
                      <td className="px-3.5 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {v.vehicleNumber}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-slate-800 whitespace-nowrap">
                        {v.ownerName}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {v.phoneNumber}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(v.fcDate)}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(v.insuranceDate)}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(v.permitDate)}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(v.nationalPermitDate)}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingVehicle(v)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            title="View Vehicle Details"
                            aria-label={`View ${v.vehicleNumber}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(v)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Edit Vehicle"
                            aria-label={`Edit ${v.vehicleNumber}`}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingVehicle(v)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete Vehicle"
                            aria-label={`Delete ${v.vehicleNumber}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-xs">
            <span className="text-slate-500 font-mono tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Vehicle Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {editingVehicle
                  ? `Edit Vehicle — ${editingVehicle.vehicleNumber}`
                  : 'Add New Vehicle'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveVehicle}
              className="p-6 space-y-4 overflow-y-auto"
            >
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={vehicleNumber}
                    onChange={(e) =>
                      setVehicleNumber(e.target.value.toUpperCase())
                    }
                    placeholder="TN38AB1234"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Category
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none bg-white"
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
                    Link Registered Customer (Optional)
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerSelect(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none bg-white"
                  >
                    <option value="">-- Select Customer Account --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Portal Email (For Portal Access)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Owner or Fleet Name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="9842211001"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FC Expiry Date
                  </label>
                  <input
                    type="date"
                    value={fcDate}
                    onChange={(e) => setFcDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Insurance Expiry Date
                  </label>
                  <input
                    type="date"
                    value={insuranceDate}
                    onChange={(e) => setInsuranceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Permit Expiry Date
                  </label>
                  <input
                    type="date"
                    value={permitDate}
                    onChange={(e) => setPermitDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    National Permit Expiry Date
                  </label>
                  <input
                    type="date"
                    value={nationalPermitDate}
                    onChange={(e) => setNationalPermitDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingVehicle
                    ? 'Save Changes'
                    : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Vehicle Details Modal */}
      {viewingVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B162C] text-white">
              <div>
                <div className="font-mono text-lg font-bold">
                  {viewingVehicle.vehicleNumber}
                </div>
                <div className="text-xs text-slate-300">
                  {viewingVehicle.ownerName} · {viewingVehicle.phoneNumber} ·{' '}
                  {viewingVehicle.vehicleType}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingVehicle(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['FC Expiry Date', viewingVehicle.fcDate],
                    ['Insurance Expiry Date', viewingVehicle.insuranceDate],
                    ['Permit Expiry Date', viewingVehicle.permitDate],
                    [
                      'National Permit Expiry Date',
                      viewingVehicle.nationalPermitDate,
                    ],
                  ] as const
                ).map(([label, dateVal]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        {label}
                      </div>
                      <div className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                        {formatDisplayDate(dateVal)}
                      </div>
                    </div>
                    <ExpiryBadge
                      status={getExpiryStatus(dateVal)}
                      daysLeft={getDaysUntilDate(dateVal)}
                    />
                  </div>
                ))}
              </div>

              <div>
                <h4 className="font-display text-sm font-semibold text-slate-900 mb-2">
                  Linked Quarterly Tax History ({vehicleTaxHistory.length})
                </h4>
                {vehicleTaxHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-4 text-center">
                    No tax records recorded for this vehicle yet.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">FY</th>
                          <th className="px-3 py-2 font-semibold">Quarter</th>
                          <th className="px-3 py-2 font-semibold text-right">
                            Tax
                          </th>
                          <th className="px-3 py-2 font-semibold text-right">
                            GT
                          </th>
                          <th className="px-3 py-2 font-semibold">Paid Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {vehicleTaxHistory.map((t) => (
                          <tr key={t.id}>
                            <td className="px-3 py-2 font-mono">{t.financialYear}</td>
                            <td className="px-3 py-2">{t.quarter}</td>
                            <td className="px-3 py-2 font-mono text-right">
                              {formatINR(t.taxAmount)}
                            </td>
                            <td className="px-3 py-2 font-mono text-right">
                              {formatINR(t.gtAmount)}
                            </td>
                            <td className="px-3 py-2 font-mono">
                              {t.paidDate ? formatDisplayDate(t.paidDate) : 'Pending'}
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
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingVehicle)}
        title="Delete Vehicle Record?"
        message={`Are you sure you want to permanently remove ${deletingVehicle?.vehicleNumber} (${deletingVehicle?.ownerName})?`}
        confirmLabel="Delete Vehicle"
        loading={submitting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingVehicle(null)}
      />
    </div>
  );
};
