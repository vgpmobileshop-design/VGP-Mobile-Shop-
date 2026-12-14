import type { User } from 'firebase/auth';
import {
  Clock,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { requestReviewAgain, signOutUser } from '../services/posAuthService';
import {
  type AdminRecord,
  OWNER_EMAIL,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
  type UserAccountRecord,
} from '../types/pos';
import { buildWhatsAppUrl } from '../utils/invoiceUtils';

interface PendingApprovalScreenProps {
  user: User;
  userProfile: UserAccountRecord | null;
  adminRecord: AdminRecord | null;
  isOwnerInitialized: boolean;
  shopContact?: ShopContactInfo;
}

export function PendingApprovalScreen({
  user,
  userProfile,
  adminRecord,
  isOwnerInitialized,
  shopContact = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
}: PendingApprovalScreenProps) {
  const whatsappNumber = shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const [requesting, setRequesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const effectiveStatus =
    adminRecord?.status === 'revoked'
      ? 'revoked'
      : userProfile?.approvalStatus ?? 'pending';

  const handleRequestReview = async () => {
    setFeedback(null);
    setRequesting(true);
    try {
      await requestReviewAgain(user);
      setFeedback('Your access request has been re-submitted for Owner approval.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to submit review request.'
      );
    } finally {
      setRequesting(false);
    }
  };

  const statusMeta = {
    pending: {
      title: isOwnerInitialized
        ? 'Pending Owner Approval'
        : 'Waiting for Owner Initialization',
      description: isOwnerInitialized
        ? 'Your Google account is authenticated and queued in Firestore. Once the Owner approves your Admin request, this screen unlocks automatically.'
        : `The shop Owner (${OWNER_EMAIL}) has not completed initial setup yet. Your request is saved and will appear in the Owner approval queue.`,
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50 border-amber-200',
      label: 'Pending Approval',
    },
    rejected: {
      title: 'Access Request Rejected',
      description:
        'The shop Owner declined your admin access request. You may submit a new review request if this was unexpected.',
      icon: XCircle,
      tone: 'text-red-700 bg-red-50 border-red-200',
      label: 'Rejected',
    },
    revoked: {
      title: 'Admin Access Revoked',
      description:
        'Your admin access was revoked by the Shop Owner. Contact the Owner to reinstate your permissions.',
      icon: ShieldAlert,
      tone: 'text-red-700 bg-red-50 border-red-200',
      label: 'Revoked',
    },
    approved: {
      title: 'Awaiting Workspace Activation',
      description:
        'Your approval is recorded, pending Shop Owner initialization.',
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50 border-amber-200',
      label: 'Approved (Locked)',
    },
  }[effectiveStatus];

  const StatusIcon = statusMeta.icon;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
      <header className="w-full max-w-2xl mx-auto flex items-center justify-between gap-4 py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base text-slate-900 truncate">
            {SHOP_NAME}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void signOutUser()}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </header>

      <main className="w-full max-w-2xl mx-auto my-auto py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-start gap-4 mb-6">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${statusMeta.tone}`}
            >
              <StatusIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">
                Admin Access Gate · {statusMeta.label}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {statusMeta.title}
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-8">
            {statusMeta.description}
          </p>

          <div className="border-t border-slate-100 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500 mb-1">Login Status</p>
              <p className="font-medium text-slate-900">
                Authenticated via Google
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Account Email</p>
              <p className="font-mono text-xs sm:text-sm text-slate-900 truncate">
                {user.email}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Assigned Role</p>
              <p className="font-medium text-slate-900 capitalize">
                {userProfile?.role === 'admin' ? 'Admin' : 'Staff Applicant'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Approval Status</p>
              <p className="font-medium text-slate-900">{statusMeta.label}</p>
            </div>
          </div>

          {feedback && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              {feedback}
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
            {effectiveStatus === 'rejected' && (
              <button
                type="button"
                onClick={handleRequestReview}
                disabled={requesting}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="whitespace-nowrap">
                  {requesting ? 'Submitting...' : 'Request Review Again'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="whitespace-nowrap">Switch Google Account</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-2xl mx-auto py-2 text-center text-xs text-slate-500 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span>Real-time approval sync active</span>
        <span aria-hidden="true">·</span>
        <a
          href={buildWhatsAppUrl(
            whatsappNumber,
            'Hello VGP MOBILE SHOP! Requesting Admin account approval.'
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1 tabular-nums"
        >
          <MessageCircle className="w-3 h-3" />
          <span>WhatsApp: {whatsappNumber}</span>
        </a>
      </footer>
    </div>
  );
}
