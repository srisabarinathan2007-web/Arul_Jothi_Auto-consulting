import React, { useState } from 'react';
import { Database, History, Save } from 'lucide-react';
import type { AgencySettingsRecord, AuditLogRecord } from '../../types/rto';
import { saveAgencySettings } from '../../services/rtoService';
import { FINANCIAL_YEARS } from '../../utils/rtoDates';

interface SettingsViewProps {
  settings: AgencySettingsRecord;
  auditLogs: AuditLogRecord[];
  actor: { uid: string; email: string };
  onRefresh: () => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  seedingDemo: boolean;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  auditLogs,
  actor,
  onRefresh,
  onLoadDemoData,
  seedingDemo,
  onToast,
}) => {
  const [form, setForm] = useState<AgencySettingsRecord>(settings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAgencySettings(form, actor);
      await onRefresh();
      onToast('success', 'Settings Saved', 'Agency configuration updated.');
    } catch (err) {
      onToast(
        'error',
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Agency Settings &amp; Audit Trail
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure default financial year, alert thresholds, and review system audit logs.
          </p>
        </div>

        <button
          type="button"
          onClick={onLoadDemoData}
          disabled={seedingDemo}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer disabled:opacity-60"
        >
          <Database className="h-4 w-4" />
          {seedingDemo ? 'Loading Sample Data...' : 'Load Sample RTO Demo Data'}
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900">
          Business Profile &amp; Defaults
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Business Name
            </label>
            <input
              type="text"
              required
              value={form.businessName}
              onChange={(e) =>
                setForm((p) => ({ ...p, businessName: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subtitle
            </label>
            <input
              type="text"
              required
              value={form.subtitle}
              onChange={(e) =>
                setForm((p) => ({ ...p, subtitle: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Financial Year
            </label>
            <select
              value={form.defaultFinancialYear}
              onChange={(e) =>
                setForm((p) => ({ ...p, defaultFinancialYear: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            >
              {FINANCIAL_YEARS.map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Expiry Warning Window (Days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={form.expiryWarningDays}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  expiryWarningDays: Number(e.target.value) || 30,
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Office Phone
            </label>
            <input
              type="text"
              value={form.officePhone}
              onChange={(e) =>
                setForm((p) => ({ ...p, officePhone: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Office Email
            </label>
            <input
              type="email"
              value={form.officeEmail}
              onChange={(e) =>
                setForm((p) => ({ ...p, officeEmail: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Office Address
          </label>
          <input
            type="text"
            value={form.officeAddress}
            onChange={(e) =>
              setForm((p) => ({ ...p, officeAddress: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Immutable Audit Trail */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <History className="h-4 w-4 text-slate-600" />
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Recent Admin Audit Log ({auditLogs.length})
          </h2>
        </div>

        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Action</th>
                <th className="px-4 py-2.5 font-semibold">Entity</th>
                <th className="px-4 py-2.5 font-semibold">Summary</th>
                <th className="px-4 py-2.5 font-semibold">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No administrative actions recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {log.entityType}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{log.summary}</td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {log.actorEmail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
