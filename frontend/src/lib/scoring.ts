import {
  AppraisalRecord,
  CategoryIScores,
  CategoryIIScores,
  CategoryIIIScores,
  Designation,
  DesignationTier,
  GradingConfig,
  GradeType,
} from '@/types/appraisal';

/**
 * Authoritative SRMIST API 2025 Universal Grading Configuration.
 * Single source of truth shared across Faculty, HOD, HOI, Chairman dashboards and backend APIs.
 */
export const DEFAULT_GRADING_CONFIG: GradingConfig = {
  version: '2025.1',
  categoryMaxScores: {
    cat1: 110,
    cat2: 50,
    cat3: 190,
    total: 350,
  },
  designationThresholds: {
    Professor: {
      gradeAMinExclusive: 275,
      gradeBMin: 210,
      label: 'Professor / Professor & Head / HOD',
    },
    'Associate Professor': {
      gradeAMinExclusive: 255,
      gradeBMin: 190,
      label: 'Associate Professor',
    },
    'Assistant Professor': {
      gradeAMinExclusive: 240,
      gradeBMin: 175,
      label: 'Assistant Professor',
    },
  },
  updatedBy: 'SRMIST Official API 2025 Policy',
};

/**
 * Normalizes any real-world academic designation string into one of the three official SRMIST grading tiers.
 */
export function normalizeDesignationTier(designation?: Designation | string): DesignationTier {
  const d = (designation || '').toLowerCase().trim();
  if (d.includes('associate') || d.includes('assosiative')) {
    return 'Associate Professor';
  }
  if (
    (d.includes('professor') && !d.includes('assistant') && !d.includes('assistnat')) ||
    d.includes('head of department') ||
    d === 'hod' ||
    d === 'hoi'
  ) {
    return 'Professor';
  }
  return 'Assistant Professor';
}

export function getTierThresholds(designation?: Designation | string, config: GradingConfig = DEFAULT_GRADING_CONFIG) {
  const tier = normalizeDesignationTier(designation);
  const cfg = config.designationThresholds[tier] || DEFAULT_GRADING_CONFIG.designationThresholds[tier];
  const aMinExclusive = cfg.gradeAMinExclusive;
  const bMin = cfg.gradeBMin;
  return {
    tier,
    label: cfg.label,
    gradeAMinExclusive: aMinExclusive,
    gradeBMin: bMin,
    gradeALabel: `> ${aMinExclusive} Pts`,
    gradeBLabel: `${bMin} – ${aMinExclusive} Pts`,
    gradeCLabel: `< ${bMin} Pts`,
  };
}

/**
 * Calculates Category I self score and HOD score totals with max score caps.
 */
export function calculateCategory1(cat1?: CategoryIScores, config: GradingConfig = DEFAULT_GRADING_CONFIG) {
  if (!cat1) return { selfTotal: 0, hodTotal: 0 };
  const cap = config?.categoryMaxScores?.cat1 ?? 110;

  const selfTotal = Math.min(
    cap,
    (cat1.teachingLoad?.selfScore ?? 0) +
      (cat1.eContent?.selfScore ?? 0) +
      (cat1.innovativePedagogy?.selfScore ?? 0) +
      (cat1.remedialTeaching?.selfScore ?? 0) +
      (cat1.examDuties?.selfScore ?? 0) +
      (cat1.moocDevelopment?.selfScore ?? 0) +
      (cat1.nptelCompletion?.selfScore ?? 0) +
      (cat1.certifications?.selfScore ?? 0) +
      (cat1.examResults?.selfScore ?? 0) +
      (cat1.copoAttainment?.selfScore ?? 0) +
      (cat1.industryConnect?.selfScore ?? 0) +
      (cat1.studentGuiding?.selfScore ?? 0) +
      (cat1.deptContribution?.selfScore ?? 0)
  );

  const hodTotal = Math.min(
    cap,
    (cat1.teachingLoad?.hodScore ?? 0) +
      (cat1.eContent?.hodScore ?? 0) +
      (cat1.innovativePedagogy?.hodScore ?? 0) +
      (cat1.remedialTeaching?.hodScore ?? 0) +
      (cat1.examDuties?.hodScore ?? 0) +
      (cat1.moocDevelopment?.hodScore ?? 0) +
      (cat1.nptelCompletion?.hodScore ?? 0) +
      (cat1.certifications?.hodScore ?? 0) +
      (cat1.examResults?.hodScore ?? 0) +
      (cat1.copoAttainment?.hodScore ?? 0) +
      (cat1.industryConnect?.hodScore ?? 0) +
      (cat1.studentGuiding?.hodScore ?? 0) +
      (cat1.deptContribution?.hodScore ?? 0)
  );

  return { selfTotal: Number(selfTotal.toFixed(1)), hodTotal: Number(hodTotal.toFixed(1)) };
}

/**
 * Calculates Category II self score and HOD score totals with max score caps.
 */
export function calculateCategory2(cat2?: CategoryIIScores, config: GradingConfig = DEFAULT_GRADING_CONFIG) {
  if (!cat2) return { selfTotal: 0, hodTotal: 0 };
  const cap = config?.categoryMaxScores?.cat2 ?? 50;

  const selfTotal = Math.min(
    cap,
    (cat2.communityService?.selfScore ?? 0) +
      (cat2.professionCommittees?.selfScore ?? 0) +
      (cat2.workshopsWebinars?.selfScore ?? 0) +
      (cat2.fdpAttended?.selfScore ?? 0) +
      (cat2.professionalMemberships?.selfScore ?? 0) +
      (cat2.intlEventsOrganized?.selfScore ?? 0) +
      (cat2.natlEventsOrganized?.selfScore ?? 0) +
      (cat2.stateEventsOrganized?.selfScore ?? 0) +
      (cat2.lecturesChaired?.selfScore ?? 0) +
      (cat2.brandBuilding?.selfScore ?? 0) +
      (cat2.conferencePapers?.selfScore ?? 0)
  );

  const hodTotal = Math.min(
    cap,
    (cat2.communityService?.hodScore ?? 0) +
      (cat2.professionCommittees?.hodScore ?? 0) +
      (cat2.workshopsWebinars?.hodScore ?? 0) +
      (cat2.fdpAttended?.hodScore ?? 0) +
      (cat2.professionalMemberships?.hodScore ?? 0) +
      (cat2.intlEventsOrganized?.hodScore ?? 0) +
      (cat2.natlEventsOrganized?.hodScore ?? 0) +
      (cat2.stateEventsOrganized?.hodScore ?? 0) +
      (cat2.lecturesChaired?.hodScore ?? 0) +
      (cat2.brandBuilding?.hodScore ?? 0) +
      (cat2.conferencePapers?.hodScore ?? 0)
  );

  return { selfTotal: Number(selfTotal.toFixed(1)), hodTotal: Number(hodTotal.toFixed(1)) };
}

/**
 * Calculates Category III self score and HOD score totals with max score caps.
 */
export function calculateCategory3(cat3?: CategoryIIIScores, config: GradingConfig = DEFAULT_GRADING_CONFIG) {
  if (!cat3) return { selfTotal: 0, hodTotal: 0 };
  const cap = config?.categoryMaxScores?.cat3 ?? 190;

  // Journal calculation — only count rows with a paper title entered
  let journalScore = 0;
  (cat3.journals || []).forEach((j) => {
    if (!j?.title?.trim()) return;
    const idxStr = (j.indexing || '').toLowerCase();
    const qStr = (j.quartile || '').toUpperCase();
    let base = 5;
    if (idxStr === 'sci' || idxStr.includes('sci') || idxStr.includes('web of science')) {
      if (qStr === 'Q1') base = 15;
      else if (qStr === 'Q2') base = 10;
      else if (qStr === 'Q3' || qStr === 'Q4') base = 7.5;
      else base = 10;
    } else if (idxStr.includes('scopus')) {
      if (idxStr.includes('q1') || qStr === 'Q1') base = 10;
      else base = 5;
    } else {
      base = 2;
    }

    let score = base;
    const ap = j.authorPosition || 'First';
    if (ap !== 'First' && ap !== 'Corresponding' && ap !== 'Supervisor') {
      score = base / Math.max(1, j.numberOfAuthors || 1);
    }
    j.calculatedScore = Number(score.toFixed(2));
    journalScore += j.calculatedScore;
  });
  journalScore = Math.min(50, journalScore);

  // Scopus citations calculation
  let citationScore = 0;
  const totalCitations = (cat3.citationsScopus || []).reduce((acc, c) => acc + (c?.citationCount || 0), 0);
  if (totalCitations > 300) citationScore = 25;
  else if (totalCitations >= 200) citationScore = 15;
  else if (totalCitations >= 100) citationScore = 10;
  else if (totalCitations >= 50) citationScore = 5;
  else if (totalCitations > 0) citationScore = 2;

  // Q1 Citations calculation
  let q1CitationScore = 0;
  const q1Citations = (cat3.citationsQ1 || []).reduce((acc, c) => acc + (c?.q1CitationCount || 0), 0);
  if (q1Citations > 200) q1CitationScore = 25;
  else if (q1Citations >= 101) q1CitationScore = 20;
  else if (q1Citations >= 51) q1CitationScore = 15;
  else if (q1Citations >= 26) q1CitationScore = 10;
  else if (q1Citations >= 10) q1CitationScore = 5;

  // Consultancy calculation
  let consultancyScore = 0;
  const totalConsultancy = (cat3.consultancy || []).reduce((acc, c) => acc + (c?.amountReceived || 0), 0);
  if (totalConsultancy > 200000) consultancyScore = 10;
  else if (totalConsultancy >= 100000) consultancyScore = 8;
  else if (totalConsultancy >= 25000) consultancyScore = 5;
  else if (totalConsultancy >= 10000) consultancyScore = 3;

  // Patents — only count rows with a title
  let patentScore = 0;
  (cat3.patents || []).forEach((p) => {
    if (!p?.title?.trim()) return;
    patentScore += p.status === 'Granted' ? 10 : 5;
  });
  patentScore = Math.min(20, patentScore);

  // PhD Guidance — only count rows with a scholar name
  let phdScore = 0;
  (cat3.phdSupervisionTable || []).forEach((phd) => {
    if (!phd?.scholarName?.trim()) return;
    if (phd.status === 'Registered') phdScore += 3;
    else if (phd.mode === 'Full-Time') phdScore += 7.5;
    else phdScore += 5;
  });
  phdScore = Math.min(15, phdScore);

  // Research Awards — only count rows with an award title
  const filledAwards = (cat3.researchAwardsTable || []).filter((a) => a?.awardTitle?.trim()?.length > 0);
  const awardsScore = Math.min(5, filledAwards.length * 5);

  // Funded Projects — only count rows with a project title
  let fundedScore = 0;
  (cat3.fundedProjects || []).forEach((fp) => {
    if (!fp?.projectTitle?.trim()) return;
    if (fp.status === 'Submitted') {
      fundedScore += 1;
    } else {
      let base = 2;
      if (fp.amountSanctioned > 2000000) base = 15;
      else if (fp.amountSanctioned >= 501000) base = 10;
      else if (fp.amountSanctioned >= 100001) base = 5;

      const creditMultiplier = fp.role === 'PI' ? 1.0 : 0.75;
      fundedScore += base * creditMultiplier;
    }
  });
  fundedScore = Math.min(15, fundedScore);

  // Industry Use Case — only count rows with a title
  let useCaseScore = 0;
  (cat3.industryUseCases || []).forEach((uc) => {
    if (!uc?.title?.trim()) return;
    let multiplier = 1.0;
    if (uc.role === 'Co-PI') multiplier = 0.75;
    else if (uc.role === 'Team Member') multiplier = 0.5;
    useCaseScore += 20 * multiplier;
  });
  useCaseScore = Math.min(25, useCaseScore);

  const selfTotal = Number(
    Math.min(
      cap,
      journalScore +
        citationScore +
        q1CitationScore +
        consultancyScore +
        patentScore +
        phdScore +
        awardsScore +
        fundedScore +
        useCaseScore
    ).toFixed(1)
  );

  const hodTotalRaw =
    typeof cat3.totalHodScore === 'number' && cat3.totalHodScore > 0 ? cat3.totalHodScore : selfTotal;

  return { selfTotal, hodTotal: Number(Math.min(cap, hodTotalRaw).toFixed(1)) };
}

/**
 * Calculates grade based on normalized designation tier and total score using the universal GradingConfig.
 */
export function calculateGrade(
  designation: Designation | string,
  totalScore: number,
  config: GradingConfig = DEFAULT_GRADING_CONFIG
): GradeType {
  const { gradeAMinExclusive, gradeBMin } = getTierThresholds(designation, config);
  if (totalScore > gradeAMinExclusive) return 'Grade A';
  if (totalScore >= gradeBMin) return 'Grade B';
  return 'Grade C';
}

/**
 * Single Authoritative Evaluation Engine used across Faculty, HOD, HOI, Chairman dashboards & Backend APIs.
 * Guarantees that any appraisal produces the exact same score breakdown and Grade regardless of role/view.
 */
export function evaluateAppraisal(
  record: AppraisalRecord,
  config: GradingConfig = DEFAULT_GRADING_CONFIG
) {
  const totalCap = config?.categoryMaxScores?.total ?? 350;
  const c1 = calculateCategory1(record?.cat1, config);
  const c2 = calculateCategory2(record?.cat2, config);
  const c3 = calculateCategory3(record?.cat3, config);

  const selfScoreTotal = Number(Math.min(totalCap, c1.selfTotal + c2.selfTotal + c3.selfTotal).toFixed(1));
  const hodScoreTotal = Number(Math.min(totalCap, c1.hodTotal + c2.hodTotal + c3.hodTotal).toFixed(1));

  const isHodReviewed =
    record?.status === 'HOD_APPROVED' ||
    record?.status === 'HOI_APPROVED' ||
    record?.status === 'LOCKED';

  const effectiveScore = isHodReviewed ? hodScoreTotal : selfScoreTotal;
  const grade = calculateGrade(record?.designation, effectiveScore, config);
  const thresholds = getTierThresholds(record?.designation, config);

  return {
    cat1Self: c1.selfTotal,
    cat1Hod: c1.hodTotal,
    cat2Self: c2.selfTotal,
    cat2Hod: c2.hodTotal,
    cat3Self: c3.selfTotal,
    cat3Hod: c3.hodTotal,
    selfScoreTotal,
    hodScoreTotal,
    effectiveScore,
    grade,
    thresholds,
  };
}
