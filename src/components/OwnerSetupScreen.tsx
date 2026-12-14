import type { User } from 'firebase/auth';
import { CheckCircle2, LogOut, ShieldCheck, Store } from 'lucide-react';
import { useState } from 'react';
import { initializeOwnerAccount, signOutUser } from '../services/posAuthService';
import { MAX_SHOP_NAME_LEN, SHOP_NAME } from '../types/pos';

export function OwnerSetupScreen({ user }: { user: User }) {
  const [shopName, setShopName] = useState(SHOP_NAME);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await initializeOwnerAccount(user, shopName);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to initialize Owner account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-700">First-Time Setup</p>
              <h1 className="text-lg font-bold text-slate-900 truncate">
                Owner Account Initialization
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleInitialize} className="mt-6 space-y-6">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Verified Owner Google Account</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                Verified
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Email</span>
              <span className="font-mono text-xs sm:text-sm text-slate-900 truncate">
                {user.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Assigned Authority</span>
              <span className="font-semibold text-slate-900">Owner (Full Access)</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="shopNameInput"
              className="block text-sm font-medium text-slate-800 mb-2"
            >
              POS Workspace Name
            </label>
            <input
              id="shopNameInput"
              type="text"
              required
              maxLength={MAX_SHOP_NAME_LEN}
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Writes the authoritative Owner configuration and security audit log in Firestore.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !shopName.trim()}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">
              {submitting ? 'Initializing Owner Account...' : 'Initialize Owner & Open Dashboard'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
