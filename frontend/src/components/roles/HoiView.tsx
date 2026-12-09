'use client';

import React, { useState, useMemo } from 'react';
import { AppraisalRecord, GradeType, GradingConfig, MockUser } from '@/types/appraisal';
import {
  DEFAULT_GRADING_CONFIG,
  evaluateAppraisal,
} from '@/lib/scoring';
import {
  Building2,
  Users,
  RotateCcw,
  Award,
  Search,
  Eye,
  School,
  Layers,
  BarChart3,
  CheckCircle2,
  Clock,
  ArrowLeft,
  X,
} from 'lucide-react';
import { FullAppraisalModal } from '@/components/FullAppraisalModal';
import { GradeDetailModal } from '@/components/GradeDetailModal';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { GradeBadge } from '@/components/ui/GradeBadge';
import { StatCard } from '@/components/ui/StatCard';
import { typography, tableTokens } from '@/lib/design-tokens';

interface HoiViewProps {
  appraisals?: AppraisalRecord[];
  onUpdateAppraisal?: (updated: AppraisalRecord) => void;
  onBulkRecordsUpdate?: (updatedRecords: AppraisalRecord[]) => void;
  onRefreshData?: () => Promise<boolean>;
  currentUser?: MockUser;
  gradingConfig?: GradingConfig;
  focusedRecordId?: string | null;
  onClearFocusRecord?: () => void;
}

type HoiTab = 'ALL' | 'DEPARTMENTS';

export const HoiView: React.FC<HoiViewProps> = ({
  appraisals = [],
  onRefreshData,
  currentUser,
  gradingConfig = DEFAULT_GRADING_CONFIG,
}) => {
  const [activeTab, setActiveTab] = useState<HoiTab>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GradeType>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedGradeModal, setSelectedGradeModal] = useState<GradeType | null>(null);
  const [viewFullModalRecord, setViewFullModalRecord] = useState<AppraisalRecord | null>(null);
  const [showPendingModal, setShowPendingModal] = useState<boolean>(false);
  const [pendingStatusFilter, setPendingStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED'>('ALL');

  const safeAppraisals = useMemo(() => (Array.isArray(appraisals) ? appraisals : []), [appraisals]);

  // Deduplicate per empId and compute authoritative universal grade/scores
  const evaluatedRecords = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<{
      record: AppraisalRecord;
      evalRes: ReturnType<typeof evaluateAppraisal>;
    }> = [];
    for (const r of safeAppraisals) {
      const key = r.empId || r.id;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ record: r, evalRes: evaluateAppraisal(r, gradingConfig) });
    }
    return result;
  }, [safeAppraisals, gradingConfig]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach(({ record }) => {
      if (record.department) set.add(record.department);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  // Department-filtered records (used for KPI cards + grade distribution)
  const deptScopedRecords = useMemo(() => {
    if (selectedDept === 'ALL') return evaluatedRecords;
    return evaluatedRecords.filter(
      ({ record }) => (record.department || '').toLowerCase() === selectedDept.toLowerCase()
    );
  }, [evaluatedRecords, selectedDept]);

  // Consolidated Chairman-style statistics + Pending Submissions counts
  const stats = useMemo(() => {
    const total = deptScopedRecords.length;
    let gradeA = 0;
    let gradeB = 0;
    let gradeC = 0;
    let notSubmitted = 0;
    let awaitingHod = 0;
    for (const { record, evalRes } of deptScopedRecords) {
      if (evalRes.grade === 'Grade A') gradeA++;
      else if (evalRes.grade === 'Grade B') gradeB++;
      else gradeC++;
      if (record.status === 'DRAFT') notSubmitted++;
      else if (record.status === 'SUBMITTED') awaitingHod++;
    }
    const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0');
    return {
      total,
      gradeA,
      gradeB,
      gradeC,
      pctA: pct(gradeA),
      pctB: pct(gradeB),
      pctC: pct(gradeC),
      notSubmitted,
      awaitingHod,
      totalPending: notSubmitted + awaitingHod,
    };
  }, [deptScopedRecords]);

  // Department-wise Grade A/B/C distribution
  const departmentStats = useMemo(() => {
    const map = new Map<
      string,
      {
        department: string;
        total: number;
        gradeA: number;
        gradeB: number;
        gradeC: number;
        submittedOrBeyond: number;
        draftCount: number;
        avgScore: number;
        scoreSum: number;
      }
    >();

    for (const { record, evalRes } of evaluatedRecords) {
      const dept = record.department || 'Unassigned';
      if (!map.has(dept)) {
        map.set(dept, {
          department: dept,
          total: 0,
          gradeA: 0,
          gradeB: 0,
          gradeC: 0,
          submittedOrBeyond: 0,
          draftCount: 0,
          avgScore: 0,
          scoreSum: 0,
        });
      }
      const d = map.get(dept)!;
      d.total++;
      d.scoreSum += evalRes.hodScoreTotal || evalRes.selfScoreTotal || 0;
      if (evalRes.grade === 'Grade A') d.gradeA++;
      else if (evalRes.grade === 'Grade B') d.gradeB++;
      else d.gradeC++;
      if (record.status === 'DRAFT') d.draftCount++;
      else d.submittedOrBeyond++;
    }

    return Array.from(map.values())
      .map((d) => ({
        ...d,
        avgScore: d.total > 0 ? Number((d.scoreSum / d.total).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.total - a.total || a.department.localeCompare(b.department));
  }, [evaluatedRecords]);

  // Filtered faculty rows for table
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deptScopedRecords.filter(({ record, evalRes }) => {
      if (gradeFilter !== 'ALL' && evalRes.grade !== gradeFilter) return false;
      if (q) {
        const hay = `${record.facultyName} ${record.empId} ${record.department} ${record.designation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deptScopedRecords, gradeFilter, searchQuery]);

  const handleRefresh = async () => {
    if (!onRefreshData) return;
    setIsRefreshing(true);
    try {
      await onRefreshData();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pb-16">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
              <School className="w-5 h-5 text-indigo-700" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={typography.h1}>
                  {currentUser?.name || 'Head of Institution (HOI)'}
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                  HOI
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {currentUser?.institution || 'SRM Institute of Science & Technology (SRMIST)'} • Consolidated Institutional Analytics &amp; Grade Distribution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'ALL'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Consolidated Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('DEPARTMENTS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'DEPARTMENTS'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Department Breakdown ({departmentStats.length})
              </button>
            </div>

            {onRefreshData && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="gap-1.5"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            )}
          </div>
        </div>

        {/* Chairman-Style KPI Summary Cards + Pending Submissions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            label="Total Faculty"
            value={stats.total}
            subtext={selectedDept === 'ALL' ? `Across ${departmentStats.length} departments` : selectedDept}
            icon={<Users className="w-5 h-5" />}
            iconBg="bg-blue-50 text-blue-600 border border-blue-100"
            onClick={() => setGradeFilter('ALL')}
            className={gradeFilter === 'ALL' ? 'ring-2 ring-blue-500' : ''}
          />
          <StatCard
            label="Grade A Faculty"
            value={stats.gradeA}
            subtext={`${stats.pctA}% of ${stats.total} faculty`}
            icon={<Award className="w-5 h-5" />}
            iconBg="bg-emerald-50 text-emerald-600 border border-emerald-100"
            onClick={() => setSelectedGradeModal('Grade A')}
            className={gradeFilter === 'Grade A' ? 'ring-2 ring-emerald-500' : ''}
          />
          <StatCard
            label="Grade B Faculty"
            value={stats.gradeB}
            subtext={`${stats.pctB}% of ${stats.total} faculty`}
            icon={<CheckCircle2 className="w-5 h-5" />}
            iconBg="bg-amber-50 text-amber-600 border border-amber-100"
            onClick={() => setSelectedGradeModal('Grade B')}
            className={gradeFilter === 'Grade B' ? 'ring-2 ring-amber-500' : ''}
          />
          <StatCard
            label="Grade C Faculty"
            value={stats.gradeC}
            subtext={`${stats.pctC}% of ${stats.total} faculty`}
            icon={<Clock className="w-5 h-5" />}
            iconBg="bg-rose-50 text-rose-600 border border-rose-100"
            onClick={() => setSelectedGradeModal('Grade C')}
            className={gradeFilter === 'Grade C' ? 'ring-2 ring-rose-500' : ''}
          />
          <StatCard
            label="Pending Submissions"
            value={stats.totalPending}
            subtext={`${stats.notSubmitted} Not Submitted · ${stats.awaitingHod} Awaiting HOD`}
            icon={<Clock className="w-5 h-5" />}
            iconBg="bg-indigo-50 text-indigo-600 border border-indigo-100"
            onClick={() => setShowPendingModal(true)}
            className="cursor-pointer hover:ring-2 hover:ring-indigo-400"
          />
        </div>

        {/* Grade Distribution Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className={typography.h3}>Institutional Grade Distribution</h2>
              <p className="text-xs text-slate-500">
                Calculated using universal API {gradingConfig.version} policy (Max {gradingConfig.categoryMaxScores.total} pts)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Grade A: {stats.gradeA} ({stats.pctA}%)
              </span>
              <span className="flex items-center gap-1.5 text-amber-700">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Grade B: {stats.gradeB} ({stats.pctB}%)
              </span>
              <span className="flex items-center gap-1.5 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Grade C: {stats.gradeC} ({stats.pctC}%)
              </span>
            </div>
          </div>

          <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex border border-slate-200">
            {stats.total > 0 && (
              <>
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${(stats.gradeA / stats.total) * 100}%` }}
                  title={`Grade A: ${stats.gradeA} (${stats.pctA}%)`}
                />
                <div
                  className="bg-amber-500 h-full transition-all"
                  style={{ width: `${(stats.gradeB / stats.total) * 100}%` }}
                  title={`Grade B: ${stats.gradeB} (${stats.pctB}%)`}
                />
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${(stats.gradeC / stats.total) * 100}%` }}
                  title={`Grade C: ${stats.gradeC} (${stats.pctC}%)`}
                />
              </>
            )}
          </div>
        </div>

        {activeTab === 'DEPARTMENTS' ? (
          /* Department-wise Grade A / B / C Comparison Table */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('ALL')}
                  icon={<ArrowLeft className="w-4 h-4 text-slate-700" />}
                  className="bg-white border-slate-300 hover:bg-slate-100 font-semibold shadow-2xs"
                >
                  <span>Back to Overview</span>
                </Button>
                <div>
                  <h2 className={typography.h3}>Department-Wise Grade Distribution</h2>
                  <p className="text-xs text-slate-500">Click any department to view its faculty records</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-500">{departmentStats.length} Departments</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className={tableTokens.th}>Department</th>
                    <th className={`${tableTokens.th} text-center`}>Total Faculty</th>
                    <th className={`${tableTokens.th} text-center text-emerald-700`}>Grade A</th>
                    <th className={`${tableTokens.th} text-center text-amber-700`}>Grade B</th>
                    <th className={`${tableTokens.th} text-center text-rose-700`}>Grade C</th>
                    <th className={`${tableTokens.th} text-center`}>Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departmentStats.map((d) => (
                    <tr
                      key={d.department}
                      onClick={() => {
                        setSelectedDept(d.department);
                        setActiveTab('ALL');
                      }}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className={`${tableTokens.td} font-semibold text-slate-800 flex items-center gap-2`}>
                        <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                        {d.department}
                      </td>
                      <td className={`${tableTokens.td} text-center font-bold text-slate-700`}>{d.total}</td>
                      <td className={`${tableTokens.td} text-center font-bold text-emerald-700`}>{d.gradeA}</td>
                      <td className={`${tableTokens.td} text-center font-bold text-amber-700`}>{d.gradeB}</td>
                      <td className={`${tableTokens.td} text-center font-bold text-rose-700`}>{d.gradeC}</td>
                      <td className={`${tableTokens.td} text-center font-semibold text-slate-700`}>{d.avgScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Consolidated Faculty-Wise Appraisal Table + Filters */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Departments ({departments.length})</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                {selectedDept !== 'ALL' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedDept('ALL')}
                    icon={<ArrowLeft className="w-3.5 h-3.5" />}
                    className="bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 font-semibold"
                    title="Clear department filter"
                  >
                    <span>Back to All Depts</span>
                  </Button>
                )}

                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value as 'ALL' | GradeType)}
                  className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ALL">All Grades</option>
                  <option value="Grade A">Grade A</option>
                  <option value="Grade B">Grade B</option>
                  <option value="Grade C">Grade C</option>
                </select>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search faculty, Emp ID, department..."
                  className="w-full text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className={tableTokens.th}>Faculty</th>
                    <th className={tableTokens.th}>Department</th>
                    <th className={tableTokens.th}>Designation</th>
                    <th className={`${tableTokens.th} text-center`}>Self Score</th>
                    <th className={`${tableTokens.th} text-center`}>HOD Score</th>
                    <th className={`${tableTokens.th} text-center`}>Verification Committee Score</th>
                    <th className={`${tableTokens.th} text-center`}>Grade</th>
                    <th className={`${tableTokens.th} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                        No faculty appraisal records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map(({ record, evalRes }) => {
                      const hasSelf = record.status !== 'DRAFT' || evalRes.selfScoreTotal > 0;
                      const hasHod =
                        record.status === 'HOD_APPROVED' ||
                        record.status === 'HOI_APPROVED' ||
                        record.status === 'LOCKED' ||
                        Boolean(record.customFields?.hodEvaluatedAt);
                      const hasVc =
                        record.status === 'HOI_APPROVED' ||
                        record.status === 'LOCKED' ||
                        record.vcScoreTotal !== undefined ||
                        record.customFields?.vcScoreTotal !== undefined ||
                        record.customFields?.verificationStatus === 'VERIFIED';
                      const vcScoreVal =
                        record.vcScoreTotal ??
                        record.customFields?.vcScoreTotal ??
                        record.hoiScoreTotal;

                      return (
                        <tr key={record.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className={tableTokens.td}>
                            <div className="font-semibold text-slate-800">{record.facultyName}</div>
                            <div className="text-[11px] text-slate-500">{record.empId}</div>
                          </td>
                          <td className={`${tableTokens.td} text-slate-700`}>{record.department}</td>
                          <td className={`${tableTokens.td} text-slate-600`}>{record.designation}</td>
                          <td className={`${tableTokens.td} text-center font-semibold text-slate-800`}>
                            {hasSelf ? (
                              <span>{evalRes.selfScoreTotal}</span>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Not Submitted</span>
                            )}
                          </td>
                          <td className={`${tableTokens.td} text-center font-semibold text-blue-700`}>
                            {hasHod ? (
                              <span>{evalRes.hodScoreTotal}</span>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Pending HOD</span>
                            )}
                          </td>
                          <td className={`${tableTokens.td} text-center font-semibold text-teal-700`}>
                            {hasVc && vcScoreVal !== undefined ? (
                              <span>{vcScoreVal}</span>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Pending VC</span>
                            )}
                          </td>
                          <td className={`${tableTokens.td} text-center`}>
                            <GradeBadge grade={evalRes.grade} />
                          </td>
                          <td className={`${tableTokens.td} text-right`}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setViewFullModalRecord(record)}
                              className="gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View Details
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Grade Breakdown Modal */}
      {selectedGradeModal && (
        <GradeDetailModal
          grade={selectedGradeModal}
          appraisals={deptScopedRecords.map(({ record }) => record)}
          gradingConfig={gradingConfig}
          onClose={() => setSelectedGradeModal(null)}
        />
      )}

      {/* Full Appraisal Read-Only View */}
      {viewFullModalRecord && (
        <FullAppraisalModal
          record={viewFullModalRecord}
          onClose={() => setViewFullModalRecord(null)}
        />
      )}

      {/* Pending Submissions Detailed Modal */}
      {showPendingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className={typography.h3}>Pending Faculty Submissions ({stats.totalPending})</h3>
                <p className="text-xs text-slate-500">
                  {stats.notSubmitted} Not Submitted (Draft) &bull; {stats.awaitingHod} Submitted (Awaiting HOD Review)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPendingModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-2.5 border-b border-slate-200 flex items-center gap-2 flex-wrap bg-white">
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-none"
              >
                <option value="ALL">All Departments ({departments.length})</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select
                value={pendingStatusFilter}
                onChange={(e) => setPendingStatusFilter(e.target.value as any)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-none"
              >
                <option value="ALL">All Pending (Draft + Submitted)</option>
                <option value="DRAFT">Not Submitted (Draft)</option>
                <option value="SUBMITTED">Awaiting HOD (Submitted)</option>
              </select>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Faculty</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Department</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Designation</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deptScopedRecords
                    .filter(({ record }) => {
                      if (pendingStatusFilter === 'ALL') {
                        return record.status === 'DRAFT' || record.status === 'SUBMITTED';
                      }
                      return record.status === pendingStatusFilter;
                    })
                    .map(({ record }) => (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {record.facultyName} <span className="text-slate-400 font-mono">({record.empId})</span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{record.department}</td>
                        <td className="px-4 py-2.5 text-slate-600">{record.designation}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={record.status} size="sm" />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setShowPendingModal(false)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
