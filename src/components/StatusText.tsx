import { AlertTriangle, Check, HelpCircle, Minus, X } from 'lucide-react';
import type {
  CandidateLink,
  EvidenceStatus,
  OutreachApprovalStatus,
} from '../types';

export function EvidenceStatusText({
  status,
  overridden = false,
}: {
  status: EvidenceStatus;
  overridden?: boolean;
}) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Verified{overridden ? ' (HR)' : ''}
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Partial{overridden ? ' (HR)' : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
      <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Missing{overridden ? ' (HR)' : ''}
    </span>
  );
}

export function LinkStatusText({ status }: { status: CandidateLink['verificationStatus'] }) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Live
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Check Manually
      </span>
    );
  }
  if (status === 'broken') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
        <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Unreachable
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
      <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Unchecked
    </span>
  );
}

export function OutreachStatusText({ status }: { status: OutreachApprovalStatus }) {
  switch (status) {
    case 'sent':
      return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">Sent</span>;
    case 'approved':
      return <span className="text-xs font-medium text-teal-700 whitespace-nowrap">HR Approved</span>;
    case 'changes_requested':
      return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Needs Revision</span>;
    case 'draft':
      return <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Pending Approval</span>;
  }
}
