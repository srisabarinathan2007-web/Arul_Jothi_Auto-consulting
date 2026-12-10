import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  JoinedTaxRecord,
  QuarterCode,
  TaxTypeOption,
  VehicleRecord,
} from '../../types/rto';
import {
  createTaxRecordsBatch,
  deleteTaxRecord,
  updateTaxRecord,
} from '../../services/rtoService';
import {
  FINANCIAL_YEARS,
  formatDisplayDate,
  formatINR,
  getCurrentFinancialYear,
  getDefaultQuarterInDate,
  getQuarterDateRangeText,
  getQuarterFilterLabel,
  getQuarterOrder,
} from '../../utils/rtoDates';
import {
  exportTaxRecordsToExcel,
  exportTaxRecordsToPDF,
} from '../../utils/exportUtils';
import { ConfirmDialog } from '../ConfirmDialog';
import { QuarterlyTaxChart } from '../Charts';

interface TaxManagementViewProps {
  vehicles: VehicleRecord[];
  taxRecords: JoinedTaxRecord[];
  actor: { uid: string; email: string };
  businessName: string;
  defaultFinancialYear: string;
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type TaxViewFilter = 'ALL' | QuarterCode | 'ALL_QUARTERS';

interface QuarterFormItem {
  quarter: QuarterCode;
  taxAmount: string;
  gtAmount: string;
  inDate: string;
  paidDate: string;
}

const QUARTERS: QuarterCode[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export const TaxManagementView: React.FC<TaxManagementViewProps> = ({
  vehicles,
  taxRecords,
  actor,
  businessName,
  defaultFinancialYear,
  globalSearch,
  onRefresh,
  onToast,
}) => {
  const [financialYear, setFinancialYear] = useState(
    defaultFinancialYear || getCurrentFinancialYear()
  );
  const [quarterFilter, setQuarterFilter] = useState<TaxViewFilter>('ALL');
  const [search, setSearch] = useState('');
  const [assigningVehicleId, setAssigningVehicleId] = useState<string | null>(null);
  const [highlightedVehicleId, setHighlightedVehicleId] = useState<string | null>(null);

  // Inline row editor state (inside Q1-Q4 / All Quarters)
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineTaxAmount, setInlineTaxAmount] = useState('');
  const [inlineGtAmount, setInlineGtAmount] = useState('');
  const [inlineInDate, setInlineInDate] = useState('');
  const [inlinePaidDate, setInlinePaidDate] = useState('');

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<JoinedTaxRecord | null>(null);
  const [deletingTax, setDeletingTax] = useState<JoinedTaxRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Add / Edit modal form fields
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [formFY, setFormFY] = useState(financialYear);
  const [taxTypeOption, setTaxTypeOption] = useState<TaxTypeOption>('Q1');
  const [singleTaxAmount, setSingleTaxAmount] = useState('');
  const [singleGtAmount, setSingleGtAmount] = useState('');
  const [singleInDate, setSingleInDate] = useState('');
  const [singlePaidDate, setSinglePaidDate] = useState('');

  const [allFourEntries, setAllFourEntries] = useState<QuarterFormItem[]>(() =>
    QUARTERS.map((q) => ({
      quarter: q,
      taxAmount: '',
      gtAmount: '',
      inDate: getDefaultQuarterInDate(financialYear, q),
      paidDate: '',
    }))
  );

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  // Vehicles filtered for "All Records" (sourced live from Vehicle Details Dashboard)
  const filteredMasterVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      if (!effectiveSearch) return true;
      return (
        v.vehicleNumber.toLowerCase().includes(effectiveSearch) ||
        v.ownerName.toLowerCase().includes(effectiveSearch) ||
        v.phoneNumber.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [vehicles, effectiveSearch]);

  // Tax records for selected Financial Year + Quarter (or All Quarters)
  const fyTaxRecords = useMemo(() => {
    return taxRecords.filter((r) => r.financialYear === financialYear);
  }, [taxRecords, financialYear]);

  // Map vehicleId -> assigned quarters in active Financial Year
  const assignedQuartersByVehicle = useMemo(() => {
    const map = new Map<string, Set<QuarterCode>>();
    fyTaxRecords.forEach((r) => {
      const set = map.get(r.vehicleId) || new Set<QuarterCode>();
      set.add(r.quarter);
      map.set(r.vehicleId, set);
    });
    return map;
  }, [fyTaxRecords]);

  // Filtered tax records for Q1-Q4 and ALL_QUARTERS
  const filteredTaxRecords = useMemo(() => {
    return fyTaxRecords
      .filter((r) => {
        if (
          quarterFilter !== 'ALL' &&
          quarterFilter !== 'ALL_QUARTERS' &&
          r.quarter !== quarterFilter
        ) {
          return false;
        }
        if (effectiveSearch) {
          return (
            r.vehicleNumber.toLowerCase().includes(effectiveSearch) ||
            r.ownerName.toLowerCase().includes(effectiveSearch) ||
            r.phoneNumber.toLowerCase().includes(effectiveSearch)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const qDiff = getQuarterOrder(a.quarter) - getQuarterOrder(b.quarter);
        if (qDiff !== 0) return qDiff;
        return a.vehicleNumber.localeCompare(b.vehicleNumber);
      });
  }, [fyTaxRecords, quarterFilter, effectiveSearch]);

  const analyticsSource =
    quarterFilter === 'ALL' ? fyTaxRecords : filteredTaxRecords;

  const analytics = useMemo(() => {
    const totalTax = analyticsSource.reduce((s, r) => s + r.taxAmount, 0);
    const totalPaid = analyticsSource
      .filter((r) => r.paymentStatus === 'Paid')
      .reduce((s, r) => s + r.taxAmount, 0);
    const outstanding = totalTax - totalPaid;
    const uniqueVehicles =
      quarterFilter === 'ALL'
        ? filteredMasterVehicles.length
        : new Set(analyticsSource.map((r) => r.vehicleId)).size;
    return { totalTax, totalPaid, outstanding, uniqueVehicles };
  }, [analyticsSource, quarterFilter, filteredMasterVehicles.length]);

  const fyChartData = useMemo(() => {
    return QUARTERS.map((q) => {
      const items = fyTaxRecords.filter((r) => r.quarter === q);
      const total = items.reduce((s, r) => s + r.taxAmount, 0);
      const paid = items
        .filter((r) => r.paymentStatus === 'Paid')
        .reduce((s, r) => s + r.taxAmount, 0);
      return {
        quarter: q,
        label: getQuarterFilterLabel(financialYear, q),
        total,
        paid,
        pending: total - paid,
        count: items.length,
      };
    });
  }, [fyTaxRecords, financialYear]);

  const selectedVehicleObj = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  // Move / Assign a Vehicle from "All Records" -> specific Quarter or All Quarters filter
  const handleSelectTaxTypeInAllRecords = async (
    vehicle: VehicleRecord,
    option: TaxTypeOption
  ) => {
    const existingSet =
      assignedQuartersByVehicle.get(vehicle.id) || new Set<QuarterCode>();
    const targetQuarters: QuarterCode[] =
      option === 'ALL_4_QUARTERS' ? QUARTERS : [option];
    const missingQuarters = targetQuarters.filter((q) => !existingSet.has(q));

    setHighlightedVehicleId(vehicle.id);

    if (missingQuarters.length === 0) {
      setQuarterFilter(option === 'ALL_4_QUARTERS' ? 'ALL_QUARTERS' : option);
      onToast(
        'info',
        'Moved to Filter',
        `${vehicle.vehicleNumber} is already listed under ${
          option === 'ALL_4_QUARTERS'
            ? 'All Quarters'
            : getQuarterFilterLabel(financialYear, option)
        }.`
      );
      return;
    }

    setAssigningVehicleId(vehicle.id);
    try {
      await createTaxRecordsBatch(
        missingQuarters.map((q) => ({
          vehicle,
          financialYear,
          quarter: q,
          taxAmount: 0,
          gtAmount: 0,
          inDate: getDefaultQuarterInDate(financialYear, q),
          paidDate: '',
        })),
        actor
      );
      await onRefresh();
      const destFilter: TaxViewFilter =
        option === 'ALL_4_QUARTERS' ? 'ALL_QUARTERS' : option;
      setQuarterFilter(destFilter);
      onToast(
        'success',
        'Vehicle Moved to Tax Filter',
        `${vehicle.vehicleNumber} added to ${
          option === 'ALL_4_QUARTERS'
            ? 'All Quarters'
            : getQuarterFilterLabel(financialYear, option)
        }. Click Edit to update Tax Amount & GT.`
      );
    } catch (err) {
      onToast(
        'error',
        'Assignment Failed',
        err instanceof Error ? err.message : 'Unable to assign vehicle to tax quarter.'
      );
    } finally {
      setAssigningVehicleId(null);
    }
  };

  const startInlineEdit = (record: JoinedTaxRecord) => {
    setInlineEditId(record.id);
    setInlineTaxAmount(String(record.taxAmount));
    setInlineGtAmount(String(record.gtAmount));
    setInlineInDate(record.inDate || getDefaultQuarterInDate(record.financialYear, record.quarter));
    setInlinePaidDate(record.paidDate || '');
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
  };

  const saveInlineEdit = async (record: JoinedTaxRecord) => {
    const taxNum = Number(inlineTaxAmount || 0);
    const gtNum = Number(inlineGtAmount || 0);
    if (Number.isNaN(taxNum) || taxNum < 0) {
      onToast('error', 'Invalid Tax Amount', 'Tax Amount must be 0 or greater.');
      return;
    }
    if (Number.isNaN(gtNum) || gtNum < 0) {
      onToast('error', 'Invalid GT', 'GT must be 0 or greater.');
      return;
    }

    setSubmitting(true);
    try {
      await updateTaxRecord(
        record.id,
        {
          financialYear: record.financialYear,
          quarter: record.quarter,
          taxAmount: taxNum,
          gtAmount: gtNum,
          inDate: inlineInDate.trim(),
          paidDate: inlinePaidDate.trim(),
        },
        record.vehicleNumber,
        actor
      );
      setInlineEditId(null);
      await onRefresh();
      onToast(
        'success',
        'Tax Entry Saved',
        `Updated ${record.vehicleNumber} (${getQuarterFilterLabel(
          record.financialYear,
          record.quarter
        )}).`
      );
    } catch (err) {
      onToast(
        'error',
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to update tax entry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAddTaxModal = () => {
    setEditingTax(null);
    setFormError(null);
    const initialQuarter: QuarterCode =
      quarterFilter === 'ALL' || quarterFilter === 'ALL_QUARTERS'
        ? 'Q1'
        : quarterFilter;
    setSelectedVehicleId(vehicles[0]?.id || '');
    setFormFY(financialYear);
    setTaxTypeOption(initialQuarter);
    setSingleTaxAmount('');
    setSingleGtAmount('');
    setSingleInDate(getDefaultQuarterInDate(financialYear, initialQuarter));
    setSinglePaidDate('');
    setAllFourEntries(
      QUARTERS.map((q) => ({
        quarter: q,
        taxAmount: '',
        gtAmount: '',
        inDate: getDefaultQuarterInDate(financialYear, q),
        paidDate: '',
      }))
    );
    setFormOpen(true);
  };

  const handleQuarterOptionChange = (val: TaxTypeOption) => {
    setTaxTypeOption(val);
    if (val !== 'ALL_4_QUARTERS') {
      setSingleInDate(getDefaultQuarterInDate(formFY, val));
    } else {
      setAllFourEntries((prev) =>
        prev.map((item) => ({
          ...item,
          inDate: item.inDate || getDefaultQuarterInDate(formFY, item.quarter),
        }))
      );
    }
  };

  const copyQ1ToAll = () => {
    const q1 = allFourEntries[0];
    setAllFourEntries((prev) =>
      prev.map((item, idx) =>
        idx === 0
          ? item
          : {
              ...item,
              taxAmount: q1.taxAmount,
              gtAmount: q1.gtAmount,
              paidDate: q1.paidDate,
            }
      )
    );
  };

  const handleSaveTax = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedVehicleObj) {
      setFormError('Please select a registered Vehicle Number.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingTax) {
        if (taxTypeOption === 'ALL_4_QUARTERS') {
          setFormError('Single record editing requires choosing one quarter.');
          setSubmitting(false);
          return;
        }
        const taxNum = Number(singleTaxAmount);
        const gtNum = Number(singleGtAmount || 0);
        if (Number.isNaN(taxNum) || taxNum < 0) {
          setFormError('Tax Amount must be a valid non-negative number.');
          setSubmitting(false);
          return;
        }
        if (Number.isNaN(gtNum) || gtNum < 0) {
          setFormError('GT Amount must be a valid non-negative number.');
          setSubmitting(false);
          return;
        }

        await updateTaxRecord(
          editingTax.id,
          {
            financialYear: formFY,
            quarter: taxTypeOption,
            taxAmount: taxNum,
            gtAmount: gtNum,
            inDate: singleInDate,
            paidDate: singlePaidDate,
          },
          selectedVehicleObj.vehicleNumber,
          actor
        );
        onToast(
          'success',
          'Tax Record Updated',
          `${selectedVehicleObj.vehicleNumber} (${getQuarterFilterLabel(
            formFY,
            taxTypeOption
          )})`
        );
      } else if (taxTypeOption === 'ALL_4_QUARTERS') {
        const entries = allFourEntries.map((item) => {
          const tVal = Number(item.taxAmount);
          const gVal = Number(item.gtAmount || 0);
          if (Number.isNaN(tVal) || tVal < 0) {
            throw new Error(
              `Enter a valid Tax Amount (>= 0) for ${item.quarter}.`
            );
          }
          if (Number.isNaN(gVal) || gVal < 0) {
            throw new Error(`Invalid GT amount for ${item.quarter}.`);
          }
          return {
            vehicle: selectedVehicleObj,
            financialYear: formFY,
            quarter: item.quarter,
            taxAmount: tVal,
            gtAmount: gVal,
            inDate: item.inDate || getDefaultQuarterInDate(formFY, item.quarter),
            paidDate: item.paidDate,
          };
        });

        await createTaxRecordsBatch(entries, actor);
        setFinancialYear(formFY);
        setQuarterFilter('ALL_QUARTERS');
        setHighlightedVehicleId(selectedVehicleObj.id);
        onToast(
          'success',
          'All 4 Quarters Created',
          `Added Q1–Q4 entries for ${selectedVehicleObj.vehicleNumber} (${formFY}).`
        );
      } else {
        const taxNum = Number(singleTaxAmount);
        const gtNum = Number(singleGtAmount || 0);
        if (Number.isNaN(taxNum) || taxNum < 0) {
          setFormError('Please enter a valid Tax Amount (>= 0).');
          setSubmitting(false);
          return;
        }
        if (Number.isNaN(gtNum) || gtNum < 0) {
          setFormError('GT Amount must be a valid non-negative number.');
          setSubmitting(false);
          return;
        }

        await createTaxRecordsBatch(
          [
            {
              vehicle: selectedVehicleObj,
              financialYear: formFY,
              quarter: taxTypeOption,
              taxAmount: taxNum,
              gtAmount: gtNum,
              inDate:
                singleInDate || getDefaultQuarterInDate(formFY, taxTypeOption),
              paidDate: singlePaidDate,
            },
          ],
          actor
        );
        setFinancialYear(formFY);
        setQuarterFilter(taxTypeOption);
        setHighlightedVehicleId(selectedVehicleObj.id);
        onToast(
          'success',
          'Tax Record Added',
          `${selectedVehicleObj.vehicleNumber} added to ${getQuarterFilterLabel(
            formFY,
            taxTypeOption
          )}.`
        );
      }

      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save tax record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTax) return;
    setSubmitting(true);
    try {
      await deleteTaxRecord(deletingTax, actor);
      onToast(
        'success',
        'Tax Record Deleted',
        `Removed ${getQuarterFilterLabel(
          deletingTax.financialYear,
          deletingTax.quarter
        )} for ${deletingTax.vehicleNumber}.`
      );
      setDeletingTax(null);
      await onRefresh();
    } catch (err) {
      onToast(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Unable to delete tax record.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activePeriodText =
    quarterFilter === 'ALL'
      ? `All Records (Vehicle Directory) · FY ${financialYear}`
      : quarterFilter === 'ALL_QUARTERS'
      ? `All Quarters · FY ${financialYear}`
      : `${getQuarterFilterLabel(financialYear, quarterFilter)} · FY ${financialYear}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Quarterly Tax Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Select a Tax Type in All Records to assign vehicles directly into quarterly tax filters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportTaxRecordsToExcel(
                analyticsSource,
                analytics,
                `ArulJothi_Tax_${financialYear}_${quarterFilter}.xlsx`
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
              exportTaxRecordsToPDF(
                analyticsSource,
                'Quarterly Tax Statement',
                activePeriodText,
                {
                  totalTax: analytics.totalTax,
                  totalPaid: analytics.totalPaid,
                  outstanding: analytics.outstanding,
                  vehicleCount: analytics.uniqueVehicles,
                },
                businessName,
                `ArulJothi_Tax_${financialYear}_${quarterFilter}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={openAddTaxModal}
            disabled={vehicles.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Tax Details
          </button>
        </div>
      </div>

      {/* Financial Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Tax Amount</span>
            <IndianRupee className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {formatINR(analytics.totalTax)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {analyticsSource.length} record(s) in FY {financialYear}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Paid Amount</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            {formatINR(analytics.totalPaid)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Settled quarterly receipts
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Outstanding Amount</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-amber-700">
            {formatINR(analytics.outstanding)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Awaiting paid date confirmation
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>
              {quarterFilter === 'ALL'
                ? 'Registered Vehicles'
                : 'Vehicles Covered'}
            </span>
            <span className="font-mono text-xs text-slate-600">
              FY {financialYear}
            </span>
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {analytics.uniqueVehicles}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {quarterFilter === 'ALL'
              ? 'Linked from Vehicle Details'
              : 'Distinct vehicles in filter'}
          </div>
        </div>
      </div>

      {/* Filters & Financial Year */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setQuarterFilter('ALL');
                setInlineEditId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                quarterFilter === 'ALL'
                  ? 'bg-[#0B162C] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Records
            </button>

            {QUARTERS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setQuarterFilter(q);
                  setInlineEditId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  quarterFilter === q
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {getQuarterFilterLabel(financialYear, q)}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setQuarterFilter('ALL_QUARTERS');
                setInlineEditId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                quarterFilter === 'ALL_QUARTERS'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Quarters
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Financial Year:
            </label>
            <select
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {FINANCIAL_YEARS.map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by vehicle number, owner, or phone..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="text-xs text-slate-500">
            Showing: <strong className="text-slate-800">{activePeriodText}</strong>
          </div>
        </div>
      </div>

      {/* Table Switch: All Records (Vehicle Directory + Tax Type Route) vs Quarterly Table */}
      {quarterFilter === 'ALL' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    S.No
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Vehicle Number
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Owner Name
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Phone Number
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Tax Type
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMasterVehicles.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      No vehicles found in Vehicle Details Dashboard.
                    </td>
                  </tr>
                ) : (
                  filteredMasterVehicles.map((v, idx) => {
                    const assignedSet =
                      assignedQuartersByVehicle.get(v.id) ||
                      new Set<QuarterCode>();
                    const isBusy = assigningVehicleId === v.id;
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {v.vehicleNumber}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                          {v.ownerName}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {v.phoneNumber}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative inline-flex items-center">
                              <select
                                aria-label={`Assign tax quarter for ${v.vehicleNumber}`}
                                disabled={isBusy}
                                value=""
                                onChange={(e) => {
                                  const val = e.target.value as TaxTypeOption | '';
                                  if (!val) return;
                                  void handleSelectTaxTypeInAllRecords(v, val);
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none cursor-pointer disabled:opacity-60"
                              >
                                <option value="">Select Tax Type...</option>
                                {QUARTERS.map((q) => (
                                  <option key={q} value={q}>
                                    {getQuarterFilterLabel(financialYear, q)}
                                  </option>
                                ))}
                                <option value="ALL_4_QUARTERS">
                                  All 4 Quarters
                                </option>
                              </select>
                              {isBusy && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 ml-2" />
                              )}
                            </div>

                            {assignedSet.size > 0 && (
                              <div className="inline-flex items-center gap-1">
                                {QUARTERS.filter((q) => assignedSet.has(q)).map(
                                  (q) => (
                                    <button
                                      key={q}
                                      type="button"
                                      onClick={() => {
                                        setHighlightedVehicleId(v.id);
                                        setQuarterFilter(q);
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-mono font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                      title={`View ${v.vehicleNumber} in ${getQuarterFilterLabel(
                                        financialYear,
                                        q
                                      )}`}
                                    >
                                      {q}
                                    </button>
                                  )
                                )}
                              </div>
                            )}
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
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    S.No
                  </th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    Vehicle Number
                  </th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    Owner Name
                  </th>
                  <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                    Tax Amount
                  </th>
                  <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                    GT
                  </th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    In Date
                  </th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">
                    Paid Date
                  </th>
                  <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTaxRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      No tax records found for {activePeriodText}. Choose a vehicle from All Records or click Add Tax Details.
                    </td>
                  </tr>
                ) : (
                  filteredTaxRecords.map((r, idx) => {
                    const isEditingRow = inlineEditId === r.id;
                    const isHighlighted = highlightedVehicleId === r.vehicleId;
                    return (
                      <tr
                        key={r.id}
                        className={
                          isHighlighted
                            ? 'bg-blue-50/70 hover:bg-blue-50'
                            : 'hover:bg-slate-50/80'
                        }
                      >
                        <td className="px-3.5 py-3 font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900">
                            {r.vehicleNumber}
                          </div>
                          {quarterFilter === 'ALL_QUARTERS' && (
                            <div className="text-[10px] font-mono text-blue-600 mt-0.5">
                              {getQuarterFilterLabel(
                                r.financialYear,
                                r.quarter
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-slate-800 whitespace-nowrap">
                          {r.ownerName}
                        </td>

                        {isEditingRow ? (
                          <>
                            <td className="px-3.5 py-2 text-right whitespace-nowrap">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={inlineTaxAmount}
                                onChange={(e) => setInlineTaxAmount(e.target.value)}
                                className="w-28 rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-mono text-right focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2 text-right whitespace-nowrap">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={inlineGtAmount}
                                onChange={(e) => setInlineGtAmount(e.target.value)}
                                className="w-24 rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-mono text-right focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap">
                              <input
                                type="date"
                                value={inlineInDate}
                                onChange={(e) => setInlineInDate(e.target.value)}
                                className="rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-mono focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap">
                              <input
                                type="date"
                                value={inlinePaidDate}
                                onChange={(e) => setInlinePaidDate(e.target.value)}
                                className="rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-mono focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => void saveInlineEdit(r)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-60"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelInlineEdit}
                                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3.5 py-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                              {formatINR(r.taxAmount)}
                            </td>
                            <td className="px-3.5 py-3 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                              {formatINR(r.gtAmount)}
                            </td>
                            <td className="px-3.5 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {formatDisplayDate(r.inDate)}
                            </td>
                            <td className="px-3.5 py-3 whitespace-nowrap">
                              {r.paidDate ? (
                                <span className="inline-flex items-center gap-1.5 font-mono text-emerald-700 font-medium">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {formatDisplayDate(r.paidDate)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 font-medium">
                                  <Clock className="h-3 w-3" />
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startInlineEdit(r)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  title="Edit Tax Amount, GT, In Date & Paid Date"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingTax(r)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Delete Tax Record"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quarterly Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
          FY {financialYear} Quarter-Wise Collection Breakdown
        </h2>
        <QuarterlyTaxChart data={fyChartData} financialYear={financialYear} />
      </div>

      {/* Add / Edit Tax Details Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {editingTax ? 'Edit Quarterly Tax Entry' : 'Add Tax Details'}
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
              onSubmit={handleSaveTax}
              className="p-6 space-y-5 overflow-y-auto"
            >
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {formError}
                </div>
              )}

              {/* Vehicle Selection & Auto-Populated Owner Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Vehicle Number *
                  </label>
                  <select
                    required
                    disabled={Boolean(editingTax)}
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-semibold text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Owner Name (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedVehicleObj?.ownerName || '—'}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Phone Number (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedVehicleObj?.phoneNumber || '—'}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-mono text-slate-700"
                  />
                </div>
              </div>

              {/* Financial Year & Tax Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Financial Year *
                  </label>
                  <select
                    value={formFY}
                    onChange={(e) => setFormFY(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-semibold focus:border-blue-600 focus:outline-none"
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
                    Tax Type *
                  </label>
                  <select
                    value={taxTypeOption}
                    onChange={(e) =>
                      handleQuarterOptionChange(e.target.value as TaxTypeOption)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {QUARTERS.map((q) => (
                      <option key={q} value={q}>
                        {getQuarterFilterLabel(formFY, q)}
                      </option>
                    ))}
                    {!editingTax && (
                      <option value="ALL_4_QUARTERS">All 4 Quarters</option>
                    )}
                  </select>
                </div>
              </div>

              {taxTypeOption !== 'ALL_4_QUARTERS' ? (
                <div className="space-y-3">
                  <div className="text-xs text-slate-500">
                    Period:{' '}
                    <strong className="text-slate-800">
                      {getQuarterDateRangeText(formFY, taxTypeOption)}
                    </strong>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tax Amount (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={singleTaxAmount}
                        onChange={(e) => setSingleTaxAmount(e.target.value)}
                        placeholder="14500.00"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        GT (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={singleGtAmount}
                        onChange={(e) => setSingleGtAmount(e.target.value)}
                        placeholder="1200.00"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        In Date
                      </label>
                      <input
                        type="date"
                        value={singleInDate}
                        onChange={(e) => setSingleInDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Paid Date (Leave blank if Pending)
                      </label>
                      <input
                        type="date"
                        value={singlePaidDate}
                        onChange={(e) => setSinglePaidDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      4 Individually Editable Quarterly Entries (FY {formFY})
                    </span>
                    <button
                      type="button"
                      onClick={copyQ1ToAll}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Copy Q1 Amounts to Q2–Q4
                    </button>
                  </div>

                  <div className="space-y-3">
                    {allFourEntries.map((item, idx) => (
                      <div
                        key={item.quarter}
                        className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">
                            {getQuarterFilterLabel(formFY, item.quarter)}
                          </span>
                          <span className="text-slate-500">
                            {getQuarterDateRangeText(formFY, item.quarter)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Tax Amount (₹) *
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              value={item.taxAmount}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAllFourEntries((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, taxAmount: val } : row
                                  )
                                );
                              }}
                              placeholder="14500"
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              GT (₹)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.gtAmount}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAllFourEntries((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, gtAmount: val } : row
                                  )
                                );
                              }}
                              placeholder="1200"
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              In Date
                            </label>
                            <input
                              type="date"
                              value={item.inDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAllFourEntries((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, inDate: val } : row
                                  )
                                );
                              }}
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Paid Date
                            </label>
                            <input
                              type="date"
                              value={item.paidDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAllFourEntries((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, paidDate: val } : row
                                  )
                                );
                              }}
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                    : editingTax
                    ? 'Update Tax Entry'
                    : taxTypeOption === 'ALL_4_QUARTERS'
                    ? 'Create All 4 Quarterly Entries'
                    : 'Save Tax Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTax)}
        title="Delete Tax Record?"
        message={`Remove ${
          deletingTax
            ? getQuarterFilterLabel(deletingTax.financialYear, deletingTax.quarter)
            : ''
        } tax entry for ${deletingTax?.vehicleNumber}?`}
        confirmLabel="Delete Record"
        loading={submitting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTax(null)}
      />
    </div>
  );
};
