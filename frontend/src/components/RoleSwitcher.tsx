'use client';

import React, { useState, useEffect } from 'react';
import { UserRole, MonthlyWindow, MockUser, AppraisalRecord } from '@/types/appraisal';
import { ChevronDown, LogOut, Database, Bell, AlertTriangle } from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { Button } from '@/components/ui/Button';
import { typography } from '@/lib/design-tokens';
import { checkDatabaseHealth } from '@/lib/api';

interface AppHeaderProps {
  user: MockUser;
  activeMonth: string;
  onMonthChange: (month: string) => void;
  windows: MonthlyWindow[];
  onLogout: () => void;
  appraisals?: AppraisalRecord[];
  onSelectRevision?: (recordId: string) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  user,
  activeMonth,
  onMonthChange,
  windows,
  onLogout,
  appraisals = [],
  onSelectRevision,
}) => {
  const [dbStatus, setDbStatus] = useState<'checking' | 'active' | 'offline'>('checking');
  const [showNotifications, setShowNotifications] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    checkDatabaseHealth().then((res) => {
      if (isMounted) {
        setDbStatus(res.isConnected ? 'active' : 'offline');
      }
    });
    // Check every 30 seconds
    const interval = setInterval(() => {
      checkDatabaseHealth().then((res) => {
        if (isMounted) {
          setDbStatus(res.isConnected ? 'active' : 'offline');
        }
      });
    }, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);
  const activeWin = windows.find((w) => w.monthYear === activeMonth);
  const isOpen = activeWin ? activeWin.isOpen : false;

  // Compute revision notifications relevant to current logged-in role
  const revisionNotifications = React.useMemo(() => {
    if (!appraisals || appraisals.length === 0) return [];

    if (user.role === 'TEACHER') {
      const myRecord = appraisals.find((a) => a.empId === user.empId && a.monthYear === activeMonth);
      if (myRecord && (myRecord.revisionRemarks || (myRecord.revisionFlags && myRecord.revisionFlags.length > 0))) {
        return [{
          id: myRecord.id,
          title: 'Revision Requested on Your Appraisal',
          subtitle: `From ${myRecord.revisionFlags?.[0]?.flaggedBy || 'Reviewer'}: ${myRecord.revisionRemarks || 'Please update details and re-submit.'}`,
          recordId: myRecord.id,
          timestamp: myRecord.updatedAt,
        }];
      }
      return [];
    }

    if (user.role === 'HOD') {
      // HOD sees revisions sent back from HOI to HOD within their institution & department
      const revisionsFromHoi = appraisals.filter((a) => {
        if (a.department !== user.department) return false;
        if (user.institution && a.institution && a.institution !== user.institution) {
          const sameDental = a.institution.includes('Dental') && user.institution.includes('Dental');
          const sameSrmist = a.institution.includes('SRMIST') && (user.institution.includes('SRMIST') || user.institution === 'SRM IST');
          if (!sameDental && !sameSrmist) return false;
        }
        const lastHist = a.revisionHistory?.[0];
        return lastHist && lastHist.recipientRole === 'HOD' && a.status === 'SUBMITTED';
      });

      return revisionsFromHoi.map((rec) => ({
        id: rec.id,
        title: `HOI Revision: ${rec.facultyName}`,
        subtitle: rec.revisionRemarks || 'HOI requested department adjustments before approval.',
        recordId: rec.id,
        timestamp: rec.updatedAt,
      }));
    }

    if (user.role === 'HOI') {
      // HOI sees items awaiting HOI approval or flagged
      const flagged = appraisals.filter((a) => a.status === 'HOD_APPROVED' && a.revisionHistory && a.revisionHistory.length > 0);
      return flagged.slice(0, 5).map((rec) => ({
        id: rec.id,
        title: `Appraisal Re-submitted: ${rec.facultyName}`,
        subtitle: `HOD verified marks (${rec.hodScoreTotal}/350). Ready for HOI sign-off.`,
        recordId: rec.id,
        timestamp: rec.updatedAt,
      }));
    }

    return [];
  }, [appraisals, user, activeMonth]);

  const roleLabel = (role: UserRole) => {
    if (role === 'TEACHER') return 'Faculty Member';
    if (role === 'HOD') return 'HOD Reviewer';
    if (role === 'HOI') return 'HOI';
    return 'Chairman';
  };

  const roleBadgeClass = (role: UserRole) => {
    if (role === 'TEACHER') return 'bg-blue-50 text-blue-800 border-blue-200';
    if (role === 'HOD') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (role === 'HOI') return 'bg-purple-50 text-purple-800 border-purple-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-2xs py-1.5 sm:py-2 shrink-0">
      <div className="max-w-screen-2xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">

        {/* Official SRM Campus Logo & Name Branding */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0 min-w-0">
          <div className="flex items-center shrink-0">
            <img
              src="/Final-Logo.png"
              alt="SRM Institute of Science and Technology Logo"
              className="h-8 sm:h-12 w-auto object-contain max-h-12 shrink-0"
            />
          </div>
          <div className="h-7 w-[1.5px] bg-slate-200 hidden md:block shrink-0" />
          <div className="leading-tight hidden md:block min-w-0">
            <span className="text-xs sm:text-sm sm:text-base font-bold text-slate-900 tracking-tight block truncate">
              Faculty Performance &amp; Analytics Portal
            </span>
          </div>
        </div>

        {/* Center: Month Selection + Submission Window Status + Database Active Indicator */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Database Live Status Indicator */}
          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
              dbStatus === 'active'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : dbStatus === 'checking'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
            title={
              dbStatus === 'active'
                ? 'Supabase Cloud Database Connected & Active'
                : dbStatus === 'checking'
                ? 'Connecting to Supabase...'
                : 'Mock Data Mode Active (Supabase Offline)'
            }
          >
            <span className="relative flex h-2 w-2">
              {dbStatus === 'active' && (
                <span className="animate-db-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  dbStatus === 'active'
                    ? 'bg-emerald-500'
                    : dbStatus === 'checking'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-slate-400'
                }`}
              ></span>
            </span>
            <Database className="w-3.5 h-3.5" />
            <span className="font-medium text-[11px] tracking-tight">
              {dbStatus === 'active' ? 'DB Active' : dbStatus === 'checking' ? 'Checking...' : 'DB Local'}
            </span>
          </div>

          <div className="relative flex items-center shrink-0">
            <select
              value={activeMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="appearance-none bg-slate-50 border border-slate-200 text-slate-900 text-xs sm:text-sm font-semibold rounded-xl pl-2.5 pr-7 sm:pl-3 sm:pr-8 py-1.5 sm:py-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
            >
              {windows.map((w) => (
                <option key={w.monthYear} value={w.monthYear}>
                  {w.monthYear}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2 sm:right-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
          </div>

          <StatusPill
            status={isOpen ? 'WINDOW_OPEN' : 'WINDOW_LOCKED'}
            showDot={true}
            size="sm"
          />
        </div>

        {/* Right: Notifications, User Profile & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Revision Notification Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className={`p-2 rounded-xl border transition-all cursor-pointer relative ${
                revisionNotifications.length > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100 shadow-2xs'
                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
              }`}
              title={
                revisionNotifications.length > 0
                  ? `${revisionNotifications.length} Revision Request(s) active`
                  : 'No active revision requests'
              }
            >
              <Bell className="w-4 h-4" />
              {revisionNotifications.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-xs">
                  {revisionNotifications.length}
                </span>
              )}
            </button>

            {/* Notifications Dropdown Drawer */}
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-rose-600" />
                    Revision Notifications
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {revisionNotifications.length} Action Item(s)
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {revisionNotifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No active revision requests for this account.
                    </div>
                  ) : (
                    revisionNotifications.map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => {
                          setShowNotifications(false);
                          if (onSelectRevision) {
                            onSelectRevision(notif.recordId);
                          }
                        }}
                        className="p-3.5 hover:bg-rose-50/50 transition-colors cursor-pointer text-left space-y-1 group"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <p className="font-bold text-slate-900 group-hover:text-rose-700 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                            {notif.title}
                          </p>
                          <span className="text-[10px] font-mono text-slate-400">
                            {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 italic line-clamp-2">
                          &ldquo;{notif.subtitle}&rdquo;
                        </p>
                        <span className="text-[10px] text-blue-600 font-semibold group-hover:underline inline-block pt-0.5">
                          Click to open &amp; review &rarr;
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-blue-100 text-blue-900 font-bold text-xs sm:text-sm flex items-center justify-center border border-blue-200 shadow-2xs select-none shrink-0"
              title={`${user.name} (${user.empId})`}
            >
              {user.name.charAt(0)}
            </div>
            <div className="hidden lg:block text-right leading-tight min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate max-w-[140px]">{user.name}</p>
              <p className="text-[11px] text-slate-500 font-mono font-medium mt-0.5">{user.empId}</p>
            </div>
          </div>
          <span className={`text-xs font-semibold px-2 py-1 rounded-lg border hidden md:inline-block ${roleBadgeClass(user.role)}`}>
            {roleLabel(user.role)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={onLogout}
            icon={<LogOut className="w-3.5 h-3.5" />}
            className="hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 px-2 sm:px-3"
            title="Sign Out of Portal"
          >
            <span className="hidden sm:inline">Logout</span>
          </Button>
        </div>

      </div>
    </header>
  );
};
