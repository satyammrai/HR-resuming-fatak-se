import { Loader2, Mail, X } from 'lucide-react';
import type { OutreachDraft } from '../types';

interface SendConfirmModalProps {
  open: boolean;
  drafts: OutreachDraft[];
  sending: boolean;
  senderEmail: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SendConfirmModal({
  open,
  drafts,
  sending,
  senderEmail,
  onCancel,
  onConfirm,
}: SendConfirmModalProps) {
  if (!open || drafts.length === 0) return null;

  const missingEmailCount = drafts.filter((d) => !d.recipientEmail || !d.recipientEmail.includes('@')).length;
  const sendableDrafts = drafts.filter((d) => d.recipientEmail && d.recipientEmail.includes('@'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm sending emails via Gmail"
      onClick={sending ? undefined : onCancel}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Mail className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Send {sendableDrafts.length} email{sendableDrafts.length === 1 ? '' : 's'} via Gmail?
              </h2>
              <p className="text-xs text-slate-500">From: {senderEmail || 'Connected Gmail account'}</p>
            </div>
          </div>
          {!sending && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="max-h-72 overflow-y-auto px-6 py-4 space-y-2.5">
          <p className="text-xs text-slate-600">
            Each message will be sent directly to the email address extracted from that candidate’s
            CV. This action cannot be undone.
          </p>
          {missingEmailCount > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {missingEmailCount} draft{missingEmailCount === 1 ? '' : 's'} skipped because no valid
              CV email was found. Add an email on the candidate record to include them.
            </p>
          )}
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {sendableDrafts.map((d) => (
              <li key={d.id} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-medium text-indigo-900">{d.recipientEmail}</span>
                  <span className="text-slate-500">
                    {d.outcome === 'reject'
                      ? 'Rejection + Reason'
                      : d.outcome === 'question_round'
                        ? 'Project Questions'
                        : 'Update'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-slate-500">{d.subject}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={sending}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={sending || sendableDrafts.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-950 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-900 disabled:opacity-50 cursor-pointer"
          >
            {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {sending ? 'Sending via Gmail…' : `Confirm & Send (${sendableDrafts.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
