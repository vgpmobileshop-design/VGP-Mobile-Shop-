import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  Download,
  Lock,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import {
  createManualDatabaseBackup,
  restoreFromBackupSnapshot,
  saveBackupPolicy,
} from '../../services/posEnterpriseService';
import type {
  BackupHistoryRecord,
  BackupPolicyRecord,
  BackupSnapshotPayload,
  LanguageMode,
} from '../../types/pos';
import { formatTimestamp } from '../../utils/invoiceUtils';

interface BackupRestoreModuleProps {
  user: User;
  isOwner: boolean;
  shopName: string;
  backups: BackupHistoryRecord[];
  backupPolicy: BackupPolicyRecord | null;
  lang: LanguageMode;
}

export function BackupRestoreModule({
  user,
  isOwner,
  shopName,
  backups,
  backupPolicy,
  lang,
}: BackupRestoreModuleProps) {
  const [scheduleFrequency, setScheduleFrequency] = useState<
    'daily' | 'weekly' | 'manual_only'
  >(backupPolicy?.scheduleFrequency ?? 'daily');
  const [reminderDay, setReminderDay] = useState(
    backupPolicy?.reminderDay ?? 'End of Business Day (9:00 PM)'
  );
  const [retentionNote, setRetentionNote] = useState(
    backupPolicy?.retentionNote ??
      'Keep exported JSON backups in Google Drive and an offline USB drive.'
  );
  const [policyBusy, setPolicyBusy] = useState(false);

  const [exportBusy, setExportBusy] = useState(false);
  const [backupNote, setBackupNote] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Restore state
  const [parsedSnapshot, setParsedSnapshot] = useState<BackupSnapshotPayload | null>(null);
  const [parsedFilename, setParsedFilename] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);

  if (!isOwner) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Owner-Only Backup &amp; Restore</h1>
            <p className="text-sm text-slate-600 mt-1">
              Full database backup exports and restore operations are strictly restricted by
              Firestore Security Rules to the verified Shop Owner account.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setPolicyBusy(true);
    try {
      await saveBackupPolicy(user, {
        scheduleFrequency,
        reminderDay,
        retentionNote,
        lastExportAt: backupPolicy?.lastExportAt ?? '',
      });
      setStatusMessage('Backup strategy schedule policy updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save backup policy.');
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleManualExport = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setExportBusy(true);
    try {
      const snapshot = await createManualDatabaseBackup(
        user,
        shopName,
        backupNote || 'Manual Owner JSON backup export'
      );
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `VGP_POS_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setBackupNote('');
      setStatusMessage(
        `Backup JSON downloaded and logged (${Object.values(snapshot.collections).reduce((s, arr) => s + arr.length, 0)} records).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to export database backup.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setConfirmText('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result)) as BackupSnapshotPayload;
        if (!data || !data.collections || typeof data.collections !== 'object') {
          throw new Error('Selected JSON file is not a valid VGP POS backup snapshot.');
        }
        setParsedSnapshot(data);
        setParsedFilename(file.name);
      } catch (err) {
        setParsedSnapshot(null);
        setParsedFilename('');
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to parse selected backup JSON file.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteRestore = async () => {
    if (!parsedSnapshot || confirmText.trim().toUpperCase() !== 'RESTORE') return;
    setErrorMessage(null);
    setStatusMessage(null);
    setRestoreBusy(true);
    try {
      const res = await restoreFromBackupSnapshot(user, parsedSnapshot);
      setStatusMessage(
        `Restore complete: ${res.createdCount} records created, ${res.updatedCount} mutable records updated, ${res.skippedImmutable} existing immutable ledgers preserved.`
      );
      setParsedSnapshot(null);
      setParsedFilename('');
      setConfirmText('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to restore backup.');
    } finally {
      setRestoreBusy(false);
    }
  };

  const latestBackup = backups[0];

  return (
    <div className="space-y-6">
      {/* Header & Honest Status */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                {lang === 'ta'
                  ? 'தரவு காப்பு & மீட்பு (Owner Backup & Restore)'
                  : 'Owner Backup & Restore Management'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Secure Firebase client-safe JSON database exports, backup audit history, and
                verified Owner restore.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-600 sm:text-right">
            <p className="font-semibold text-slate-900">
              Last Backup:{' '}
              {latestBackup
                ? formatTimestamp(latestBackup.createdAt)
                : backupPolicy?.lastExportAt
                  ? new Date(backupPolicy.lastExportAt).toLocaleString('en-IN')
                  : 'No manual backup yet'}
            </p>
            <p className="text-slate-500 mt-0.5">Owner Verified · No Admin SDK secrets exposed</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed">
          <strong>Scheduled Backup Honesty Notice:</strong> Unattended cloud-to-bucket automatic
          backups require upgrading Firebase to the Blaze plan and configuring a scheduled Cloud
          Function / `gcloud firestore export` job. In this browser POS, backups are executed
          securely on-demand by the Owner using client-authenticated JSON exports stored offline
          or in Google Drive.
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Manual Export & Strategy Policy */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              1. Manual Backup &amp; Database JSON Export
            </h2>
            <p className="text-xs text-slate-500">
              Exports customers, repair job cards, products, compatible model groups, suppliers,
              purchases, stock movements, service prices, invoices, expenses, ads, and website
              enquiries into a portable JSON file.
            </p>
            <input
              type="text"
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              placeholder="Optional backup label (e.g. Closing tally Oct 14)"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
            <button
              type="button"
              disabled={exportBusy}
              onClick={() => void handleManualExport()}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exportBusy ? 'Exporting Database...' : 'Download Full JSON Backup'}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSavePolicy(e)}
            className="pt-5 border-t border-slate-100 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">
                2. Backup Schedule Strategy
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Frequency
                </label>
                <select
                  value={scheduleFrequency}
                  onChange={(e) =>
                    setScheduleFrequency(
                      e.target.value as 'daily' | 'weekly' | 'manual_only'
                    )
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                >
                  <option value="daily">Daily Reminder</option>
                  <option value="weekly">Weekly Reminder</option>
                  <option value="manual_only">Manual Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recommended Window
                </label>
                <input
                  type="text"
                  value={reminderDay}
                  onChange={(e) => setReminderDay(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Storage &amp; Retention Policy Note
              </label>
              <input
                type="text"
                value={retentionNote}
                onChange={(e) => setRetentionNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={policyBusy}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              {policyBusy ? 'Saving...' : 'Save Backup Strategy'}
            </button>
          </form>
        </section>

        {/* Restore Confirmation Workflow */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-2.5">
            <RotateCcw className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                3. Restore from Backup File
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Restores missing records and updates mutable records from a verified VGP POS JSON
                snapshot while preserving existing immutable invoice &amp; purchase ledgers.
              </p>
            </div>
          </div>

          <label className="min-h-[56px] px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4 text-blue-700" />
            <span>{parsedFilename || 'Select VGP_POS_Backup_*.json file'}</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelect}
              className="sr-only"
            />
          </label>

          {parsedSnapshot && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">Snapshot Preview</span>
                <span className="text-slate-500 tabular-nums">
                  Exported {new Date(parsedSnapshot.exportedAt).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {Object.entries(parsedSnapshot.collections).map(([colName, rows]) => (
                  <div
                    key={colName}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between"
                  >
                    <span className="text-slate-600 truncate">{colName}</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {Array.isArray(rows) ? rows.length : 0}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <p className="text-xs text-amber-800 flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Type RESTORE below to confirm restoring this snapshot.</span>
                </p>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type RESTORE"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase"
                />
                <button
                  type="button"
                  disabled={restoreBusy || confirmText.trim().toUpperCase() !== 'RESTORE'}
                  onClick={() => void handleExecuteRestore()}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {restoreBusy ? 'Restoring Backup...' : 'Confirm & Execute Restore'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Backup History */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Backup History Log</h2>
          <span className="text-xs text-slate-500 tabular-nums">{backups.length} exports</span>
        </div>

        {backups.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No manual backups logged yet. Download your first JSON backup above.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {backups.map((b) => (
              <div
                key={b.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{b.notes}</p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {b.totalRecords} total records · JSON · By {b.createdByEmail}
                  </p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {formatTimestamp(b.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
