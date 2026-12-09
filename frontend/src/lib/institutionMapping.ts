/**
 * SRMIST Institutional Faculty Definitions and Department Mappings
 * 
 * 4 Institutional Faculty Units:
 * 1. Faculty of Liberal Arts and Business Studies (FLABS)
 * 2. Faculty of Engineering & Technology (E&T)
 * 3. Faculty of Management
 * 4. SEAD (School of Environment, Architecture & Design)
 */

export type InstitutionalFacultyKey = 'FSH' | 'ET' | 'MANAGEMENT' | 'BARCH';

export interface InstitutionalFacultyOption {
  key: InstitutionalFacultyKey;
  code: string;
  name: string;
  shortName: string;
  description: string;
  badge: string;
  colorScheme: {
    primary: string;
    border: string;
    badgeBg: string;
    badgeText: string;
    gradient: string;
  };
}

export const INSTITUTIONAL_FACULTIES: InstitutionalFacultyOption[] = [
  {
    key: 'FSH',
    code: 'FLABS',
    name: 'Faculty of Liberal Arts and Business Studies (FLABS)',
    shortName: 'FLABS',
    description: 'Liberal Arts, Sciences, Computer Applications, Commerce, Media & Business Studies',
    badge: 'FLABS • Liberal Arts & Business',
    colorScheme: {
      primary: 'blue',
      border: 'border-blue-200 hover:border-blue-500',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-700 border-blue-200',
      gradient: 'from-blue-600 to-indigo-700',
    },
  },
  {
    key: 'ET',
    code: 'E&T',
    name: 'Faculty of Engineering & Technology',
    shortName: 'E&T',
    description: 'Computing, Electronics, Mechanical, Civil, Biomedical & Automation',
    badge: 'Engineering & Tech',
    colorScheme: {
      primary: 'indigo',
      border: 'border-indigo-200 hover:border-indigo-500',
      badgeBg: 'bg-indigo-50',
      badgeText: 'text-indigo-700 border-indigo-200',
      gradient: 'from-indigo-600 to-violet-700',
    },
  },
  {
    key: 'MANAGEMENT',
    code: 'Management',
    name: 'Faculty of Management',
    shortName: 'Management',
    description: 'Business Administration, Executive Leadership & Management Studies',
    badge: 'Management Studies',
    colorScheme: {
      primary: 'emerald',
      border: 'border-emerald-200 hover:border-emerald-500',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700 border-emerald-200',
      gradient: 'from-emerald-600 to-teal-700',
    },
  },
  {
    key: 'BARCH',
    code: 'SEAD',
    name: 'SEAD (School of Environment, Architecture & Design)',
    shortName: 'SEAD',
    description: 'School of Environment, Architecture, Interior Design & Urban Planning',
    badge: 'SEAD • Architecture & Design',
    colorScheme: {
      primary: 'amber',
      border: 'border-amber-200 hover:border-amber-500',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-700 border-amber-200',
      gradient: 'from-amber-600 to-orange-700',
    },
  },
];

const FSH_DEPARTMENTS = new Set([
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
  'Master of Computer Applications',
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

const ET_DEPARTMENTS = new Set([
  'Computer Science & Engineering (CSE)',
  'Artificial Intelligence (AI)',
  'Electronics & Communication Engineering (ECE)',
  'Electrical & Electronics Engineering (EEE)',
  'Information Technology (IT)',
  'Biomedical Engineering (BME)',
  'Civil Engineering',
  'Mechanical Engineering',
  'Automobile Engineering',
  'Robotics & Automation',
  'Computer Science & Business Systems (CSBS)',
  'Cyber Security',
  'Electronics & Instrumentation Engineering (EIE)',
  'Artificial Intelligence & Data Science (AI & DS)',
  'Artificial Intelligence & Machine Learning (AI & ML)',
]);

/**
 * Determine which institutional faculty a department belongs to.
 */
export function getInstitutionalFacultyForDepartment(department: string): InstitutionalFacultyKey {
  if (!department) return 'ET';
  const trimmed = department.trim();

  if (trimmed === 'Management Studies' || trimmed.toLowerCase().includes('management')) {
    return 'MANAGEMENT';
  }
  if (trimmed === 'SEAD' || trimmed.toLowerCase().includes('architecture') || trimmed.toLowerCase().includes('b.arch')) {
    return 'BARCH';
  }
  if (FSH_DEPARTMENTS.has(trimmed)) {
    return 'FSH';
  }
  if (ET_DEPARTMENTS.has(trimmed)) {
    return 'ET';
  }

  // Substring checks for variations
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('commerce') ||
    lower.includes('bca') ||
    lower.includes('mca') ||
    lower.includes('b.sc') ||
    lower.includes('viscom') ||
    lower.includes('fashion') ||
    lower.includes('film') ||
    lower.includes('tamil') ||
    lower.includes('hindi') ||
    lower.includes('english') ||
    lower.includes('biotech')
  ) {
    return 'FSH';
  }

  return 'ET';
}

/**
 * Validates whether a faculty profile is allowed to login under the selected institutional faculty.
 * Chairman has overarching access to all institutions.
 */
export function validateInstitutionAccess(
  selectedFaculty: InstitutionalFacultyKey,
  userDepartment: string,
  userRole: string,
  userInstitution?: string
): { allowed: boolean; actualFaculty?: InstitutionalFacultyKey; actualFacultyName?: string } {
  // Chairman has overarching access across all 4 institutions
  if (userRole === 'ADMIN_CHAIRMAN') {
    return { allowed: true };
  }

  // HOI has access across departments under their institution
  if (userRole === 'HOI') {
    return { allowed: true };
  }

  // Verification committee has overarching quality review access
  if (userRole === 'VERIFICATION_COMMITTEE') {
    return { allowed: true };
  }

  const actualKey = getInstitutionalFacultyForDepartment(userDepartment);
  const allowed = actualKey === selectedFaculty;
  const actualObj = INSTITUTIONAL_FACULTIES.find((f) => f.key === actualKey);

  return {
    allowed,
    actualFaculty: actualKey,
    actualFacultyName: actualObj?.name || actualKey,
  };
}
