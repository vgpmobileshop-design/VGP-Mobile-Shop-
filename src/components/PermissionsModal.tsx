import { Building2, Check, Shield, X } from 'lucide-react';
import { useState } from 'react';
import {
  type AdminPermissions,
  ALL_BRANCHES_ID,
  type BranchRecord,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_BRANCHES,
  PERMISSION_DEFINITIONS,
} from '../types/pos';

interface PermissionsModalProps {
  title: string;
  subtitle: string;
  confirmLabel: string;
  initialPermissions?: AdminPermissions;
  initialBranchId?: string;
  branches?: BranchRecord[];
  onConfirm: (permissions: AdminPermissions, branchId: string) => Promise<void>;
  onClose: () => void;
}

export function PermissionsModal({
  title,
  subtitle,
  confirmLabel,
  initialPermissions,
  initialBranchId = ALL_BRANCHES_ID,
  branches = DEFAULT_BRANCHES,
  onConfirm,
  onClose,
}: PermissionsModalProps) {
  const [permissions, setPermissions] = useState<AdminPermissions>(
    initialPermissions ?? DEFAULT_ADMIN_PERMISSIONS
  );
  const [branchId, setBranchId] = useState<string>(initialBranchId || ALL_BRANCHES_ID);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePermission = (key: keyof AdminPermissions) => {
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await onConfirm(permissions, branchId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save permissions.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permissions-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="permissions-modal-title"
                className="text-base font-bold text-slate-900 truncate"
              >
                {title}
              </h2>
              <p className="text-xs text-slate-500 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permissions dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {/* Assigned Shop Branch Selector */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5 text-blue-700" />
              <span>Assigned Shop Branch</span>
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900"
            >
              <option value={ALL_BRANCHES_ID}>
                All Branches (Payur + Sappanipatti)
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              Assign a specific branch so this staff member sees and bills only their showroom&apos;s
              jobs &amp; stock, or select All Branches.
            </p>
          </div>

          <div className="space-y-3">
            {PERMISSION_DEFINITIONS.map((perm) => {
              const enabled = permissions[perm.key];
              return (
                <button
                  key={perm.key}
                  type="button"
                  onClick={() => togglePermission(perm.key)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-4 min-h-[56px] cursor-pointer ${
                    enabled
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {perm.label}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {perm.description}
                    </p>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      enabled
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-sm font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
