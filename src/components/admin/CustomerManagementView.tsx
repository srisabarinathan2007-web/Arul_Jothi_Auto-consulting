import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  CustomerRecord,
  ServiceRequestRecord,
  ServiceStatus,
  VehicleRecord,
} from '../../types/rto';
import {
  createCustomer,
  deleteCustomer,
  updateCustomer,
  updateServiceRequestStatus,
} from '../../services/rtoService';
import { formatDisplayDate } from '../../utils/rtoDates';
import { ConfirmDialog } from '../ConfirmDialog';

interface CustomerManagementViewProps {
  customers: CustomerRecord[];
  vehicles: VehicleRecord[];
  serviceRequests: ServiceRequestRecord[];
  actor: { uid: string; email: string };
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const CustomerManagementView: React.FC<CustomerManagementViewProps> = ({
  customers,
  vehicles,
  serviceRequests,
  actor,
  onRefresh,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'customers' | 'requests'>('customers');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Customer form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [address, setAddress] = useState('');
  const [canEditRecords, setCanEditRecords] = useState(false);

  // Service request editor
  const [editingRequest, setEditingRequest] = useState<ServiceRequestRecord | null>(null);
  const [reqStatus, setReqStatus] = useState<ServiceStatus>('Pending');
  const [reqNotes, setReqNotes] = useState('');

  const filteredCustomers = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.username.toLowerCase().includes(q)
    );
  });

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('');
    setEmail('');
    setUsername('');
    setAddress('');
    setCanEditRecords(false);
    setFormOpen(true);
  };

  const openEditCustomer = (c: CustomerRecord) => {
    setEditingCustomer(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setUsername(c.username);
    setAddress(c.address);
    setCanEditRecords(c.canEditRecords);
    setFormOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || phone.trim().length < 7) {
      onToast('error', 'Validation Error', 'Name and valid phone number are required.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        username: username.trim().toLowerCase(),
        linkedUid: editingCustomer?.linkedUid || '',
        address: address.trim(),
        canEditRecords,
      };
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, payload, actor);
        onToast('success', 'Customer Updated', `${payload.name} saved.`);
      } else {
        await createCustomer(payload, actor);
        onToast('success', 'Customer Registered', `${payload.name} added.`);
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save customer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;
    setSubmitting(true);
    try {
      await deleteCustomer(deletingCustomer, actor);
      onToast('success', 'Customer Deleted', `${deletingCustomer.name} removed.`);
      setDeletingCustomer(null);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Unable to delete customer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openRequestModal = (req: ServiceRequestRecord) => {
    setEditingRequest(req);
    setReqStatus(req.status);
    setReqNotes(req.adminNotes || '');
  };

  const handleUpdateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest) return;
    setSubmitting(true);
    try {
      await updateServiceRequestStatus(
        editingRequest,
        reqStatus,
        reqNotes,
        actor
      );
      onToast(
        'success',
        'Service Request Updated',
        `${editingRequest.vehicleNumber} marked as ${reqStatus}.`
      );
      setEditingRequest(null);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update service request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: ServiceStatus) => {
    const map: Record<ServiceStatus, string> = {
      Pending: 'bg-amber-50 border-amber-200 text-amber-800',
      'In Progress': 'bg-blue-50 border-blue-200 text-blue-700',
      Completed: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      Rejected: 'bg-red-50 border-red-200 text-red-700',
    };
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${map[status]}`}
      >
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Customer &amp; Service Request Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage client accounts, edit permissions, and process customer RTO renewal requests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-lg bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                activeTab === 'customers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customers ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                activeTab === 'requests'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Service Requests ({serviceRequests.length})
            </button>
          </div>

          {activeTab === 'customers' && (
            <button
              type="button"
              onClick={openAddCustomer}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </button>
          )}
        </div>
      </div>

      {activeTab === 'customers' ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customers by name, email, phone..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-500 font-mono">
              {filteredCustomers.length} customer(s)
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">S.No</th>
                    <th className="px-4 py-3 font-semibold">Customer Name</th>
                    <th className="px-4 py-3 font-semibold">Phone</th>
                    <th className="px-4 py-3 font-semibold">Portal Email</th>
                    <th className="px-4 py-3 font-semibold">Vehicles</th>
                    <th className="px-4 py-3 font-semibold">Edit Access</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                        No customers registered yet.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c, idx) => {
                      const assignedCount = vehicles.filter(
                        (v) =>
                          v.customerId === c.id ||
                          (c.email && v.customerEmail === c.email)
                      ).length;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {c.name}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {c.phone}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {c.email || '—'}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                            {assignedCount}
                          </td>
                          <td className="px-4 py-3">
                            {c.canEditRecords ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Permitted
                              </span>
                            ) : (
                              <span className="text-slate-500">Read-Only</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditCustomer(c)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                title="Edit Customer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingCustomer(c)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Delete Customer"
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
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Service Type</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {serviceRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                      No customer service requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  serviceRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-600">
                        {formatDisplayDate(req.requestDate)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {req.customerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {req.contactNumber}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {req.vehicleNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                        {req.serviceType}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                        {req.description}
                      </td>
                      <td className="px-4 py-3">{statusBadge(req.status)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openRequestModal(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Register New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Portal Login Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="clientusername"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={canEditRecords}
                  onChange={(e) => setCanEditRecords(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Allow this customer to edit their assigned vehicle dates
              </label>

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
                  {submitting ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Service Request Modal */}
      {editingRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Update Service Request — {editingRequest.vehicleNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRequest(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateRequest} className="p-6 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-900">
                  {editingRequest.serviceType}
                </div>
                <div className="text-slate-600">{editingRequest.description}</div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Request Status
                </label>
                <select
                  value={reqStatus}
                  onChange={(e) => setReqStatus(e.target.value as ServiceStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Remarks / RTO Update
                </label>
                <textarea
                  rows={3}
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="Enter renewal appointment date, receipt note, or instructions..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRequest(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Updating...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        title="Delete Customer?"
        message={`Remove ${deletingCustomer?.name} from the customer directory?`}
        confirmLabel="Delete Customer"
        loading={submitting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingCustomer(null)}
      />
    </div>
  );
};
