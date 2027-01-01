import { useState } from 'react';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import type { CandidateLink, CandidateRecord } from '../types';
import { isSafeHttpUrl, verifyCandidateLinks } from '../lib/api';
import { formatRelativeDate } from '../lib/ranking';
import { LinkStatusText } from './StatusText';

interface LinkVerifierViewProps {
  candidates: CandidateRecord[];
  onVerifyAllLinks: () => Promise<void>;
  onVerifySingleCandidateLinks: (candidateId: string) => Promise<void>;
  verifyingAll: boolean;
  onSelectCandidate: (candidateId: string) => void;
}

export function LinkVerifierView({
  candidates,
  onVerifyAllLinks,
  onVerifySingleCandidateLinks,
  verifyingAll,
  onSelectCandidate,
}: LinkVerifierViewProps) {
  const [testUrl, setTestUrl] = useState('');
  const [testingUrl, setTestingUrl] = useState(false);
  const [testResult, setTestResult] = useState<Omit<CandidateLink, 'id' | 'type' | 'label'> | null>(
    null
  );
  const [testError, setTestError] = useState<string | null>(null);
  const [busyCandidateId, setBusyCandidateId] = useState<string | null>(null);

  const allLinks = candidates.flatMap((c) =>
    c.links.map((link) => ({ candidate: c, link }))
  );

  const liveCount = allLinks.filter((x) => x.link.verificationStatus === 'verified').length;
  const warningCount = allLinks.filter((x) => x.link.verificationStatus === 'warning').length;
  const brokenCount = allLinks.filter((x) => x.link.verificationStatus === 'broken').length;

  const handleAdHocVerify = async () => {
    const trimmed = testUrl.trim();
    if (!trimmed) return;
    setTestError(null);
    setTestResult(null);
    setTestingUrl(true);
    try {
      const { results } = await verifyCandidateLinks([trimmed]);
      const r = results[0];
      if (r) {
        setTestResult({
          url: r.url,
          normalizedUrl: r.normalizedUrl,
          verificationStatus: r.verificationStatus,
          statusCode: r.statusCode,
          statusLabel: r.statusLabel,
          pageTitle: r.pageTitle,
          signalSummary: r.signalSummary,
          checkedAt: r.checkedAt,
        });
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Unable to verify URL.');
    } finally {
      setTestingUrl(false);
    }
  };

  const handleVerifyCandidate = async (candidateId: string) => {
    setBusyCandidateId(candidateId);
    try {
      await onVerifySingleCandidateLinks(candidateId);
    } finally {
      setBusyCandidateId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Link Verification</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Checks GitHub profiles, repositories, and portfolio sites directly from the server.
            Internal and private network addresses are blocked automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onVerifyAllLinks()}
          disabled={verifyingAll || allLinks.length === 0}
          className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {verifyingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {verifyingAll ? 'Verifying All…' : 'Verify All Candidate Links'}
        </button>
      </div>

      {/* Quick summary line */}
      <div className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200 pb-6 md:grid-cols-4">
        <div className="pr-4">
          <p className="text-xs font-medium text-slate-500">Total Links</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {allLinks.length}
          </p>
        </div>
        <div className="px-4 md:px-6">
          <p className="text-xs font-medium text-slate-500">Live</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {liveCount}
          </p>
        </div>
        <div className="mt-4 border-t border-slate-200 pt-4 pr-4 md:mt-0 md:border-t-0 md:pt-0 md:px-6">
          <p className="text-xs font-medium text-slate-500">Check Manually</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {warningCount}
          </p>
        </div>
        <div className="mt-4 border-t border-slate-200 pt-4 pl-4 md:mt-0 md:border-t-0 md:pt-0 md:pl-6">
          <p className="text-xs font-medium text-slate-500">Unreachable</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {brokenCount}
          </p>
        </div>
      </div>

      {/* Ad-hoc URL Check */}
      <div className="rounded-md border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Quick check any URL</h2>
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="url"
            value={testUrl}
            onChange={(e) => setTestUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAdHocVerify();
            }}
            placeholder="https://github.com/username or portfolio URL"
            aria-label="URL to verify"
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleAdHocVerify()}
            disabled={testingUrl || !testUrl.trim()}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {testingUrl ? 'Checking…' : 'Check Link'}
          </button>
        </div>
        {testError && <p className="mt-2.5 text-xs text-red-700">{testError}</p>}
        {testResult && (
          <div className="mt-4 flex flex-col gap-1 border-t border-slate-200 pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="font-medium text-slate-900">
                {testResult.pageTitle || testResult.normalizedUrl || testResult.url}
              </span>
              <span className="mx-2 text-slate-300">·</span>
              <span className="text-slate-600">{testResult.statusLabel}</span>
              {testResult.signalSummary && (
                <p className="mt-0.5 text-slate-500">{testResult.signalSummary}</p>
              )}
            </div>
            <LinkStatusText status={testResult.verificationStatus} />
          </div>
        )}
      </div>

      {/* Links Table */}
      {allLinks.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No external links extracted from candidate resumes yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 pr-3 pl-4 font-medium">Candidate</th>
                <th className="py-3 px-3 font-medium">Link & Signal</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Status</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Checked</th>
                <th className="py-3 pr-4 pl-3 font-medium text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {allLinks.map(({ candidate, link }) => {
                const safeHref = isSafeHttpUrl(link.normalizedUrl || link.url)
                  ? link.normalizedUrl || link.url
                  : '';
                return (
                  <tr key={link.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 pl-4 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(candidate.id)}
                        className="font-medium text-slate-900 hover:text-teal-800 whitespace-nowrap cursor-pointer"
                      >
                        {candidate.name}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500">{link.label}</p>
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className="flex items-center gap-1.5">
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-teal-800 hover:underline break-all"
                          >
                            {link.url}
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="font-mono text-xs text-slate-600 break-all">
                            {link.url}
                          </span>
                        )}
                      </div>
                      {link.pageTitle && (
                        <p className="mt-1 text-xs font-medium text-slate-800">{link.pageTitle}</p>
                      )}
                      {link.signalSummary && (
                        <p className="mt-0.5 text-xs text-slate-500">{link.signalSummary}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <LinkStatusText status={link.verificationStatus} />
                      {link.statusCode && (
                        <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                          HTTP {link.statusCode}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {link.checkedAt ? formatRelativeDate(link.checkedAt) : '—'}
                    </td>
                    <td className="py-3 pr-4 pl-3 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleVerifyCandidate(candidate.id)}
                        disabled={busyCandidateId === candidate.id || verifyingAll}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        {busyCandidateId === candidate.id ? 'Checking…' : 'Re-verify'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
