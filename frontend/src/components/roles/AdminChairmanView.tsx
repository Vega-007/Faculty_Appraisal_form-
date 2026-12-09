'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  AppraisalRecord,
  MonthlyWindow,
  AuditLog,
  CAMPUS_HIERARCHY,
  SchemaCriterion,
  GradeType,
  GradingConfig,
} from '@/types/appraisal';
import { DEFAULT_SCHEMA_CRITERIA, MOCK_USERS } from '@/lib/initialData';
import { DEFAULT_GRADING_CONFIG, evaluateAppraisal } from '@/lib/scoring';
import { FullAppraisalModal } from '@/components/FullAppraisalModal';
import { GradeDetailModal } from '@/components/GradeDetailModal';
import { generateAppraisalPDF } from '@/lib/pdfExport';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { GradeBadge } from '@/components/ui/GradeBadge';
import { typography, tableTokens } from '@/lib/design-tokens';
import {
  CheckCircle2,
  Search,
  Eye,
  X,
  Award,
  Building2,
  FileSpreadsheet,
  Grid,
  Sliders,
  RotateCcw,
  Printer,
  PanelLeftClose,
  PanelLeft,
  SlidersHorizontal,
  School,
  Users,
  BookOpen,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ArrowLeft,
  GripVertical,
  ChevronRight,
  Clock,
} from 'lucide-react';

import * as XLSX from 'xlsx';

interface AdminChairmanViewProps {
  appraisals?: AppraisalRecord[];
  monthlyWindows?: MonthlyWindow[];
  auditLogs?: AuditLog[];
  onToggleWindow?: (monthYear: string) => void;
  onUpdateAppraisal?: (updated: AppraisalRecord) => void;
  onRefreshData?: () => Promise<boolean>;
  gradingConfig?: GradingConfig;
  onUpdateGradingConfig?: (config: GradingConfig) => Promise<any>;
  activeMonth?: string;
}

export const AdminChairmanView: React.FC<AdminChairmanViewProps> = ({
  appraisals = [],
  monthlyWindows = [],
  auditLogs = [],
  onToggleWindow,
  onUpdateAppraisal,
  onRefreshData,
  gradingConfig = DEFAULT_GRADING_CONFIG,
  onUpdateGradingConfig,
  activeMonth = 'January 2026',
}) => {
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (onRefreshData) {
        const ok = await onRefreshData();
        if (ok) triggerToast('Refreshed institutional database records.');
        else triggerToast('Failed to refresh data.', 'error');
      } else {
        triggerToast('Refreshed dashboard data.');
      }
    } catch (err) {
      triggerToast('Refresh failed.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  /* ── 1. Active View Mode: TABLE or SCHEMA_MANAGER ── */
  const [viewMode, setViewMode] = useState<'TABLE' | 'SCHEMA_MANAGER'>('TABLE');

  /* ── 2. Filter Sidebar Toggle State ── */
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);

  /* ── 2b. Sidebar Resize State ── */
  const [sidebarWidth, setSidebarWidth] = useState<number>(300);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartX = useRef<number>(0);
  const dragStartWidth = useRef<number>(300);

  const startDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragStartX.current = e.clientX;
    dragStartWidth.current = sidebarWidth;
    setIsDragging(true);

    const onMouseMove = (me: MouseEvent) => {
      const delta = me.clientX - dragStartX.current;
      const newWidth = Math.min(480, Math.max(240, dragStartWidth.current + delta));
      setSidebarWidth(newWidth);
    };

    const onMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, [sidebarWidth]);

  /* ── 3. PRIMARY & SECONDARY FILTER STATES ── */
  const [selectedCampus, setSelectedCampus] = useState<string>('ALL');
  const [selectedInstitution, setSelectedInstitution] = useState<string>('ALL');
  const [selectedSchool, setSelectedSchool] = useState<string>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');

  /* ── 3b. Tree Navigator Expand/Collapse State ── */
  const [expandedCampuses, setExpandedCampuses] = useState<Set<string>>(new Set());
  const [expandedInstitutions, setExpandedInstitutions] = useState<Set<string>>(new Set());
  const [expandedSchools, setExpandedSchools] = useState<Set<string>>(new Set());
  const [selectionLevel, setSelectionLevel] = useState<'ALL' | 'CAMPUS' | 'INSTITUTION' | 'SCHOOL' | 'DEPARTMENT'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [selectedGrade, setSelectedGrade] = useState('ALL');
  const [selectedGradeModal, setSelectedGradeModal] = useState<GradeType | null>(null);
  const [selectedWindow, setSelectedWindow] = useState(activeMonth || 'January 2026');

  // Numeric Threshold Sliders
  const [minTotalScore, setMinTotalScore] = useState<number>(0);
  const [minCat1Score, setMinCat1Score] = useState<number>(0);
  const [minCat2Score, setMinCat2Score] = useState<number>(0);
  const [minCat3Score, setMinCat3Score] = useState<number>(0);

  // Small Field Checkbox Filters
  const [minSciPapers, setMinSciPapers] = useState<number>(0);
  const [filterQ1Only, setFilterQ1Only] = useState<boolean>(false);
  const [filterPatentsOnly, setFilterPatentsOnly] = useState<boolean>(false);
  const [filterGrantsOnly, setFilterGrantsOnly] = useState<boolean>(false);

  /* ── 4. Table Selection Checkboxes for Excel Download ── */
  const [selectedAppraisalIds, setSelectedAppraisalIds] = useState<Set<string>>(new Set());

  /* ── 5. Table Pagination & Sorting ── */
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortField, setSortField] = useState<'name' | 'score' | 'grade' | 'dept' | 'status'>('score');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

  /* ── 6. Modal States ── */
  const [viewRecord, setViewRecord] = useState<AppraisalRecord | null>(null);
  const [isAutoPrintFullForm, setIsAutoPrintFullForm] = useState<boolean>(false);
  const [showAddCriteriaModal, setShowAddCriteriaModal] = useState<boolean>(false);

  /* ── 7. Schema Manager & Universal Grading Config State ── */
  const [schemaCriteria, setSchemaCriteria] = useState<SchemaCriterion[]>(
    gradingConfig.criteria && gradingConfig.criteria.length > 0 ? gradingConfig.criteria : (DEFAULT_SCHEMA_CRITERIA || [])
  );
  const [draftGradingConfig, setDraftGradingConfig] = useState<GradingConfig>(gradingConfig);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);

  React.useEffect(() => {
    setDraftGradingConfig(gradingConfig);
    if (gradingConfig.criteria && gradingConfig.criteria.length > 0) {
      setSchemaCriteria(gradingConfig.criteria);
    }
  }, [gradingConfig]);
  const [newCriteriaLabel, setNewCriteriaLabel] = useState('');
  const [newCriteriaCategory, setNewCriteriaCategory] = useState<'cat1' | 'cat2' | 'cat3'>('cat1');
  const [newCriteriaMaxScore, setNewCriteriaMaxScore] = useState<number>(10);
  const [newCriteriaDesc, setNewCriteriaDesc] = useState('');
  const [newCriteriaMandatory, setNewCriteriaMandatory] = useState<boolean>(false);
  const [draggedItemIdx, setDraggedItemIdx] = useState<number | null>(null);
  const [isRowDraggable, setIsRowDraggable] = useState<number | null>(null);
  const [showStatusPopover, setShowStatusPopover] = useState<boolean>(false);
  const [showPendingModal, setShowPendingModal] = useState<boolean>(false);
  const [pendingDeptFilter, setPendingDeptFilter] = useState<string>('ALL');
  const [pendingStatusFilter, setPendingStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED'>('ALL');

  const pendingSubmissionsData = useMemo(() => {
    const seen = new Set<string>();
    const list: AppraisalRecord[] = [];
    for (const a of appraisals) {
      if (!a) continue;
      const key = a.empId || a.id;
      if (seen.has(key)) continue;
      seen.add(key);
      if (a.status === 'DRAFT' || a.status === 'SUBMITTED') {
        list.push(a);
      }
    }
    const notSubmitted = list.filter((a) => a.status === 'DRAFT').length;
    const awaitingHod = list.filter((a) => a.status === 'SUBMITTED').length;
    const depts = Array.from(new Set(list.map((a) => a.department).filter(Boolean))).sort();
    return { list, notSubmitted, awaitingHod, total: list.length, depts };
  }, [appraisals]);

  const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  /* ── Helper: get departments under a school within an institution ── */
  const getDeptsForSchool = useCallback((instName: string, schoolName: string): string[] => {
    if (!Array.isArray(CAMPUS_HIERARCHY)) return [];
    for (const c of CAMPUS_HIERARCHY) {
      if (!c || !Array.isArray(c.institutions)) continue;
      const inst = c.institutions.find((i) => i && i.name === instName);
      if (!inst || !Array.isArray(inst.schools)) continue;
      const school = inst.schools.find((s) => s && s.name === schoolName);
      return Array.isArray(school?.departments) ? school.departments : [];
    }
    return [];
  }, []);

  /* ── MASTER EXHAUSTIVE REAL-TIME FILTER ENGINE ── */
  // Deduplicate per empId within active window so no faculty is ever counted twice
  const safeAppraisalsList = useMemo(() => {
    const raw = Array.isArray(appraisals) ? appraisals : [];
    const windowFiltered =
      selectedWindow === 'ALL' ? raw : raw.filter((a) => a && a.monthYear === selectedWindow);
    const dedupMap = new Map<string, AppraisalRecord>();
    windowFiltered.forEach((a) => {
      if (!a || !a.empId) return;
      const existing = dedupMap.get(a.empId);
      if (!existing || (a.updatedAt || '') > (existing.updatedAt || '')) {
        dedupMap.set(a.empId, a);
      }
    });
    return Array.from(dedupMap.values());
  }, [appraisals, selectedWindow]);

  const scopeAppraisalsList = useMemo(() => {
    return safeAppraisalsList.filter((a) => {
      if (!a) return false;
      const aCampus = a.campus || '';
      const aInst = a.institution || '';
      const aDept = a.department || '';

      const matchesCampus =
        selectedCampus === 'ALL' ||
        (selectedCampus === 'SRM Ramapuram Campus' && (!aCampus || aCampus.includes('Ramapuram'))) ||
        (selectedCampus === 'SRM Trichy Campus' && aCampus && aCampus.includes('Trichy')) ||
        (selectedCampus !== 'SRM Ramapuram Campus' && selectedCampus !== 'SRM Trichy Campus' && aCampus === selectedCampus);

      const matchesInst =
        selectedInstitution === 'ALL' ||
        !aInst ||
        aInst === selectedInstitution ||
        (selectedInstitution.includes('Easwari') && aInst.includes('Easwari')) ||
        (selectedInstitution.includes('Dental') && aInst.includes('Dental')) ||
        (selectedInstitution.includes('Prime') && aInst.includes('Prime')) ||
        (selectedInstitution.includes('Science & Humanities') && (aInst.includes('Humanities') || aInst.includes('S&H'))) ||
        (selectedInstitution.includes('SRMIST') && (aInst === 'SRM IST' || aInst.includes('SRMIST')));

      const schoolDepts = selectedSchool !== 'ALL' ? getDeptsForSchool(selectedInstitution, selectedSchool) : [];
      const matchesSchool =
        selectedSchool === 'ALL' ||
        schoolDepts.some((d) => d.trim().toLowerCase() === aDept.trim().toLowerCase());

      const matchesDept =
        selectedDept === 'ALL' ||
        aDept.trim().toLowerCase() === selectedDept.trim().toLowerCase();

      return matchesCampus && matchesInst && matchesSchool && matchesDept;
    });
  }, [safeAppraisalsList, selectedCampus, selectedInstitution, selectedSchool, selectedDept, getDeptsForSchool]);

  const filteredAppraisals = useMemo(() => {
    return safeAppraisalsList.filter((a) => {
      if (!a) return false;

      // 1. Campus & Institution & School & Department
      const aCampus = a.campus || '';
      const aInst = a.institution || '';
      const aDept = a.department || '';

      const matchesCampus =
        selectedCampus === 'ALL' ||
        (selectedCampus === 'SRM Ramapuram Campus' && (!aCampus || aCampus.includes('Ramapuram'))) ||
        (selectedCampus === 'SRM Trichy Campus' && aCampus && aCampus.includes('Trichy')) ||
        (selectedCampus !== 'SRM Ramapuram Campus' && selectedCampus !== 'SRM Trichy Campus' && aCampus === selectedCampus);

      const matchesInst =
        selectedInstitution === 'ALL' ||
        !aInst ||
        aInst === selectedInstitution ||
        (selectedInstitution.includes('Easwari') && aInst.includes('Easwari')) ||
        (selectedInstitution.includes('Dental') && aInst.includes('Dental')) ||
        (selectedInstitution.includes('Prime') && aInst.includes('Prime')) ||
        (selectedInstitution.includes('Science & Humanities') && (aInst.includes('Humanities') || aInst.includes('S&H'))) ||
        (selectedInstitution.includes('SRMIST') && (aInst === 'SRM IST' || aInst.includes('SRMIST')));

      const schoolDepts = selectedSchool !== 'ALL' ? getDeptsForSchool(selectedInstitution, selectedSchool) : [];
      const matchesSchool =
        selectedSchool === 'ALL' ||
        schoolDepts.some((d) => d.trim().toLowerCase() === aDept.trim().toLowerCase());

      const matchesDept =
        selectedDept === 'ALL' ||
        aDept.trim().toLowerCase() === selectedDept.trim().toLowerCase();

      // 2. Search Query
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        searchTerm === '' ||
        (a.facultyName && a.facultyName.toLowerCase().includes(q)) ||
        (a.empId && a.empId.toLowerCase().includes(q)) ||
        (a.designation && a.designation.toLowerCase().includes(q)) ||
        (a.department && a.department.toLowerCase().includes(q));

      // 3. Status & Authoritative Grade & Window
      const evalRes = evaluateAppraisal(a, gradingConfig);
      const matchesStatus = selectedStatus.length === 0 || selectedStatus.includes(a.status);
      const matchesGrade = selectedGrade === 'ALL' || evalRes.grade === selectedGrade;
      const matchesWindow = selectedWindow === 'ALL' || a.monthYear === selectedWindow;

      // 4. Score Thresholds
      const scoreTotal = evalRes.effectiveScore;
      const c1Score = a.status === 'HOD_APPROVED' || a.status === 'HOI_APPROVED' ? evalRes.cat1Hod : evalRes.cat1Self;
      const c2Score = a.status === 'HOD_APPROVED' || a.status === 'HOI_APPROVED' ? evalRes.cat2Hod : evalRes.cat2Self;
      const c3Score = a.status === 'HOD_APPROVED' || a.status === 'HOI_APPROVED' ? evalRes.cat3Hod : evalRes.cat3Self;

      const matchesScore =
        scoreTotal >= minTotalScore &&
        c1Score >= minCat1Score &&
        c2Score >= minCat2Score &&
        c3Score >= minCat3Score;

      // 5. Small Field Specific Filters
      const journalsList = Array.isArray(a.cat3?.journals) ? a.cat3.journals : [];
      const patentsList = Array.isArray(a.cat3?.patents) ? a.cat3.patents : [];
      const fundedProjectsList = Array.isArray(a.cat3?.fundedProjects) ? a.cat3.fundedProjects : [];

      const matchesSci = journalsList.length >= minSciPapers;
      const matchesQ1 = !filterQ1Only || journalsList.some((j) => j && j.quartile === 'Q1');
      const matchesPatents = !filterPatentsOnly || patentsList.length > 0;
      const matchesGrants = !filterGrantsOnly || fundedProjectsList.length > 0;

      return (
        matchesCampus &&
        matchesInst &&
        matchesSchool &&
        matchesDept &&
        matchesSearch &&
        matchesStatus &&
        matchesGrade &&
        matchesWindow &&
        matchesScore &&
        matchesSci &&
        matchesQ1 &&
        matchesPatents &&
        matchesGrants
      );
    });
  }, [
    safeAppraisalsList,
    selectedCampus,
    selectedInstitution,
    selectedSchool,
    selectedDept,
    searchTerm,
    selectedStatus,
    selectedGrade,
    selectedWindow,
    minTotalScore,
    minCat1Score,
    minCat2Score,
    minCat3Score,
    minSciPapers,
    filterQ1Only,
    filterPatentsOnly,
    filterGrantsOnly,
    getDeptsForSchool,
  ]);

  /* ── Sorted & Paginated Records ── */
  const sortedAppraisals = useMemo(() => {
    return [...filteredAppraisals].sort((a, b) => {
      const evalA = evaluateAppraisal(a, gradingConfig);
      const evalB = evaluateAppraisal(b, gradingConfig);
      let valA: any = a?.facultyName || '';
      let valB: any = b?.facultyName || '';
      if (sortField === 'score') {
        valA = evalA.effectiveScore;
        valB = evalB.effectiveScore;
      } else if (sortField === 'grade') {
        valA = evalA.grade;
        valB = evalB.grade;
      } else if (sortField === 'dept') {
        valA = a?.department || '';
        valB = b?.department || '';
      } else if (sortField === 'status') {
        valA = a?.status || '';
        valB = b?.status || '';
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredAppraisals, sortField, sortOrder, gradingConfig]);

  const totalRecordsCount = sortedAppraisals.length;
  const effectivePageSize = pageSize === 0 ? Math.max(totalRecordsCount, 1) : pageSize;
  const totalPages = Math.ceil(totalRecordsCount / effectivePageSize) || 1;

  const paginatedAppraisals = useMemo(() => {
    if (pageSize === 0) return sortedAppraisals;
    const startIndex = (currentPage - 1) * pageSize;
    return sortedAppraisals.slice(startIndex, startIndex + pageSize);
  }, [sortedAppraisals, currentPage, pageSize]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedCampus,
    selectedInstitution,
    selectedDept,
    searchTerm,
    selectedStatus,
    selectedGrade,
    selectedWindow,
    minTotalScore,
    minCat1Score,
    minCat2Score,
    minCat3Score,
    minSciPapers,
    filterQ1Only,
    filterPatentsOnly,
    filterGrantsOnly,
    pageSize,
  ]);

  /* ── Reset All Filters Helper ── */
  const handleResetFilters = () => {
    setSelectedCampus('ALL');
    setSelectedInstitution('ALL');
    setSelectedSchool('ALL');
    setSelectedDept('ALL');
    setSelectionLevel('ALL');
    setSearchTerm('');
    setSelectedStatus([]);
    setSelectedGrade('ALL');
    setSelectedWindow('ALL');
    setMinTotalScore(0);
    setMinCat1Score(0);
    setMinCat2Score(0);
    setMinCat3Score(0);
    setMinSciPapers(0);
    setFilterQ1Only(false);
    setFilterPatentsOnly(false);
    setFilterGrantsOnly(false);
    setSelectedAppraisalIds(new Set());
    setExpandedCampuses(new Set(['SRM Ramapuram Campus']));
    setExpandedInstitutions(new Set(['SRM Institute of Science & Technology (SRMIST)']));
    setExpandedSchools(new Set());
    triggerToast('All scope filters & navigation tree reset.');
  };

  /* ── Tree Navigator Helpers ── */
  const handleToggleCampusExpand = (campusName: string) => {
    setExpandedCampuses((prev) => {
      const next = new Set(prev);
      if (next.has(campusName)) next.delete(campusName);
      else next.add(campusName);
      return next;
    });
  };

  const handleToggleInstExpand = (instName: string) => {
    setExpandedInstitutions((prev) => {
      const next = new Set(prev);
      if (next.has(instName)) next.delete(instName);
      else next.add(instName);
      return next;
    });
  };

  const handleToggleSchoolExpand = (schoolKey: string) => {
    setExpandedSchools((prev) => {
      const next = new Set(prev);
      if (next.has(schoolKey)) next.delete(schoolKey);
      else next.add(schoolKey);
      return next;
    });
  };

  const handleSelectCampus = (campusName: string) => {
    setSelectedCampus(campusName);
    setSelectedInstitution('ALL');
    setSelectedSchool('ALL');
    setSelectedDept('ALL');
    setSelectionLevel('CAMPUS');
    setExpandedCampuses((prev) => new Set(Array.from(prev).concat(campusName)));
  };

  const handleSelectAllCampuses = () => {
    setSelectedCampus('ALL');
    setSelectedInstitution('ALL');
    setSelectedSchool('ALL');
    setSelectedDept('ALL');
    setSelectionLevel('ALL');
  };

  const handleSelectInstitution = (campusName: string, instName: string) => {
    setSelectedCampus(campusName);
    setSelectedInstitution(instName);
    setSelectedSchool('ALL');
    setSelectedDept('ALL');
    setSelectionLevel('INSTITUTION');
    setExpandedInstitutions((prev) => new Set(Array.from(prev).concat(instName)));
  };

  const handleSelectSchool = (campusName: string, instName: string, schoolName: string) => {
    setSelectedCampus(campusName);
    setSelectedInstitution(instName);
    setSelectedSchool(schoolName);
    setSelectedDept('ALL');
    setSelectionLevel('SCHOOL');
    const schoolKey = `${instName}::${schoolName}`;
    setExpandedSchools((prev) => new Set(Array.from(prev).concat(schoolKey)));
  };

  const handleSelectDepartment = (campusName: string, instName: string, schoolName: string, deptName: string) => {
    setSelectedCampus(campusName);
    setSelectedInstitution(instName);
    setSelectedSchool(schoolName);
    setSelectedDept(deptName);
    setSelectionLevel('DEPARTMENT');
  };

  /* ── Checkbox Selection Handlers ── */
  const handleToggleSelectRow = (id: string) => {
    const next = new Set(selectedAppraisalIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedAppraisalIds(next);
  };

  const handleToggleSelectAllPage = () => {
    const currentPageIds = (paginatedAppraisals || []).map((a) => a.id);
    const allSelected = currentPageIds.every((id) => selectedAppraisalIds.has(id));

    const next = new Set(selectedAppraisalIds);
    if (allSelected) {
      currentPageIds.forEach((id) => next.delete(id));
    } else {
      currentPageIds.forEach((id) => next.add(id));
    }
    setSelectedAppraisalIds(next);
  };

  /* ── Executive Metrics Engine (Authoritative Universal Grading) ── */
  const executiveMetrics = useMemo(() => {
    let totalScoreSum = 0;
    let gradeACount = 0;
    let gradeBCount = 0;
    let gradeCCount = 0;

    (filteredAppraisals || []).forEach((a) => {
      if (!a) return;
      const evalRes = evaluateAppraisal(a, gradingConfig);
      totalScoreSum += evalRes.effectiveScore;
      if (evalRes.grade === 'Grade A') gradeACount += 1;
      else if (evalRes.grade === 'Grade B') gradeBCount += 1;
      else gradeCCount += 1;
    });

    const totalCount = filteredAppraisals.length;
    const avgScore = totalCount > 0 ? Number((totalScoreSum / totalCount).toFixed(1)) : 0;
    const gradeAPct = totalCount > 0 ? Number(((gradeACount / totalCount) * 100).toFixed(1)) : 0;
    const gradeBPct = totalCount > 0 ? Number(((gradeBCount / totalCount) * 100).toFixed(1)) : 0;
    const gradeCPct = totalCount > 0 ? Number(((gradeCCount / totalCount) * 100).toFixed(1)) : 0;

    return {
      totalCount,
      avgScore,
      gradeACount,
      gradeBCount,
      gradeCCount,
      gradeAPct,
      gradeBPct,
      gradeCPct,
    };
  }, [filteredAppraisals, gradingConfig]);

  /* ── Department-Wise Grade Distribution & Comparison Engine ── */
  const scopeDepartmentsList = useMemo(() => {
    const depts = new Set<string>();
    (scopeAppraisalsList || []).forEach((a) => {
      if (a?.department) depts.add(a.department);
    });
    return ['ALL', ...Array.from(depts).sort()];
  }, [scopeAppraisalsList]);

  const departmentComparisonRows = useMemo(() => {
    const map = new Map<string, AppraisalRecord[]>();
    (scopeAppraisalsList || []).forEach((a) => {
      if (!a?.department) return;
      const key = `${a.institution || 'SRMIST'}::${a.department}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    });

    return Array.from(map.entries())
      .map(([key, recs]) => {
        const [institution, department] = key.split('::');
        let gradeA = 0;
        let gradeB = 0;
        let gradeC = 0;
        let submitted = 0;
        let hodApproved = 0;
        let hoiApproved = 0;
        let draft = 0;

        recs.forEach((r) => {
          const g = evaluateAppraisal(r, gradingConfig).grade;
          if (g === 'Grade A') gradeA += 1;
          else if (g === 'Grade B') gradeB += 1;
          else gradeC += 1;
          if (r.status === 'SUBMITTED') submitted += 1;
          else if (r.status === 'HOD_APPROVED') hodApproved += 1;
          else if (r.status === 'HOI_APPROVED') hoiApproved += 1;
          else draft += 1;
        });

        const hodUser = MOCK_USERS.find(
          (u) =>
            u.role === 'HOD' &&
            u.department === department &&
            (!u.institution || !institution || institution.includes('SRMIST') ? u.institution?.includes('SRMIST') : u.institution === institution)
        );
        const hodName =
          hodUser?.name ||
          recs.find((r) => r.generalDetails?.reportingHodName)?.generalDetails?.reportingHodName ||
          '—';
        const total = recs.length || 1;
        return {
          key,
          institution,
          department,
          hodName,
          total: recs.length,
          gradeA,
          gradeB,
          gradeC,
          gradeAPct: Number(((gradeA / total) * 100).toFixed(1)),
          gradeBPct: Number(((gradeB / total) * 100).toFixed(1)),
          gradeCPct: Number(((gradeC / total) * 100).toFixed(1)),
          submitted,
          hodApproved,
          hoiApproved,
          draft,
        };
      })
      .sort((a, b) => a.department.localeCompare(b.department));
  }, [scopeAppraisalsList, gradingConfig]);

  /* ── All Campus Aggregated Statistics Engine ── */
  const campusCollegeMetrics = useMemo(() => {
    const calcMetrics = (subset: AppraisalRecord[]) => {
      let totalCount = subset.length;
      let gradeACount = 0;
      let gradeBCount = 0;
      let gradeCCount = 0;

      (subset || []).forEach((a) => {
        if (!a) return;
        const g = evaluateAppraisal(a, gradingConfig).grade;
        if (g === 'Grade A') gradeACount += 1;
        else if (g === 'Grade B') gradeBCount += 1;
        else gradeCCount += 1;
      });

      const gradeAPct = totalCount > 0 ? Number(((gradeACount / totalCount) * 100).toFixed(1)) : 0;
      const gradeBPct = totalCount > 0 ? Number(((gradeBCount / totalCount) * 100).toFixed(1)) : 0;
      const gradeCPct = totalCount > 0 ? Number(((gradeCCount / totalCount) * 100).toFixed(1)) : 0;

      return { totalCount, gradeACount, gradeBCount, gradeCCount, gradeAPct, gradeBPct, gradeCPct };
    };

    const ramapuramList = safeAppraisalsList.filter((a) => a && (a.campus?.includes('Ramapuram') || !a.campus));
    const trichyList = safeAppraisalsList.filter((a) => a && a.campus?.includes('Trichy'));

    // Ramapuram colleges
    const srmistList = ramapuramList.filter((a) => a && (a.institution?.includes('SRMIST') || a.institution?.includes('SRM Institute') || a.institution?.includes('SRM IST')));
    const easwariList = ramapuramList.filter((a) => a && (a.institution?.includes('Easwari') || a.institution?.includes('EEC')));
    const dentalList = ramapuramList.filter((a) => a && (a.institution?.includes('Dental') || a.institution?.includes('SRMDC')));

    // SRMIST Schools breakdown
    const etDepts = new Set([
      'Computer Science & Engineering (CSE)',
      'Artificial Intelligence (AI)',
      'Electronics & Communication Engineering (ECE)',
      'Electrical & Electronics Engineering (EEE)',
      'Information Technology (IT)',
      'Biomedical Engineering (BME)',
      'Civil Engineering',
      'Mechanical Engineering',
    ]);

    const flabsDepts = new Set([
      'COMMERCE',
      'Commerce - PA, ISM, IAF& SF',
      'BCA',
      'Commerce (A&F)',
      'Commerce (Batch II)',
      'Data Science',
      'B.Sc Cyber Security',
      'B.Sc Computer Science',
      'B.Sc. (AI & ML)',
      'MCA',
      'Viscom',
      'Film Tech',
      'Fashion Designing',
      'JMC',
      'LCS (English)',
      'LCS (Tamil)',
      'LCS (Hindi)',
      'Biotechnology',
      'Psychology',
      'Mathematics',
      'Physics',
      'Chemistry',
      'Economics',
      'Computer Science & Applications',
      'English',
      'FLABS',
    ]);

    const srmistEtList = srmistList.filter((a) => a && etDepts.has(a.department));
    const srmistFlabsList = srmistList.filter((a) => a && flabsDepts.has(a.department));
    const srmistMgmtList = srmistList.filter((a) => a && a.department === 'Management Studies');
    const srmistBarchList = srmistList.filter((a) => a && (a.department === 'SEAD' || a.department?.includes('Arch')));

    // Trichy colleges
    const trichyEnggList = trichyList.filter((a) => a && a.institution?.includes('Engineering'));
    const trichyMedList = trichyList.filter((a) => a && a.institution?.includes('Medical'));

    return {
      overall: calcMetrics(safeAppraisalsList),
      ramapuram: {
        total: calcMetrics(ramapuramList),
        srmist: calcMetrics(srmistList),
        srmistSchools: {
          et: calcMetrics(srmistEtList),
          flabs: calcMetrics(srmistFlabsList),
          management: calcMetrics(srmistMgmtList),
          barch: calcMetrics(srmistBarchList),
        },
        easwari: calcMetrics(easwariList),
        dental: calcMetrics(dentalList),
      },
      trichy: {
        total: calcMetrics(trichyList),
        trichyEngg: calcMetrics(trichyEnggList),
        trichyMed: calcMetrics(trichyMedList),
      },
    };
  }, [safeAppraisalsList]);

  /* ── EXCEL EXPORT ENGINE ── */
  const handleExportExcel = (onlySelected: boolean = false) => {
    const targetRecords = onlySelected
      ? filteredAppraisals.filter((a) => selectedAppraisalIds.has(a.id))
      : filteredAppraisals;

    if (targetRecords.length === 0) {
      triggerToast(onlySelected ? 'Please select at least one faculty row using the checkboxes.' : 'No faculty records match your filters.', 'error');
      return;
    }

    const masterRows = targetRecords.map((a) => {
      const evalRes = evaluateAppraisal(a, gradingConfig);
      return {
        'Employee ID': a.empId,
        'Faculty Name': a.facultyName,
        'Department': a.department,
        'Designation': a.designation,
        'Institution': a.institution || 'SRMIST',
        'Campus': a.campus || 'SRM Ramapuram Campus',
        'Self Score Total': evalRes.selfScoreTotal,
        'HOD Verified Total': evalRes.hodScoreTotal,
        'Performance Grade': evalRes.grade,
        'Form Status': a.status,
        'Evaluation Window': a.monthYear,
      };
    });

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(masterRows);
    XLSX.utils.book_append_sheet(wb, ws1, 'Faculty Performance Master');

    const filename = onlySelected
      ? `Selected_${targetRecords.length}_Faculty_Performance.xlsx`
      : `Faculty_Performance_Master_${targetRecords.length}_Records.xlsx`;

    XLSX.writeFile(wb, filename);
    triggerToast(`Exported ${targetRecords.length} faculty profile(s) to Excel!`);
  };

  /* ── PDF EXPORT ENGINE ── */
  const handleExportPdf = () => {
    // If specific faculty checkboxes are ticked, open their complete full appraisal form and trigger PDF download/print
    const targetSelected = filteredAppraisals.filter((a) => selectedAppraisalIds.has(a.id));

    if (targetSelected.length > 0) {
      const selectedFaculty = targetSelected[0];
      triggerToast(`Opening Complete Appraisal Form for ${selectedFaculty.facultyName}...`);
      setIsAutoPrintFullForm(true);
      setViewRecord(selectedFaculty);
      return;
    }

    // Default fallback: If no checkboxes selected, print institutional summary sheet
    triggerToast('Preparing Institutional Summary PDF for printing...');
    setTimeout(() => {
      window.print();
    }, 300);
  };

  /* ── Schema CRUD Handlers ── */
  const handleUpdateMaxScore = (id: string, newMax: number) => {
    setSchemaCriteria((prev) =>
      (prev || []).map((c) => (c.id === id ? { ...c, maxScore: newMax } : c))
    );
    triggerToast(`Updated parameter maximum score.`);
  };

  const handleToggleLock = (id: string) => {
    setSchemaCriteria((prev) =>
      (prev || []).map((c) => (c.id === id ? { ...c, isLocked: !c.isLocked } : c))
    );
    triggerToast(`Toggled parameter lock state.`);
  };

  const handleAddCriteria = () => {
    if (!newCriteriaLabel.trim()) {
      triggerToast('Criteria name is required', 'error');
      return;
    }
    const newCriterion: SchemaCriterion = {
      id: `custom_${Date.now()}`,
      category: newCriteriaCategory,
      label: newCriteriaLabel,
      description: newCriteriaDesc,
      maxScore: newCriteriaMaxScore,
      isRequired: newCriteriaMandatory,
      isLocked: false,
      isCustom: true,
    };
    setSchemaCriteria((prev) => [...(prev || []), newCriterion]);
    triggerToast(`Added criteria field: ${newCriteriaLabel}`);

    // Reset state
    setNewCriteriaLabel('');
    setNewCriteriaCategory('cat1');
    setNewCriteriaMaxScore(10);
    setNewCriteriaDesc('');
    setNewCriteriaMandatory(false);
    setShowAddCriteriaModal(false);
  };

  const instNode = useMemo(() => {
    return (CAMPUS_HIERARCHY || [])
      .find((c) => c.campus === selectedCampus)
      ?.institutions.find((i) => i.name === selectedInstitution);
  }, [selectedCampus, selectedInstitution]);

  const hasSchools = useMemo(() => {
    return !!(instNode && Array.isArray(instNode.schools) && instNode.schools.length > 0);
  }, [instNode]);

  const showSchoolsList = useMemo(() => {
    if (instNode && instNode.name === 'SRM Institute of Science & Technology (SRMIST)') return false;
    return selectionLevel === 'INSTITUTION' && hasSchools;
  }, [selectionLevel, hasSchools, instNode]);

  const showDetailView = useMemo(() => {
    if (instNode && instNode.name === 'SRM Institute of Science & Technology (SRMIST)' && selectionLevel === 'INSTITUTION') return true;
    return (
      selectionLevel === 'SCHOOL' ||
      selectionLevel === 'DEPARTMENT' ||
      (selectionLevel === 'INSTITUTION' && !hasSchools)
    );
  }, [selectionLevel, hasSchools, instNode]);

  const scopeMetrics = useMemo(() => {
    let totalScoreSum = 0;
    let gradeACount = 0;
    let gradeBCount = 0;
    let gradeCCount = 0;

    (scopeAppraisalsList || []).forEach((a) => {
      if (!a) return;
      const evalRes = evaluateAppraisal(a, gradingConfig);
      totalScoreSum += evalRes.effectiveScore;
      if (evalRes.grade === 'Grade A') gradeACount += 1;
      else if (evalRes.grade === 'Grade B') gradeBCount += 1;
      else gradeCCount += 1;
    });

    const totalCount = scopeAppraisalsList.length;
    const avgScore = totalCount > 0 ? Number((totalScoreSum / totalCount).toFixed(1)) : 0;
    const gradeAPct = totalCount > 0 ? Number(((gradeACount / totalCount) * 100).toFixed(1)) : 0;
    const gradeBPct = totalCount > 0 ? Number(((gradeBCount / totalCount) * 100).toFixed(1)) : 0;
    const gradeCPct = totalCount > 0 ? Number(((gradeCCount / totalCount) * 100).toFixed(1)) : 0;

    return {
      totalCount,
      avgScore,
      gradeACount,
      gradeBCount,
      gradeCCount,
      gradeAPct,
      gradeBPct,
      gradeCPct,
    };
  }, [scopeAppraisalsList, gradingConfig]);

  return (
    <div className="relative flex bg-slate-50 text-slate-900 font-sans text-xs w-full">

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-5 z-[160] flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold border animate-in slide-in-from-top-2 duration-200 ${toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Mobile Backdrop Overlay for Scope Sidebar */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden animate-in fade-in duration-150"
        />
      )}

      {/* ── TREE NAVIGATOR SIDEBAR (Campus → College → Department) ── */}
      <aside
        style={isSidebarOpen ? { width: sidebarWidth, minWidth: sidebarWidth, maxWidth: sidebarWidth } : undefined}
        className={`bg-white border-r border-slate-200 shrink-0 flex flex-col shadow-2xs ${isSidebarOpen
            ? 'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:shadow-2xl max-lg:w-[300px] max-lg:max-w-[85vw] lg:relative lg:flex lg:min-h-full'
            : 'w-0 p-0 overflow-hidden border-0'
          }`}
      >

        {/* Sidebar Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
            <h3 className={typography.labelMicro}>
              Institutional Scope
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleResetFilters}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
              title="Reset to All Campuses scope"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md p-1 transition-colors cursor-pointer"
              title="Hide Scope Sidebar"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ── CLICKABLE INDEPENDENTLY SCROLLABLE TREE NAVIGATOR ── */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1 min-h-0">

          {/* Root: All Campuses node */}
          <button
            onClick={handleSelectAllCampuses}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${selectionLevel === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            title="Select All Campuses Overview"
          >
            <School className="w-4 h-4 shrink-0" />
            <span className="truncate flex-1">All Campuses</span>
            <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${selectionLevel === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}>
              {campusCollegeMetrics.overall.totalCount}
            </span>
          </button>

          {/* Campus nodes */}
          {(CAMPUS_HIERARCHY || []).map((campusNode) => {
            if (!campusNode) return null;
            const isCampusSelected = selectionLevel === 'CAMPUS' && selectedCampus === campusNode.campus;
            const isCampusExpanded = expandedCampuses.has(campusNode.campus);
            const isCampusActive = selectedCampus === campusNode.campus && selectionLevel !== 'ALL';

            return (
              <div key={campusNode.campus} className="space-y-1">

                {/* Campus Row */}
                <div className={`flex items-center gap-1 rounded-xl transition-all ${isCampusSelected
                    ? 'bg-blue-600 text-white shadow-xs'
                    : isCampusActive
                      ? 'bg-blue-50 border border-blue-200'
                      : 'hover:bg-slate-100/70'
                  }`}>
                  {/* Expand arrow */}
                  <button
                    onClick={(e) => { e.stopPropagation(); handleToggleCampusExpand(campusNode.campus); }}
                    className={`w-7 h-8 flex items-center justify-center shrink-0 transition-transform rounded-l-xl cursor-pointer ${isCampusSelected ? 'text-white/80 hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
                      }`}
                    title={`${isCampusExpanded ? 'Collapse' : 'Expand'} ${campusNode.campus}`}
                    aria-label={`${isCampusExpanded ? 'Collapse' : 'Expand'} ${campusNode.campus}`}
                  >
                    <span className={`inline-block transition-transform duration-150 text-xs font-bold leading-none ${isCampusExpanded ? 'rotate-90' : ''
                      }`}>›</span>
                  </button>

                  {/* Campus name */}
                  <button
                    onClick={() => handleSelectCampus(campusNode.campus)}
                    className={`flex-1 flex items-center gap-2 py-2 pr-2.5 text-xs font-semibold text-left min-w-0 transition-colors cursor-pointer ${isCampusSelected ? 'text-white font-bold' : isCampusActive ? 'text-blue-700 font-bold' : 'text-slate-700 hover:text-slate-900'
                      }`}
                    title={campusNode.campus}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{campusNode.campus.replace(' Campus', '')}</span>
                  </button>
                </div>

                {/* Institution nodes */}
                {isCampusExpanded && Array.isArray(campusNode.institutions) && (
                  <div className="pl-4 space-y-1 border-l border-slate-200 ml-3.5 tree-line">
                    {campusNode.institutions.map((inst) => {
                      if (!inst) return null;
                      const isInstSelected = selectionLevel === 'INSTITUTION' && selectedInstitution === inst.name;
                      const isInstExpanded = expandedInstitutions.has(inst.name);
                      const isInstActive = selectedInstitution === inst.name && selectionLevel !== 'CAMPUS' && selectionLevel !== 'ALL';
                      const hasSchools = !!(Array.isArray(inst.schools) && inst.schools.length > 0);
                      const hasDepts = !hasSchools && !!(Array.isArray(inst.departments) && inst.departments.length > 0);

                      return (
                        <div key={inst.name} className="space-y-1">

                          {/* Institution Row */}
                          <div className={`flex items-center gap-1 rounded-xl transition-all ${isInstSelected
                              ? 'bg-blue-600 text-white shadow-xs font-bold'
                              : isInstActive
                                ? 'bg-blue-50 border border-blue-200'
                                : 'hover:bg-slate-100/70'
                            }`}>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleToggleInstExpand(inst.name); }}
                              className={`w-6 h-7 flex items-center justify-center shrink-0 transition-transform rounded-l-xl cursor-pointer ${isInstSelected ? 'text-white/80 hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
                                }`}
                              title={`${isInstExpanded ? 'Collapse' : 'Expand'} ${inst.name}`}
                              aria-label={`${isInstExpanded ? 'Collapse' : 'Expand'} ${inst.name}`}
                            >
                              {(hasSchools || hasDepts) && (
                                <span className={`inline-block transition-transform duration-150 text-xs font-bold leading-none ${isInstExpanded ? 'rotate-90' : ''
                                  }`}>›</span>
                              )}
                            </button>

                            <button
                              onClick={() => handleSelectInstitution(campusNode.campus, inst.name)}
                              className={`flex-1 py-1.5 pr-2 text-xs font-semibold text-left leading-tight min-w-0 transition-colors cursor-pointer ${isInstSelected ? 'text-white' : isInstActive ? 'text-blue-700 font-bold' : 'text-slate-700 hover:text-slate-900'
                                }`}
                              title={inst.name}
                            >
                              <span className="block truncate">{inst.name}</span>
                            </button>
                          </div>

                          {/* Children: Schools OR Departments */}
                          {isInstExpanded && (
                            <div className="pl-3.5 space-y-1 border-l border-slate-200 ml-2.5 tree-line">
                              {hasSchools && (inst.schools || []).map((school) => {
                                if (!school) return null;
                                const schoolKey = `${inst.name}::${school.name}`;
                                const isSchoolSelected = selectionLevel === 'SCHOOL' && selectedSchool === school.name && selectedInstitution === inst.name;
                                const isSchoolExpanded = expandedSchools.has(schoolKey);
                                const isSchoolActive = selectedSchool === school.name && selectedInstitution === inst.name && selectionLevel !== 'INSTITUTION' && selectionLevel !== 'ALL' && selectionLevel !== 'CAMPUS';

                                return (
                                  <div key={school.name} className="space-y-1">
                                    {/* School Row */}
                                    <div className={`flex items-center gap-1 rounded-lg transition-all ${isSchoolSelected
                                        ? 'bg-blue-600 text-white shadow-xs font-bold'
                                        : isSchoolActive
                                          ? 'bg-blue-50 border border-blue-200'
                                          : 'hover:bg-slate-100/70'
                                      }`}>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); handleToggleSchoolExpand(schoolKey); }}
                                        className={`w-5 h-7 flex items-center justify-center shrink-0 rounded-l-lg cursor-pointer ${isSchoolSelected ? 'text-white/80 hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/50'
                                          }`}
                                        title={`${isSchoolExpanded ? 'Collapse' : 'Expand'} ${school.name}`}
                                      >
                                        <span className={`inline-block transition-transform duration-150 text-xs font-bold leading-none ${isSchoolExpanded ? 'rotate-90' : ''
                                          }`}>›</span>
                                      </button>
                                      <button
                                        onClick={() => handleSelectSchool(campusNode.campus, inst.name, school.name)}
                                        className={`flex-1 py-1.5 pr-2 text-xs font-semibold text-left leading-tight min-w-0 transition-colors cursor-pointer ${isSchoolSelected ? 'text-white' : isSchoolActive ? 'text-blue-700 font-bold' : 'text-slate-700 hover:text-slate-900'
                                          }`}
                                        title={`${inst.name} — ${school.name}`}
                                      >
                                        <span className="block truncate">{school.name}</span>
                                      </button>
                                    </div>

                                    {/* Departments under school */}
                                    {isSchoolExpanded && (
                                      <div className="pl-3.5 space-y-1 border-l border-slate-200 ml-2 tree-line">
                                        {(school.departments || []).map((dept) => {
                                          const isDeptSelected =
                                            selectionLevel === 'DEPARTMENT' &&
                                            selectedDept === dept &&
                                            selectedInstitution === inst.name;

                                          return (
                                            <button
                                              key={dept}
                                              onClick={() => handleSelectDepartment(campusNode.campus, inst.name, school.name, dept)}
                                              className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-all min-w-0 cursor-pointer ${isDeptSelected
                                                  ? 'bg-blue-600 text-white shadow-xs font-semibold'
                                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                                }`}
                                              title={`${dept} Department`}
                                            >
                                              <BookOpen className={`w-3 h-3 shrink-0 ${isDeptSelected ? 'text-white' : 'text-slate-400'
                                                }`} />
                                              <span className="truncate flex-1">{dept}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Flat departments */}
                              {hasDepts && (inst.departments || []).map((dept) => {
                                const isDeptSelected =
                                  selectionLevel === 'DEPARTMENT' &&
                                  selectedDept === dept &&
                                  selectedInstitution === inst.name;

                                return (
                                  <button
                                    key={dept}
                                    onClick={() => handleSelectDepartment(campusNode.campus, inst.name, 'ALL', dept)}
                                    className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-all min-w-0 cursor-pointer ${isDeptSelected
                                        ? 'bg-blue-600 text-white shadow-xs font-semibold'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                      }`}
                                    title={`${dept} Department`}
                                  >
                                    <BookOpen className={`w-3 h-3 shrink-0 ${isDeptSelected ? 'text-white' : 'text-slate-400'
                                      }`} />
                                    <span className="truncate flex-1">{dept}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                        </div>
                      );
                    })}
                  </div>
                )}

              </div>
            );
          })}
        </div>

        {/* ── PINNED BOTTOM FILTERS ── */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 p-2.5 space-y-2">
          <details className="group border border-slate-200 rounded-xl bg-white overflow-hidden shadow-2xs">
            <summary className="p-2.5 font-bold text-xs uppercase tracking-wider text-slate-700 cursor-pointer flex items-center justify-between select-none hover:bg-slate-50 transition-colors">
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" /> Advanced Filters
              </span>
              <span className="text-xs font-bold text-blue-600 group-open:rotate-180 transition-transform">&darr;</span>
            </summary>

            <div className="p-2.5 space-y-2.5 border-t border-slate-100 bg-white">
              {/* Form Status */}
              <div className="space-y-1">
                <label className={typography.labelMicro}>Form Status</label>
                <div className="flex flex-col gap-1.5 p-1 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  {['HOD_APPROVED', 'HOI_APPROVED', 'SUBMITTED', 'DRAFT'].map((st) => (
                    <label key={st} className="flex items-center gap-2 cursor-pointer p-1 hover:bg-slate-50 rounded-md transition-colors">
                      <input
                        type="checkbox"
                        checked={selectedStatus.includes(st)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedStatus((prev) => [...prev, st]);
                          else setSelectedStatus((prev) => prev.filter((s) => s !== st));
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-slate-700">{st.replace('_', ' ')}</span>
                    </label>
                  ))}
                  {selectedStatus.length > 0 && (
                    <button
                      onClick={() => setSelectedStatus([])}
                      className="text-left text-[10px] font-bold text-blue-600 hover:underline px-1 py-0.5 mt-0.5"
                    >
                      Clear Status Filter
                    </button>
                  )}
                </div>
              </div>

              {/* Score Threshold Sliders */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className={typography.labelMicro}>Min Total Score</label>
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Score &ge;:</span>
                  <span className="text-blue-700 font-mono font-bold">{minTotalScore} / 350</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={350}
                  step={10}
                  value={minTotalScore}
                  onChange={(e) => setMinTotalScore(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer h-1.5"
                />
              </div>

              {/* Academic Output Checkboxes */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                <label className={`${typography.labelMicro} mb-1 block`}>Academic Criteria</label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={minSciPapers > 0}
                    onChange={(e) => setMinSciPapers(e.target.checked ? 1 : 0)}
                    className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                  <span>SCI / Scopus Papers &ge; 1</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={filterQ1Only}
                    onChange={(e) => setFilterQ1Only(e.target.checked)}
                    className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                  <span>Has Q1 Journal Publications</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={filterPatentsOnly}
                    onChange={(e) => setFilterPatentsOnly(e.target.checked)}
                    className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                  <span>Has Patents Filed/Granted</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={filterGrantsOnly}
                    onChange={(e) => setFilterGrantsOnly(e.target.checked)}
                    className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                  <span>Has Sponsored Grants</span>
                </label>
              </div>

            </div>
          </details>
        </div>

      </aside>

      {/* ── DRAG RESIZE HANDLE (Desktop Only) ── */}
      {isSidebarOpen && (
        <div
          onMouseDown={startDrag}
          className="hidden lg:block relative shrink-0 w-1 group cursor-col-resize select-none z-20"
          title="Drag to resize sidebar"
          style={isDragging ? { cursor: 'col-resize' } : undefined}
        >
          <div className="absolute inset-y-0 -left-1 -right-1" />
          <div className={`absolute inset-y-0 left-0 w-[3px] rounded-full transition-colors duration-150 ${isDragging
              ? 'bg-blue-500'
              : 'bg-transparent group-hover:bg-blue-400/70'
            }`} />
        </div>
      )}

      {/* ── MAIN WORKSPACE CONTENT ── */}
      <main className="flex-1 p-3.5 space-y-3 flex flex-col min-w-0">

        {/* Top Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-2xs shrink-0 min-w-0">

          {/* Breadcrumb Scope Hierarchy */}
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {!isSidebarOpen && (
              <button
                onClick={() => setIsSidebarOpen(true)}
                className="p-1 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg mr-1 cursor-pointer shrink-0 transition-colors"
                title="Show Scope Sidebar"
              >
                <PanelLeft className="w-4 h-4 text-blue-600" />
              </button>
            )}
            <span className={`${typography.labelMicro} mr-1 shrink-0`}>Scope:</span>

            {/* Breadcrumb Root */}
            <button
              onClick={handleSelectAllCampuses}
              className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${selectionLevel === 'ALL'
                  ? 'bg-blue-50 text-blue-850 border border-blue-200 font-bold'
                  : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100'
                }`}
            >
              <School className="w-3.5 h-3.5" />
              <span>All Campuses</span>
            </button>

            {/* Campus Level */}
            {selectedCampus !== 'ALL' && (
              <>
                <span className="text-slate-300 font-bold text-xs shrink-0">›</span>
                <button
                  onClick={() => handleSelectCampus(selectedCampus)}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${selectionLevel === 'CAMPUS'
                      ? 'bg-blue-50 text-blue-850 border border-blue-200 font-bold'
                      : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100'
                    }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{selectedCampus.replace(' Campus', '')}</span>
                </button>
              </>
            )}

            {/* Institution Level */}
            {selectedInstitution !== 'ALL' && (
              <>
                <span className="text-slate-300 font-bold text-xs shrink-0">›</span>
                <button
                  onClick={() => handleSelectInstitution(selectedCampus, selectedInstitution)}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${selectionLevel === 'INSTITUTION'
                      ? 'bg-blue-50 text-blue-850 border border-blue-200 font-bold'
                      : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100'
                    }`}
                >
                  <School className="w-3.5 h-3.5" />
                  <span>{selectedInstitution.split('(')[0].trim()}</span>
                </button>
              </>
            )}

            {/* School Level */}
            {selectedSchool !== 'ALL' && (
              <>
                <span className="text-slate-300 font-bold text-xs shrink-0">›</span>
                <button
                  onClick={() => handleSelectSchool(selectedCampus, selectedInstitution, selectedSchool)}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${selectionLevel === 'SCHOOL'
                      ? 'bg-blue-50 text-blue-850 border border-blue-200 font-bold'
                      : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100'
                    }`}
                >
                  <span>{selectedSchool}</span>
                </button>
              </>
            )}

            {/* Department Level */}
            {selectedDept !== 'ALL' && (
              <>
                <span className="text-slate-300 font-bold text-xs shrink-0">›</span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-2xs flex items-center gap-1.5 shrink-0" title={`${selectedDept} Department`}>
                  <BookOpen className="w-3.5 h-3.5 text-blue-100 shrink-0" />
                  <span>{selectedDept}</span>
                </span>
              </>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              icon={<RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />}
            >
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </Button>



            {/* View Mode Toggle */}
            <div className="bg-slate-100 p-0.5 rounded-lg flex items-center gap-0.5 border border-slate-200">
              <button
                onClick={() => setViewMode('TABLE')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${viewMode === 'TABLE' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
              >
                <Grid className="w-3.5 h-3.5 inline mr-1" />Data
              </button>
              <button
                onClick={() => setViewMode('SCHEMA_MANAGER')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${viewMode === 'SCHEMA_MANAGER' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
              >
                <Sliders className="w-3.5 h-3.5 inline mr-1" />Evaluation Criteria
              </button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExportExcel(false)}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
            >
              <span>Export ({filteredAppraisals.length})</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleExportPdf}
              icon={<Printer className="w-3.5 h-3.5" />}
              title={
                selectedAppraisalIds.size > 0
                  ? `Download Appraisal Form PDF for ${selectedAppraisalIds.size} selected faculty`
                  : 'Print Institutional Summary PDF'
              }
            >
              <span>{selectedAppraisalIds.size > 0 ? `PDF (${selectedAppraisalIds.size})` : 'PDF'}</span>
            </Button>
          </div>
        </header>

        {selectionLevel === 'ALL' ? (
          /* ── ALL CAMPUSES AGGREGATED EXECUTIVE DASHBOARD (INITIAL LANDING VIEW) ── */
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Top Welcome & Overall Header Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 rounded-2xl p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-blue-200 text-xs font-semibold backdrop-blur-xs border border-white/10">
                  <Building2 className="w-3.5 h-3.5" /> Institutional Executive Overview
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Institutional Faculty Performance Portal</h2>
                <p className="text-xs sm:text-sm text-slate-300 font-medium">Aggregated Analytics Across SRM Ramapuram &amp; SRM Trichy Campuses</p>
              </div>

              <div className="flex items-center gap-3 bg-white/10 p-3 rounded-xl backdrop-blur-xs border border-white/10 shrink-0">
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">All Campuses Roster</p>
                  <p className="text-2xl font-black text-white leading-none mt-0.5">{campusCollegeMetrics.overall.totalCount}</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-blue-600/50 flex items-center justify-center border border-white/20">
                  <Users className="w-5 h-5 text-white" />
                </div>
              </div>
            </div>

            {/* Overall Performance Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Total Faculty */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between">
                <div>
                  <p className={typography.displayStat}>{campusCollegeMetrics.overall.totalCount}</p>
                  <p className={`${typography.labelMicro} mt-1`}>Total Faculty Roster</p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">all campuses combined</p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shadow-2xs">
                  <Users className="w-5 h-5" />
                </div>
              </div>

              {/* Grade A */}
              <div
                onClick={() => setSelectedGradeModal('Grade A')}
                className="bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                title="Click to view Grade A popup report"
              >
                <div>
                  <p className={`${typography.displayStat} text-emerald-700`}>{campusCollegeMetrics.overall.gradeACount}</p>
                  <p className={`${typography.labelMicro} text-emerald-800 font-bold mt-1`}>Grade A ({campusCollegeMetrics.overall.gradeAPct}%)</p>
                  <p className="text-[11px] text-emerald-600 font-medium mt-0.5">Click for dept breakdown</p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shadow-2xs">
                  <Award className="w-5 h-5" />
                </div>
              </div>

              {/* Grade B */}
              <div
                onClick={() => setSelectedGradeModal('Grade B')}
                className="bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                title="Click to view Grade B popup report"
              >
                <div>
                  <p className={`${typography.displayStat} text-amber-700`}>{campusCollegeMetrics.overall.gradeBCount}</p>
                  <p className={`${typography.labelMicro} text-amber-800 font-bold mt-1`}>Grade B ({campusCollegeMetrics.overall.gradeBPct}%)</p>
                  <p className="text-[11px] text-amber-600 font-medium mt-0.5">Click for dept breakdown</p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shadow-2xs">
                  <Award className="w-5 h-5" />
                </div>
              </div>

              {/* Grade C */}
              <div
                onClick={() => setSelectedGradeModal('Grade C')}
                className="bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                title="Click to view Grade C popup report"
              >
                <div>
                  <p className={`${typography.displayStat} text-rose-700`}>{campusCollegeMetrics.overall.gradeCCount}</p>
                  <p className={`${typography.labelMicro} text-rose-800 font-bold mt-1`}>Grade C ({campusCollegeMetrics.overall.gradeCPct}%)</p>
                  <p className="text-[11px] text-rose-600 font-medium mt-0.5">Click for dept breakdown</p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shadow-2xs">
                  <Award className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* ── 1. SRM RAMAPURAM CAMPUS SECTION ── */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">1. SRM Ramapuram Campus</h3>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                  {campusCollegeMetrics.ramapuram.total.totalCount} Faculty Members
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* College 1: SRMIST */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <School className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 truncate">SRMIST</h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">E&amp;T, FLABS, Management, SEAD</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      {campusCollegeMetrics.ramapuram.srmist.totalCount} Faculty
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div
                      onClick={() => setSelectedGradeModal('Grade A')}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                      <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeACount}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeAPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade B')}
                      className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                      <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeBCount}</p>
                      <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeBPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade C')}
                      className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                      <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeCCount}</p>
                      <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeCPct}%</p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)')}
                    className="w-full justify-between mt-2"
                    icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                  >
                    <span>Explore SRMIST Departments</span>
                  </Button>
                </div>

                {/* College 2: Easwari */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 truncate">Easwari Engg College</h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">EEC Engineering &amp; Tech</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      {campusCollegeMetrics.ramapuram.easwari.totalCount} Faculty
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div
                      onClick={() => setSelectedGradeModal('Grade A')}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                      <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeACount}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeAPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade B')}
                      className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                      <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeBCount}</p>
                      <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeBPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade C')}
                      className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                      <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeCCount}</p>
                      <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeCPct}%</p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'Easwari Engineering College (EEC)')}
                    className="w-full justify-between mt-2"
                    icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                  >
                    <span>Explore Easwari Departments</span>
                  </Button>
                </div>

                {/* College 3: SRM Dental College */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <Award className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 truncate">SRM Dental College</h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">SRMDC Dental Sciences</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      {campusCollegeMetrics.ramapuram.dental.totalCount} Faculty
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div
                      onClick={() => setSelectedGradeModal('Grade A')}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                      <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeACount}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeAPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade B')}
                      className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                      <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeBCount}</p>
                      <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeBPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade C')}
                      className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                      <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeCCount}</p>
                      <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeCPct}%</p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'SRM Dental College')}
                    className="w-full justify-between mt-2"
                    icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                  >
                    <span>Explore Dental Departments</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* ── 2. SRM TRICHY CAMPUS SECTION ── */}
            <div className="space-y-3 pt-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">2. SRM Trichy Campus</h3>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200">
                  {campusCollegeMetrics.trichy.total.totalCount} Faculty Members
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* College 1: SRM Trichy Engineering College */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <School className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 truncate">SRM Trichy Engineering College</h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">CSE, ECE, Mechanical, Civil</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                      {campusCollegeMetrics.trichy.trichyEngg.totalCount} Faculty
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div
                      onClick={() => setSelectedGradeModal('Grade A')}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                      <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeACount}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeAPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade B')}
                      className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                      <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeBCount}</p>
                      <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeBPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade C')}
                      className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                      <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeCCount}</p>
                      <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeCPct}%</p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSelectInstitution('SRM Trichy Campus', 'SRM Trichy Engineering College')}
                    className="w-full justify-between mt-2"
                    icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                  >
                    <span>Explore Trichy Engineering Departments</span>
                  </Button>
                </div>

                {/* College 2: SRM Trichy Medical College */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-900 truncate">SRM Trichy Medical College</h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">Medicine, Surgery, Paediatrics, Anaesthesiology</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                      {campusCollegeMetrics.trichy.trichyMed.totalCount} Faculty
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    <div
                      onClick={() => setSelectedGradeModal('Grade A')}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                      <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeACount}</p>
                      <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeAPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade B')}
                      className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                      <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeBCount}</p>
                      <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeBPct}%</p>
                    </div>

                    <div
                      onClick={() => setSelectedGradeModal('Grade C')}
                      className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors"
                    >
                      <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                      <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeCCount}</p>
                      <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeCPct}%</p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSelectInstitution('SRM Trichy Campus', 'SRM Trichy Medical College')}
                    className="w-full justify-between mt-2"
                    icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                  >
                    <span>Explore Trichy Medical Departments</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* ── 3. ALL-CAMPUS DEPARTMENT-WISE GRADE DISTRIBUTION & COMPARISON ── */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden mt-4">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Department-Wise Grade Distribution &amp; Comparison</h3>
                  <p className="text-xs text-slate-500">
                    Universal SRMIST Grading: Prof (&gt;{gradingConfig.designationThresholds.Professor.gradeAMinExclusive} A / {gradingConfig.designationThresholds.Professor.gradeBMin}–{gradingConfig.designationThresholds.Professor.gradeAMinExclusive} B) &bull; Assoc (&gt;{gradingConfig.designationThresholds['Associate Professor'].gradeAMinExclusive} A / {gradingConfig.designationThresholds['Associate Professor'].gradeBMin}–{gradingConfig.designationThresholds['Associate Professor'].gradeAMinExclusive} B) &bull; Asst (&gt;{gradingConfig.designationThresholds['Assistant Professor'].gradeAMinExclusive} A / {gradingConfig.designationThresholds['Assistant Professor'].gradeBMin}–{gradingConfig.designationThresholds['Assistant Professor'].gradeAMinExclusive} B)
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  {departmentComparisonRows.length} Departments
                </span>
              </div>
              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-left text-xs min-w-[780px] border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className={tableTokens.th}>Department</th>
                      <th className={tableTokens.th}>Institution</th>
                      <th className={tableTokens.th}>HOD Name</th>
                      <th className={tableTokens.thCenter}>Total</th>
                      <th className={tableTokens.thCenter}>Grade A</th>
                      <th className={tableTokens.thCenter}>Grade B</th>
                      <th className={tableTokens.thCenter}>Grade C</th>
                      <th className={tableTokens.thCenter}>HOD / HOI Approved</th>
                      <th className={tableTokens.thRight}>Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {departmentComparisonRows.map((row) => (
                      <tr key={row.key} className={tableTokens.tr}>
                        <td className="px-4 py-2.5 font-bold text-slate-900">{row.department}</td>
                        <td className="px-4 py-2.5 text-slate-500 truncate max-w-[180px]">{row.institution}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-700">{row.hodName}</td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-900">{row.total}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                            {row.gradeA} ({row.gradeAPct}%)
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold border border-amber-200">
                            {row.gradeB} ({row.gradeBPct}%)
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 font-bold border border-rose-200">
                            {row.gradeC} ({row.gradeCPct}%)
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-600 font-semibold">
                          {row.hodApproved + row.hoiApproved} / {row.total} ({row.hoiApproved} HOI)
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const instCampus = row.institution.includes('Trichy') ? 'SRM Trichy Campus' : 'SRM Ramapuram Campus';
                              handleSelectDepartment(instCampus, row.institution, 'ALL', row.department);
                            }}
                          >
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        ) : (
          <div className="space-y-4">
            {selectionLevel === 'CAMPUS' ? (
              <div className="space-y-6 animate-in fade-in duration-200">
                {/* Campus Header Banner */}
                <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 rounded-2xl p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-blue-200 text-xs font-semibold backdrop-blur-xs border border-white/10">
                      <Building2 className="w-3.5 h-3.5" /> Campus Executive Overview
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{selectedCampus}</h2>
                    <p className="text-xs sm:text-sm text-slate-300 font-medium">Constituent Colleges &amp; Performance Summary</p>
                  </div>
                  <div className="flex items-center gap-3 bg-white/10 p-3 rounded-xl backdrop-blur-xs border border-white/10 shrink-0">
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">Campus Roster</p>
                      <p className="text-2xl font-black text-white leading-none mt-0.5">{executiveMetrics.totalCount}</p>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-blue-600/50 flex items-center justify-center border border-white/20">
                      <Users className="w-5 h-5 text-white" />
                    </div>
                  </div>
                </div>

                {/* Performance Summary Cards (for selected Campus) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between">
                    <div>
                      <p className={typography.displayStat}>{executiveMetrics.totalCount}</p>
                      <p className={`${typography.labelMicro} mt-1 font-bold text-slate-500 uppercase tracking-wider`}>Total Faculty</p>
                      <p className="text-[11px] text-slate-400 font-medium mt-0.5">matched in scope</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shadow-2xs">
                      <Users className="w-5 h-5" />
                    </div>
                  </div>

                  <div
                    onClick={() => setSelectedGradeModal('Grade A')}
                    className="bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                  >
                    <div>
                      <p className={`${typography.displayStat} text-emerald-700`}>{executiveMetrics.gradeACount}</p>
                      <p className={`${typography.labelMicro} text-emerald-800 font-bold mt-1 uppercase tracking-wider`}>Grade A ({executiveMetrics.gradeAPct}%)</p>
                      <p className="text-[11px] text-emerald-600 font-medium mt-0.5">Click for breakdown</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shadow-2xs">
                      <Award className="w-5 h-5" />
                    </div>
                  </div>

                  <div
                    onClick={() => setSelectedGradeModal('Grade B')}
                    className="bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                  >
                    <div>
                      <p className={`${typography.displayStat} text-amber-700`}>{executiveMetrics.gradeBCount}</p>
                      <p className={`${typography.labelMicro} text-amber-800 font-bold mt-1 uppercase tracking-wider`}>Grade B ({executiveMetrics.gradeBPct}%)</p>
                      <p className="text-[11px] text-amber-600 font-medium mt-0.5">Click for breakdown</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shadow-2xs">
                      <Award className="w-5 h-5" />
                    </div>
                  </div>

                  <div
                    onClick={() => setSelectedGradeModal('Grade C')}
                    className="bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50/20 rounded-xl p-4 shadow-2xs flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
                  >
                    <div>
                      <p className={`${typography.displayStat} text-rose-700`}>{executiveMetrics.gradeCCount}</p>
                      <p className={`${typography.labelMicro} text-rose-800 font-bold mt-1 uppercase tracking-wider`}>Grade C ({executiveMetrics.gradeCPct}%)</p>
                      <p className="text-[11px] text-rose-600 font-medium mt-0.5">Click for breakdown</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shadow-2xs">
                      <Award className="w-5 h-5" />
                    </div>
                  </div>
                </div>

                {/* Campus Colleges Overview */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">Constituent Colleges / Schools</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {selectedCampus === 'SRM Ramapuram Campus' ? (
                      <>
                        {/* College 1: SRMIST */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                                <School className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-slate-900 truncate">SRMIST</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">E&amp;T, FLABS, Management, SEAD</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                              {campusCollegeMetrics.ramapuram.srmist.totalCount} Faculty
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                            <div onClick={() => setSelectedGradeModal('Grade A')} className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                              <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeACount}</p>
                              <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeAPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade B')} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                              <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeBCount}</p>
                              <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeBPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade C')} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                              <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.srmist.gradeCCount}</p>
                              <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.srmist.gradeCPct}%</p>
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)')}
                            className="w-full justify-between mt-2"
                            icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                          >
                            <span>Explore SRMIST Departments</span>
                          </Button>
                        </div>

                        {/* College 2: Easwari */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                                <Building2 className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-slate-900 truncate">Easwari Engg College</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">EEC Engineering &amp; Tech</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                              {campusCollegeMetrics.ramapuram.easwari.totalCount} Faculty
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                            <div onClick={() => setSelectedGradeModal('Grade A')} className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                              <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeACount}</p>
                              <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeAPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade B')} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                              <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeBCount}</p>
                              <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeBPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade C')} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                              <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.easwari.gradeCCount}</p>
                              <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.easwari.gradeCPct}%</p>
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'Easwari Engineering College (EEC)')}
                            className="w-full justify-between mt-2"
                            icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                          >
                            <span>Explore Easwari Departments</span>
                          </Button>
                        </div>

                        {/* College 3: SRM Dental College */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                                <Award className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-slate-900 truncate">SRM Dental College</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">SRMDC Dental Sciences</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                              {campusCollegeMetrics.ramapuram.dental.totalCount} Faculty
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                            <div onClick={() => setSelectedGradeModal('Grade A')} className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                              <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeACount}</p>
                              <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeAPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade B')} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                              <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeBCount}</p>
                              <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeBPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade C')} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                              <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.ramapuram.dental.gradeCCount}</p>
                              <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.ramapuram.dental.gradeCPct}%</p>
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'SRM Dental College')}
                            className="w-full justify-between mt-2"
                            icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                          >
                            <span>Explore Dental Departments</span>
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* College 1: SRM Trichy Engineering College */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
                                <School className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-slate-900 truncate">SRM Trichy Engg College</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">CSE, ECE, Mechanical, Civil</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                              {campusCollegeMetrics.trichy.trichyEngg.totalCount} Faculty
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                            <div onClick={() => setSelectedGradeModal('Grade A')} className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                              <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeACount}</p>
                              <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeAPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade B')} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                              <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeBCount}</p>
                              <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeBPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade C')} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                              <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.trichy.trichyEngg.gradeCCount}</p>
                              <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.trichy.trichyEngg.gradeCPct}%</p>
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSelectInstitution('SRM Trichy Campus', 'SRM Trichy Engineering College')}
                            className="w-full justify-between mt-2"
                            icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                          >
                            <span>Explore Trichy Engineering Departments</span>
                          </Button>
                        </div>

                        {/* College 2: SRM Trichy Medical College */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 shadow-2xs">
                                <Building2 className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-slate-900 truncate">SRM Trichy Medical College</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">Medicine, Surgery, Paediatrics</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                              {campusCollegeMetrics.trichy.trichyMed.totalCount} Faculty
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                            <div onClick={() => setSelectedGradeModal('Grade A')} className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center cursor-pointer hover:bg-emerald-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-emerald-800">Grade A</p>
                              <p className="text-base font-black text-emerald-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeACount}</p>
                              <p className="text-[10px] text-emerald-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeAPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade B')} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center cursor-pointer hover:bg-amber-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-amber-800">Grade B</p>
                              <p className="text-base font-black text-amber-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeBCount}</p>
                              <p className="text-[10px] text-amber-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeBPct}%</p>
                            </div>
                            <div onClick={() => setSelectedGradeModal('Grade C')} className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-center cursor-pointer hover:bg-rose-100/60 transition-colors">
                              <p className="text-[11px] font-bold text-rose-800">Grade C</p>
                              <p className="text-base font-black text-rose-700 mt-0.5">{campusCollegeMetrics.trichy.trichyMed.gradeCCount}</p>
                              <p className="text-[10px] text-rose-600 font-medium">{campusCollegeMetrics.trichy.trichyMed.gradeCPct}%</p>
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSelectInstitution('SRM Trichy Campus', 'SRM Trichy Medical College')}
                            className="w-full justify-between mt-2"
                            icon={<ChevronRight className="w-4 h-4 text-slate-400" />}
                          >
                            <span>Explore Trichy Medical Departments</span>
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* ── DETAILED DEPARTMENT / COLLEGE FACULTY TABLE VIEW ── */}
                {/* ── GRADE FILTER BANNER ── */}
                {selectedGrade !== 'ALL' && (
                  <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 shadow-2xs shrink-0 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Award className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        Active Filter View: <strong className="text-blue-900 font-bold">{selectedGrade}</strong> ({executiveMetrics.totalCount} faculty matched)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedGradeModal(selectedGrade as GradeType)}
                        icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                      >
                        <span>View {selectedGrade} Report</span>
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setSelectedGrade('ALL')}
                        icon={<ArrowLeft className="w-3.5 h-3.5" />}
                      >
                        <span>Back to All Grades</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* ── SRMIST COMPACT BRANCH/TREE COMPARISON ── */}
                {showSchoolsList && (
                  <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden animate-in fade-in duration-150">

                    {/* Header Row */}
                    <div className="bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 shadow-2xs">
                          <School className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm">SRM Institute of Science & Technology</h3>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">Constituent Schools Overview</p>
                        </div>
                      </div>
                      {selectedSchool !== 'ALL' && (
                        <button
                          onClick={() => handleSelectInstitution('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)')}
                          className="text-xs font-bold text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-lg border border-transparent hover:border-blue-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs bg-white"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset View
                        </button>
                      )}
                    </div>

                    {/* Tree Rows */}
                    <div className="divide-y divide-slate-100">
                      {/* Row 1: E&T */}
                      <div className={`p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${selectedSchool === 'E&T' ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}>
                        <div className="flex items-center gap-3 w-48 shrink-0">
                          <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200 shadow-2xs">
                            <School className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${selectedSchool === 'E&T' ? 'text-blue-800' : 'text-slate-800'}`}>E&amp;T</p>
                            <p className="text-[10px] text-slate-500 truncate">Engineering &amp; Tech</p>
                          </div>
                        </div>

                        <div className="flex-1 flex flex-wrap items-center gap-x-6 gap-y-2">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
                            <span className="text-sm font-black text-slate-700">{campusCollegeMetrics.ramapuram.srmistSchools.et.totalCount}</span>
                          </div>
                          <div className="w-px h-6 bg-slate-200 hidden sm:block" />
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Grade A</span>
                            <span className="text-sm font-black text-emerald-700">{campusCollegeMetrics.ramapuram.srmistSchools.et.gradeACount} <span className="text-[10px] font-bold text-emerald-500">({campusCollegeMetrics.ramapuram.srmistSchools.et.gradeAPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">Grade B</span>
                            <span className="text-sm font-black text-amber-700">{campusCollegeMetrics.ramapuram.srmistSchools.et.gradeBCount} <span className="text-[10px] font-bold text-amber-500">({campusCollegeMetrics.ramapuram.srmistSchools.et.gradeBPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Grade C</span>
                            <span className="text-sm font-black text-rose-700">{campusCollegeMetrics.ramapuram.srmistSchools.et.gradeCCount} <span className="text-[10px] font-bold text-rose-500">({campusCollegeMetrics.ramapuram.srmistSchools.et.gradeCPct}%)</span></span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <Button
                            variant={selectedSchool === 'E&T' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => handleSelectSchool('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)', 'E&T')}
                            className="w-full sm:w-auto text-xs py-1.5 px-3"
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                          >
                            <span>{selectedSchool === 'E&T' ? 'Viewing E&T' : 'Explore E&T'}</span>
                          </Button>
                        </div>
                      </div>

                      {/* Row 2: FSH */}
                      <div className={`p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${selectedSchool === 'FLABS' ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                        }`}>
                        <div className="flex items-center gap-3 w-48 shrink-0">
                          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-200 shadow-2xs">
                            <Building2 className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${selectedSchool === 'FLABS' ? 'text-indigo-800' : 'text-slate-800'}`}>FLABS</p>
                            <p className="text-[10px] text-slate-500 truncate">Science &amp; Humanities</p>
                          </div>
                        </div>

                        <div className="flex-1 flex flex-wrap items-center gap-x-6 gap-y-2">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
                            <span className="text-sm font-black text-slate-700">{campusCollegeMetrics.ramapuram.srmistSchools.flabs.totalCount}</span>
                          </div>
                          <div className="w-px h-6 bg-slate-200 hidden sm:block" />
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Grade A</span>
                            <span className="text-sm font-black text-emerald-700">{campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeACount} <span className="text-[10px] font-bold text-emerald-500">({campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeAPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">Grade B</span>
                            <span className="text-sm font-black text-amber-700">{campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeBCount} <span className="text-[10px] font-bold text-amber-500">({campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeBPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Grade C</span>
                            <span className="text-sm font-black text-rose-700">{campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeCCount} <span className="text-[10px] font-bold text-rose-500">({campusCollegeMetrics.ramapuram.srmistSchools.flabs.gradeCPct}%)</span></span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <Button
                            variant={selectedSchool === 'FLABS' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => handleSelectSchool('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)', 'FLABS')}
                            className="w-full sm:w-auto text-xs py-1.5 px-3"
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                          >
                            <span>{selectedSchool === 'FLABS' ? 'Viewing FLABS' : 'Explore FLABS'}</span>
                          </Button>
                        </div>
                      </div>

                      {/* Row 3: Management */}
                      <div className={`p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${selectedSchool === 'Management' ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                        }`}>
                        <div className="flex items-center gap-3 w-48 shrink-0">
                          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200 shadow-2xs">
                            <Users className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${selectedSchool === 'Management' ? 'text-emerald-800' : 'text-slate-800'}`}>Management</p>
                            <p className="text-[10px] text-slate-500 truncate">School of Management</p>
                          </div>
                        </div>

                        <div className="flex-1 flex flex-wrap items-center gap-x-6 gap-y-2">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
                            <span className="text-sm font-black text-slate-700">{campusCollegeMetrics.ramapuram.srmistSchools.management.totalCount}</span>
                          </div>
                          <div className="w-px h-6 bg-slate-200 hidden sm:block" />
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Grade A</span>
                            <span className="text-sm font-black text-emerald-700">{campusCollegeMetrics.ramapuram.srmistSchools.management.gradeACount} <span className="text-[10px] font-bold text-emerald-500">({campusCollegeMetrics.ramapuram.srmistSchools.management.gradeAPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">Grade B</span>
                            <span className="text-sm font-black text-amber-700">{campusCollegeMetrics.ramapuram.srmistSchools.management.gradeBCount} <span className="text-[10px] font-bold text-amber-500">({campusCollegeMetrics.ramapuram.srmistSchools.management.gradeBPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Grade C</span>
                            <span className="text-sm font-black text-rose-700">{campusCollegeMetrics.ramapuram.srmistSchools.management.gradeCCount} <span className="text-[10px] font-bold text-rose-500">({campusCollegeMetrics.ramapuram.srmistSchools.management.gradeCPct}%)</span></span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <Button
                            variant={selectedSchool === 'Management' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => handleSelectSchool('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)', 'Management')}
                            className="w-full sm:w-auto text-xs py-1.5 px-3"
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                          >
                            <span>{selectedSchool === 'Management' ? 'Viewing Mgmt' : 'Explore Mgmt'}</span>
                          </Button>
                        </div>
                      </div>

                      {/* Row 4: SEAD */}
                      <div className={`p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${selectedSchool === 'SEAD' ? 'bg-amber-50/50' : 'hover:bg-slate-50'
                        }`}>
                        <div className="flex items-center gap-3 w-48 shrink-0">
                          <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 border border-amber-200 shadow-2xs">
                            <Award className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${selectedSchool === 'SEAD' ? 'text-amber-800' : 'text-slate-800'}`}>SEAD</p>
                            <p className="text-[10px] text-slate-500 truncate">SEAD Architecture &amp; Design</p>
                          </div>
                        </div>

                        <div className="flex-1 flex flex-wrap items-center gap-x-6 gap-y-2">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
                            <span className="text-sm font-black text-slate-700">{campusCollegeMetrics.ramapuram.srmistSchools.barch.totalCount}</span>
                          </div>
                          <div className="w-px h-6 bg-slate-200 hidden sm:block" />
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Grade A</span>
                            <span className="text-sm font-black text-emerald-700">{campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeACount} <span className="text-[10px] font-bold text-emerald-500">({campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeAPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">Grade B</span>
                            <span className="text-sm font-black text-amber-700">{campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeBCount} <span className="text-[10px] font-bold text-amber-500">({campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeBPct}%)</span></span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Grade C</span>
                            <span className="text-sm font-black text-rose-700">{campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeCCount} <span className="text-[10px] font-bold text-rose-500">({campusCollegeMetrics.ramapuram.srmistSchools.barch.gradeCPct}%)</span></span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <Button
                            variant={selectedSchool === 'SEAD' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => handleSelectSchool('SRM Ramapuram Campus', 'SRM Institute of Science & Technology (SRMIST)', 'SEAD')}
                            className="w-full sm:w-auto text-xs py-1.5 px-3"
                            icon={<ChevronRight className="w-3.5 h-3.5" />}
                          >
                            <span>{selectedSchool === 'SEAD' ? 'Viewing SEAD' : 'Explore SEAD'}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── PERFORMANCE STATISTICS (5 CARDS) ── */}
                {showDetailView && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">

                    {/* Card 1: Total Faculty */}
                    <div
                      onClick={() => setSelectedGrade('ALL')}
                      className={`bg-white border rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3.5 cursor-pointer transition-all ${selectedGrade === 'ALL' ? 'border-blue-400 ring-2 ring-blue-500/20 bg-blue-50/30' : 'border-slate-200 hover:border-slate-300'
                        }`}
                    >
                      <div className="min-w-0">
                        <p className={typography.displayStat}>{scopeMetrics.totalCount}</p>
                        <p className={`${typography.labelMicro} mt-1 truncate`}>Total Faculty</p>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5 truncate">matched in scope</p>
                      </div>
                      <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                        <Users className="w-5 h-5 text-blue-600" />
                      </div>
                    </div>

                    {/* Card 2: Grade A */}
                    <div
                      onClick={() => setSelectedGrade(selectedGrade === 'Grade A' ? 'ALL' : 'Grade A')}
                      className={`bg-white border rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3.5 cursor-pointer transition-all hover:scale-[1.01] ${selectedGrade === 'Grade A'
                          ? 'border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50/50'
                          : 'border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20'
                        }`}
                      title="Click to filter Grade A faculty inline"
                    >
                      <div className="min-w-0">
                        <p className={`${typography.displayStat} ${selectedGrade === 'Grade A' ? 'text-emerald-800' : 'text-slate-900'}`}>
                          {scopeMetrics.gradeACount}
                        </p>
                        <p className={`${typography.labelMicro} mt-1 truncate text-emerald-800 font-bold`}>
                          Grade A ({scopeMetrics.gradeAPct}%)
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium mt-0.5 truncate" title={`Professor > ${gradingConfig.designationThresholds.Professor.gradeAMinExclusive} | Associate > ${gradingConfig.designationThresholds['Associate Professor'].gradeAMinExclusive} | Assistant > ${gradingConfig.designationThresholds['Assistant Professor'].gradeAMinExclusive}`}>
                          Prof &gt;{gradingConfig.designationThresholds.Professor.gradeAMinExclusive} · Assoc &gt;{gradingConfig.designationThresholds['Associate Professor'].gradeAMinExclusive} · Asst &gt;{gradingConfig.designationThresholds['Assistant Professor'].gradeAMinExclusive}
                        </p>
                      </div>
                      <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0 shadow-2xs">
                        <Award className="w-5 h-5 text-emerald-600" />
                      </div>
                    </div>

                    {/* Card 3: Grade B */}
                    <div
                      onClick={() => setSelectedGrade(selectedGrade === 'Grade B' ? 'ALL' : 'Grade B')}
                      className={`bg-white border rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3.5 cursor-pointer transition-all hover:scale-[1.01] ${selectedGrade === 'Grade B'
                          ? 'border-amber-500 ring-2 ring-amber-500/25 bg-amber-50/50'
                          : 'border-slate-200 hover:border-amber-300 hover:bg-amber-50/20'
                        }`}
                      title="Click to filter Grade B faculty inline"
                    >
                      <div className="min-w-0">
                        <p className={`${typography.displayStat} ${selectedGrade === 'Grade B' ? 'text-amber-800' : 'text-slate-900'}`}>
                          {scopeMetrics.gradeBCount}
                        </p>
                        <p className={`${typography.labelMicro} mt-1 truncate text-amber-800 font-bold`}>
                          Grade B ({scopeMetrics.gradeBPct}%)
                        </p>
                        <p className="text-[11px] text-amber-700 font-medium mt-0.5 truncate">
                          Prof {gradingConfig.designationThresholds.Professor.gradeBMin}–{gradingConfig.designationThresholds.Professor.gradeAMinExclusive} · Assoc {gradingConfig.designationThresholds['Associate Professor'].gradeBMin}–{gradingConfig.designationThresholds['Associate Professor'].gradeAMinExclusive} · Asst {gradingConfig.designationThresholds['Assistant Professor'].gradeBMin}–{gradingConfig.designationThresholds['Assistant Professor'].gradeAMinExclusive}
                        </p>
                      </div>
                      <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
                        <Award className="w-5 h-5 text-amber-600" />
                      </div>
                    </div>

                    {/* Card 4: Grade C */}
                    <div
                      onClick={() => setSelectedGrade(selectedGrade === 'Grade C' ? 'ALL' : 'Grade C')}
                      className={`bg-white border rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3.5 cursor-pointer transition-all hover:scale-[1.01] ${selectedGrade === 'Grade C'
                          ? 'border-rose-500 ring-2 ring-rose-500/25 bg-rose-50/50'
                          : 'border-slate-200 hover:border-rose-300 hover:bg-rose-50/20'
                        }`}
                      title="Click to filter Grade C faculty inline"
                    >
                      <div className="min-w-0">
                        <p className={`${typography.displayStat} ${selectedGrade === 'Grade C' ? 'text-rose-800' : 'text-slate-900'}`}>
                          {scopeMetrics.gradeCCount}
                        </p>
                        <p className={`${typography.labelMicro} mt-1 truncate text-rose-800 font-bold`}>
                          Grade C ({scopeMetrics.gradeCPct}%)
                        </p>
                        <p className="text-[11px] text-rose-700 font-medium mt-0.5 truncate">
                          Prof &lt;{gradingConfig.designationThresholds.Professor.gradeBMin} · Assoc &lt;{gradingConfig.designationThresholds['Associate Professor'].gradeBMin} · Asst &lt;{gradingConfig.designationThresholds['Assistant Professor'].gradeBMin}
                        </p>
                      </div>
                      <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
                        <Award className="w-5 h-5 text-rose-600" />
                      </div>
                    </div>

                    {/* Card 5: Pending Submissions */}
                    <div
                      onClick={() => setShowPendingModal(true)}
                      className="bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/20 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between gap-3.5 cursor-pointer transition-all hover:scale-[1.01]"
                      title="Click to view detailed pending faculty submissions"
                    >
                      <div className="min-w-0">
                        <p className={`${typography.displayStat} text-indigo-900`}>
                          {pendingSubmissionsData.total}
                        </p>
                        <p className={`${typography.labelMicro} mt-1 truncate text-indigo-800 font-bold`}>
                          Pending Submissions
                        </p>
                        <p className="text-[11px] text-indigo-700 font-medium mt-0.5 truncate">
                          {pendingSubmissionsData.notSubmitted} Not Submitted · {pendingSubmissionsData.awaitingHod} Awaiting HOD
                        </p>
                      </div>
                      <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0 shadow-2xs">
                        <Clock className="w-5 h-5 text-indigo-600" />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── DEPARTMENT-WISE GRADE COMPARISON (SCOPE VIEW) ── */}
                {showDetailView && departmentComparisonRows.length > 1 && selectedDept === 'ALL' && (
                  <details className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
                    <summary className="px-4 py-2.5 bg-slate-50 cursor-pointer flex items-center justify-between text-xs font-bold text-slate-800 select-none hover:bg-slate-100">
                      <span>Department-Wise Grade Distribution &amp; HOD Overview ({departmentComparisonRows.length} Departments)</span>
                      <span className="text-blue-600 font-semibold">Click to expand / collapse</span>
                    </summary>
                    <div className="overflow-x-auto max-h-64 border-t border-slate-200">
                      <table className="w-full text-left text-xs min-w-[700px] border-collapse">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className={tableTokens.th}>Department</th>
                            <th className={tableTokens.th}>HOD</th>
                            <th className={tableTokens.thCenter}>Total</th>
                            <th className={tableTokens.thCenter}>Grade A</th>
                            <th className={tableTokens.thCenter}>Grade B</th>
                            <th className={tableTokens.thCenter}>Grade C</th>
                            <th className={tableTokens.thRight}>Filter</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {departmentComparisonRows.map((row) => (
                            <tr key={row.key} className={tableTokens.tr}>
                              <td className="px-4 py-2 font-bold text-slate-900">{row.department}</td>
                              <td className="px-4 py-2 text-slate-700">{row.hodName}</td>
                              <td className="px-3 py-2 text-center font-bold">{row.total}</td>
                              <td className="px-3 py-2 text-center text-emerald-700 font-bold">{row.gradeA} ({row.gradeAPct}%)</td>
                              <td className="px-3 py-2 text-center text-amber-700 font-bold">{row.gradeB} ({row.gradeBPct}%)</td>
                              <td className="px-3 py-2 text-center text-rose-700 font-bold">{row.gradeC} ({row.gradeCPct}%)</td>
                              <td className="px-4 py-2 text-right">
                                <button
                                  onClick={() => setSelectedDept(row.department)}
                                  className="text-blue-600 hover:underline font-semibold cursor-pointer"
                                >
                                  Select Dept
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}

                {/* ── HIGH-DENSITY DATA TABLE ── */}
                {viewMode === 'TABLE' && showDetailView && (
                  <div className="bg-white border border-slate-200 rounded-xl shadow-2xs flex flex-col animate-in fade-in duration-150">

                    {/* Table Toolbar */}
                    <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search faculty, ID, department..."
                            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 w-52 shadow-2xs"
                          />
                          {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Inline Department Filter */}
                        <select
                          value={selectedDept}
                          onChange={(e) => setSelectedDept(e.target.value)}
                          className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 outline-none cursor-pointer max-w-[180px] truncate shadow-2xs"
                          title="Filter by department"
                        >
                          <option value="ALL">All Departments ({scopeDepartmentsList.length - 1})</option>
                          {scopeDepartmentsList.filter((d) => d !== 'ALL').map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>

                        {/* Inline Grade Filter Pills */}
                        <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl p-0.5 shadow-2xs">
                          {(['ALL', 'Grade A', 'Grade B', 'Grade C'] as const).map((g) => (
                            <button
                              key={g}
                              onClick={() => setSelectedGrade(g)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                                selectedGrade === g
                                  ? 'bg-blue-600 text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                              }`}
                            >
                              {g === 'ALL' ? 'All Grades' : g}
                            </button>
                          ))}
                        </div>

                        {/* Page size selector */}
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-slate-500 font-medium shrink-0">Show:</span>
                          {(PAGE_SIZE_OPTIONS || [10, 20, 50, 100]).map((size) => (
                            <button
                              key={size}
                              onClick={() => setPageSize(size)}
                              className={`px-2 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${pageSize === size
                                  ? 'bg-blue-600 text-white shadow-2xs'
                                  : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
                                }`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Sorting Controls */}
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 shrink-0">
                        <span className="text-slate-400 font-normal">Sort:</span>
                        <select
                          value={sortField}
                          onChange={(e) => setSortField(e.target.value as any)}
                          className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none font-semibold text-slate-700 text-xs shadow-2xs cursor-pointer"
                        >
                          <option value="score">Total Score</option>
                          <option value="name">Name</option>
                          <option value="grade">Grade</option>
                          <option value="dept">Dept</option>
                        </select>
                        <button
                          onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl font-bold hover:bg-slate-50 text-xs shadow-2xs cursor-pointer"
                        >
                          {sortOrder.toUpperCase()}
                        </button>
                      </div>
                    </div>

                    {/* Data Table Viewport */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left min-w-[960px] border-collapse">
                        <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3 text-center w-10">
                              <input
                                type="checkbox"
                                checked={paginatedAppraisals.length > 0 && paginatedAppraisals.every((a) => a && selectedAppraisalIds.has(a.id))}
                                onChange={handleToggleSelectAllPage}
                                className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer"
                              />
                            </th>
                            <th className={tableTokens.th}>Faculty Member</th>
                            <th className={tableTokens.th}>College / Department</th>
                            <th className={`${tableTokens.thCenter} whitespace-nowrap`} title="Category 1: Teaching, Learning & Evaluation (Max 110)">CAT 1</th>
                            <th className={`${tableTokens.thCenter} whitespace-nowrap`} title="Category 2: Co-Curricular & Outreach (Max 50)">CAT 2</th>
                            <th className={`${tableTokens.thCenter} whitespace-nowrap`} title="Category 3: Research & Publications (Max 190)">CAT 3</th>
                            <th className={`${tableTokens.thCenter} whitespace-nowrap`}>Total /350</th>
                            <th className={tableTokens.thCenter}>Grade</th>
                            <th className={tableTokens.thRight}>Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {paginatedAppraisals.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-4 py-14 text-center text-slate-400 font-medium text-sm">
                                No faculty performance records match your selected evaluation criteria.
                              </td>
                            </tr>
                          ) : (
                            paginatedAppraisals.map((rec) => {
                              if (!rec) return null;
                              const isSelectedRow = selectedAppraisalIds.has(rec.id);
                              const evalRes = evaluateAppraisal(rec, gradingConfig);
                              const isReviewed = rec.status === 'HOD_APPROVED' || rec.status === 'HOI_APPROVED' || rec.status === 'LOCKED';
                              const cat1Score = isReviewed ? evalRes.cat1Hod : evalRes.cat1Self;
                              const cat2Score = isReviewed ? evalRes.cat2Hod : evalRes.cat2Self;
                              const cat3Score = isReviewed ? evalRes.cat3Hod : evalRes.cat3Self;
                              const totalScore = evalRes.effectiveScore;

                              return (
                                <tr
                                  key={rec.id}
                                  className={`${tableTokens.tr} ${isSelectedRow ? 'bg-blue-50/40' : ''}`}
                                >
                                  <td className="px-4 py-3 text-center align-middle">
                                    <input
                                      type="checkbox"
                                      checked={isSelectedRow}
                                      onChange={() => handleToggleSelectRow(rec.id)}
                                      className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer"
                                    />
                                  </td>

                                  <td className="px-4 py-3 align-middle">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200 shadow-2xs">
                                        {rec.facultyName?.charAt(0) ?? '?'}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="font-semibold text-sm text-slate-900 leading-tight truncate">{rec.facultyName}</p>
                                        <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">{rec.empId} &bull; {rec.designation}</p>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3 align-middle">
                                    <div className="min-w-0">
                                      <p className="font-medium text-sm text-slate-900 leading-tight truncate" title={rec.department}>{rec.department}</p>
                                      <p className="text-xs text-slate-500 mt-0.5 truncate" title={rec.institution || rec.campus || 'SRMIST'}>
                                        {rec.institution || rec.campus || 'SRMIST'}
                                      </p>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3 text-center align-middle">
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200">
                                      {cat1Score}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-center align-middle">
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200">
                                      {cat2Score}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-center align-middle">
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200">
                                      {cat3Score}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-center align-middle">
                                    <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-xs shadow-2xs font-mono">
                                      {totalScore}<span className="text-slate-400 font-normal">/350</span>
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-center align-middle">
                                    <GradeBadge
                                      grade={evalRes.grade}
                                      size="sm"
                                      onClick={() => setSelectedGradeModal(evalRes.grade)}
                                    />
                                  </td>

                                  <td className="px-4 py-3 text-right align-middle">
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => setViewRecord(rec)}
                                      icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                                    >
                                      View
                                    </Button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Footer */}
                    <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <span className="text-xs font-medium text-slate-500">
                        Showing <span className="font-bold text-slate-900">{totalRecordsCount === 0 ? 0 : ((currentPage - 1) * pageSize) + 1}–{Math.min(currentPage * pageSize, totalRecordsCount)}</span> of <span className="font-bold text-slate-900">{totalRecordsCount}</span> entries
                        {selectedDept !== 'ALL' && <span className="ml-2 text-blue-600 font-semibold">· Dept: {selectedDept}</span>}
                        {selectedGrade !== 'ALL' && <span className="ml-1 text-blue-600 font-semibold">· {selectedGrade}</span>}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setCurrentPage(1)}
                          disabled={currentPage === 1}
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 disabled:opacity-30 hover:bg-slate-50 cursor-pointer shadow-2xs"
                        >
                          «
                        </button>
                        <button
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 disabled:opacity-30 hover:bg-slate-50 cursor-pointer shadow-2xs"
                        >
                          Previous
                        </button>
                        <span className="text-xs font-bold text-slate-900 px-2">
                          Page {currentPage} / {totalPages}
                        </span>
                        <button
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 disabled:opacity-30 hover:bg-slate-50 cursor-pointer shadow-2xs"
                        >
                          Next
                        </button>
                        <button
                          onClick={() => setCurrentPage(totalPages)}
                          disabled={currentPage === totalPages}
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 disabled:opacity-30 hover:bg-slate-50 cursor-pointer shadow-2xs"
                        >
                          »
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* VIEW MODE: SCHEMA MANAGER */}
        {viewMode === 'SCHEMA_MANAGER' && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs p-5 space-y-5 animate-in fade-in duration-200 overflow-y-auto flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewMode('TABLE')}
                  icon={<ArrowLeft className="w-4 h-4 text-blue-600" />}
                  className="font-bold border-slate-300 bg-white hover:bg-slate-100 shadow-2xs"
                >
                  <span>Back to Analytics</span>
                </Button>
                <div>
                  <h2 className={`${typography.h2} flex items-center gap-2`}>
                    <Sliders className="w-5 h-5 text-blue-600" /> Universal Grading Policy &amp; Criteria Management
                  </h2>
                  <p className={typography.caption}>
                    Authoritative grading thresholds &amp; criteria synchronized across Faculty, HOD, HOI, Chairman dashboards &amp; backend.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="success"
                  size="sm"
                  disabled={isSavingConfig}
                  onClick={async () => {
                    setIsSavingConfig(true);
                    try {
                      const nextCfg: GradingConfig = {
                        ...draftGradingConfig,
                        criteria: schemaCriteria,
                      };
                      if (onUpdateGradingConfig) {
                        const res = await onUpdateGradingConfig(nextCfg);
                        triggerToast(`Universal grading config saved & applied (${res?.recalculatedCount ?? 0} DB records recalculated).`);
                      } else {
                        triggerToast('Updated local grading configuration.');
                      }
                    } catch {
                      triggerToast('Failed to save universal grading configuration.', 'error');
                    } finally {
                      setIsSavingConfig(false);
                    }
                  }}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                >
                  <span>{isSavingConfig ? 'Saving & Recalculating...' : 'Save & Apply Universal Config'}</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setShowAddCriteriaModal(true)}
                  icon={<Plus className="w-4 h-4" />}
                >
                  Add Criteria Parameter
                </Button>
              </div>
            </div>

            {/* Authoritative Universal Designation Thresholds Editor */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Authoritative Designation-Tier Grade Thresholds (Max {draftGradingConfig.categoryMaxScores.total} Pts)
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  Cat I: {draftGradingConfig.categoryMaxScores.cat1} | Cat II: {draftGradingConfig.categoryMaxScores.cat2} | Cat III: {draftGradingConfig.categoryMaxScores.cat3}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(['Professor', 'Associate Professor', 'Assistant Professor'] as const).map((tier) => {
                  const tCfg = draftGradingConfig.designationThresholds[tier];
                  return (
                    <div key={tier} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-2xs">
                      <p className="text-xs font-bold text-slate-900">{tCfg.label}</p>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <label className="text-slate-500 font-semibold block mb-1">Grade A (&gt; pts)</label>
                          <input
                            type="number"
                            value={tCfg.gradeAMinExclusive}
                            min={100}
                            max={349}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraftGradingConfig((prev) => ({
                                ...prev,
                                designationThresholds: {
                                  ...prev.designationThresholds,
                                  [tier]: { ...prev.designationThresholds[tier], gradeAMinExclusive: val },
                                },
                              }));
                            }}
                            className="w-full border border-emerald-200 bg-emerald-50/40 rounded-lg px-2 py-1 font-bold text-emerald-800 outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="text-slate-500 font-semibold block mb-1">Grade B (&ge; pts)</label>
                          <input
                            type="number"
                            value={tCfg.gradeBMin}
                            min={50}
                            max={340}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraftGradingConfig((prev) => ({
                                ...prev,
                                designationThresholds: {
                                  ...prev.designationThresholds,
                                  [tier]: { ...prev.designationThresholds[tier], gradeBMin: val },
                                },
                              }));
                            }}
                            className="w-full border border-amber-200 bg-amber-50/40 rounded-lg px-2 py-1 font-bold text-amber-800 outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Grade A: &gt;{tCfg.gradeAMinExclusive} &bull; Grade B: {tCfg.gradeBMin}–{tCfg.gradeAMinExclusive} &bull; Grade C: &lt;{tCfg.gradeBMin}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500 w-8"></th>
                    <th className={`${tableTokens.th} w-[40%]`}>Criteria Parameter</th>
                    <th className={tableTokens.thCenter}>Category</th>
                    <th className={tableTokens.thCenter}>Max Points ✎</th>
                    <th className={tableTokens.thCenter}>Mandatory</th>
                    <th className={tableTokens.thCenter}>Parameter Lock</th>
                    <th className={tableTokens.thRight}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {[
                    { key: 'cat1', label: 'Category I — Teaching, Learning & Evaluation', bg: 'bg-blue-50/60 border-blue-100 text-blue-800' },
                    { key: 'cat2', label: 'Category II — Co-Curricular, Extension & Professional Development', bg: 'bg-amber-50/60 border-amber-100 text-amber-800' },
                    { key: 'cat3', label: 'Category III — Research, Publications & Academic Contributions', bg: 'bg-emerald-50/60 border-emerald-100 text-emerald-800' }
                  ].map((cat) => {
                    const catItems = (schemaCriteria || []).filter(c => c && c.category === cat.key);
                    return (
                      <React.Fragment key={cat.key}>
                        <tr className={`${cat.bg} border-y`}>
                          <td colSpan={7} className="px-4 py-3 font-bold text-xs uppercase tracking-wider">
                            {cat.label}
                          </td>
                        </tr>
                        {catItems.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-4 py-6 text-center text-slate-400 font-medium italic">
                              No parameters defined in this category.
                            </td>
                          </tr>
                        ) : (
                          catItems.map((c) => {
                            const idx = (schemaCriteria || []).findIndex((item) => item.id === c.id);
                            if (idx === -1) return null;
                            return (
                              <tr
                                key={c.id}
                                draggable={isRowDraggable === idx}
                                onDragStart={(e) => {
                                  setDraggedItemIdx(idx);
                                  e.dataTransfer.effectAllowed = 'move';
                                  const tr = e.currentTarget;
                                  setTimeout(() => {
                                    tr.style.opacity = '0.5';
                                  }, 0);
                                }}
                                onDragEnd={(e) => {
                                  setDraggedItemIdx(null);
                                  setIsRowDraggable(null);
                                  e.currentTarget.style.opacity = '1';
                                }}
                                onDragOver={(e) => e.preventDefault()}
                                onDragEnter={(e) => {
                                  if (draggedItemIdx === null || draggedItemIdx === idx) return;
                                  const draggedItem = schemaCriteria[draggedItemIdx];
                                  if (draggedItem.category !== c.category) return;

                                  setSchemaCriteria((prev) => {
                                    const newItems = [...(prev || [])];
                                    newItems.splice(draggedItemIdx, 1);
                                    newItems.splice(idx, 0, draggedItem);
                                    setDraggedItemIdx(idx);
                                    return newItems;
                                  });
                                }}
                                className={`hover:bg-slate-50 transition-colors ${draggedItemIdx === idx ? 'bg-blue-50/50 cursor-grabbing' : ''}`}
                              >
                                <td
                                  className="px-2 py-3 text-center cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 transition-colors select-none"
                                  onMouseDown={() => setIsRowDraggable(idx)}
                                  onMouseUp={() => setIsRowDraggable(null)}
                                >
                                  <GripVertical className="w-4 h-4 mx-auto" />
                                </td>

                                <td className="px-4 py-3">
                                  <p className="font-semibold text-slate-900">{c.label}</p>
                                  <p className="text-xs text-slate-400 mt-0.5">{c.description}</p>
                                </td>

                                <td className="px-3 py-3 text-center">
                                  <span className="text-xs font-semibold px-2.5 py-1 rounded-md uppercase bg-slate-100 text-slate-700 border border-slate-200">
                                    {c.category ? c.category.toUpperCase() : 'CAT1'}
                                  </span>
                                </td>

                                <td className="px-3 py-3 text-center">
                                  <input
                                    type="number"
                                    value={c.maxScore}
                                    min={1}
                                    max={200}
                                    onChange={(e) => handleUpdateMaxScore(c.id, Number(e.target.value))}
                                    className="w-16 text-center font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1 outline-none"
                                  />
                                </td>

                                <td className="px-3 py-3 text-center">
                                  <button
                                    onClick={() => {
                                      setSchemaCriteria((prev) =>
                                        (prev || []).map((item) => (item.id === c.id ? { ...item, isRequired: !item.isRequired } : item))
                                      );
                                      triggerToast(`Toggled parameter requirement.`);
                                    }}
                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${c.isRequired ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                                      }`}
                                  >
                                    {c.isRequired ? 'Mandatory' : 'Optional'}
                                  </button>
                                </td>

                                <td className="px-3 py-3 text-center">
                                  <button
                                    onClick={() => handleToggleLock(c.id)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${c.isLocked ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      }`}
                                  >
                                    {c.isLocked ? <Lock className="w-3 h-3 text-rose-600" /> : <Unlock className="w-3 h-3 text-emerald-600" />}
                                    {c.isLocked ? 'Locked' : 'Active'}
                                  </button>
                                </td>

                                <td className="px-4 py-3 text-right">
                                  {c.isCustom ? (
                                    <button
                                      onClick={() => {
                                        setSchemaCriteria((prev) => (prev || []).filter((item) => item.id !== c.id));
                                        triggerToast(`Deleted custom criteria '${c.label}'`);
                                      }}
                                      className="text-rose-600 font-semibold text-xs p-1 hover:text-rose-800 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400 font-mono">NAAC Standard</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>

      {/* ── ADD CRITERIA MODAL ── */}
      {showAddCriteriaModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" /> Add Evaluation Parameter
              </h2>
              <button
                onClick={() => setShowAddCriteriaModal(false)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Category */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Category Selection</label>
                <select
                  value={newCriteriaCategory}
                  onChange={(e) => setNewCriteriaCategory(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="cat1">Category I — Teaching, Learning & Evaluation</option>
                  <option value="cat2">Category II — Co-Curricular & Professional Activities</option>
                  <option value="cat3">Category III — Research & Publications</option>
                </select>
              </div>

              {/* Label */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Parameter Name</label>
                <input
                  type="text"
                  placeholder="e.g. Guest Lectures Organised"
                  value={newCriteriaLabel}
                  onChange={(e) => setNewCriteriaLabel(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Max Score */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Maximum Points</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={newCriteriaMaxScore}
                  onChange={(e) => setNewCriteriaMaxScore(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Mandatory */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="newCriteriaMandatory"
                  checked={newCriteriaMandatory}
                  onChange={(e) => setNewCriteriaMandatory(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="newCriteriaMandatory" className="font-semibold text-slate-700 cursor-pointer select-none">
                  Mandatory Parameter (Must be filled by faculty)
                </label>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Brief Description / Guideline</label>
                <textarea
                  placeholder="Provide instructions or compliance requirements for the HOD/HOI..."
                  value={newCriteriaDesc}
                  onChange={(e) => setNewCriteriaDesc(e.target.value)}
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowAddCriteriaModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleAddCriteria}
              >
                Add Field
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── GRADE DETAIL MODAL ── */}
      {selectedGradeModal && (
        <GradeDetailModal
          grade={selectedGradeModal}
          appraisals={filteredAppraisals}
          gradingConfig={gradingConfig}
          onClose={() => setSelectedGradeModal(null)}
          onSelectRecord={(rec) => {
            setSelectedGradeModal(null);
            setViewRecord(rec);
          }}
        />
      )}

      {/* ── FULL FACULTY APPRAISAL VIEW MODAL ── */}
      {viewRecord && (
        <FullAppraisalModal
          record={viewRecord}
          autoPrint={isAutoPrintFullForm}
          gradingConfig={gradingConfig}
          onClose={() => {
            setViewRecord(null);
            setIsAutoPrintFullForm(false);
          }}
        />
      )}

      {/* ── PENDING SUBMISSIONS DETAILED MODAL ── */}
      {showPendingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className={typography.h3}>Pending Faculty Submissions ({pendingSubmissionsData.total})</h3>
                <p className="text-xs text-slate-500">
                  {pendingSubmissionsData.notSubmitted} Not Submitted (Draft) &bull; {pendingSubmissionsData.awaitingHod} Submitted (Awaiting HOD Review)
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
                value={pendingDeptFilter}
                onChange={(e) => setPendingDeptFilter(e.target.value)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-none"
              >
                <option value="ALL">All Departments ({pendingSubmissionsData.depts.length})</option>
                {pendingSubmissionsData.depts.map((d) => <option key={d} value={d}>{d}</option>)}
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
                    <th className="px-4 py-2.5 font-bold text-slate-600 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingSubmissionsData.list
                    .filter((a) => {
                      if (pendingDeptFilter !== 'ALL' && a.department !== pendingDeptFilter) return false;
                      if (pendingStatusFilter !== 'ALL' && a.status !== pendingStatusFilter) return false;
                      return true;
                    })
                    .map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {a.facultyName} <span className="text-slate-400 font-mono">({a.empId})</span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{a.department}</td>
                        <td className="px-4 py-2.5 text-slate-600">{a.designation}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={a.status} size="sm" />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setShowPendingModal(false);
                              setViewRecord(a);
                            }}
                          >
                            View Record
                          </Button>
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
