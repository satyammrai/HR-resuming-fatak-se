import {
  Briefcase,
  LayoutDashboard,
  Mail,
  MessageSquareText,
  Users,
  X,
} from 'lucide-react';
import type { JobRole, WorkspaceView } from '../types';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  roles: JobRole[];
  activeRoleId: string;
  onSelectRole: (roleId: string) => void;
  counts: {
    candidates: number;
    selected: number;
    questionsPending: number;
    emailsUnsent: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  roles,
  activeRoleId,
  onSelectRole,
  counts,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'jobs', label: 'Jobs', icon: Briefcase },
    { id: 'candidates', label: 'Candidates', icon: Users, count: counts.candidates },
    {
      id: 'questions',
      label: 'Questions',
      icon: MessageSquareText,
      count: counts.selected > 0 ? counts.selected : undefined,
    },
    {
      id: 'emails',
      label: 'Emails',
      icon: Mail,
      count: counts.emailsUnsent > 0 ? counts.emailsUnsent : undefined,
    },
  ];

  const handleNav = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-indigo-100 bg-[#F4F5FC] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-950 text-white shadow-xs">
              <Briefcase className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-indigo-950">
              SkillSaboot
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-slate-500 hover:bg-indigo-100/60 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 pt-2 pb-4">
          <label
            htmlFor="sidebar-role-select"
            className="mb-1.5 block text-[11px] font-medium text-slate-500"
          >
            Active job role
          </label>
          <select
            id="sidebar-role-select"
            value={activeRoleId}
            onChange={(e) => onSelectRole(e.target.value)}
            className="w-full rounded-lg border border-indigo-100 bg-white px-2.5 py-2 text-xs font-semibold text-indigo-950 focus:border-indigo-500 focus:outline-none"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Primary navigation">
          <ul className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-indigo-100/90 text-indigo-950'
                        : 'text-slate-600 hover:bg-white/70 hover:text-indigo-950'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-indigo-700' : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isActive ? 'text-indigo-700' : 'text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-4">
          <div className="rounded-2xl border border-indigo-100 bg-white p-4 text-center">
            <p className="font-display text-sm font-semibold text-indigo-950">
              Smarter Hiring,
              <br />
              Simpler Process.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Bulk upload CVs, shortlist the top 10%, and email every candidate clearly.
            </p>
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400">© 2027 SkillSaboot</p>
        </div>
      </aside>
    </>
  );
}
