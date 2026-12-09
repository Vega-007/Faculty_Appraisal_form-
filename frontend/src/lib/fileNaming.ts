/**
 * Standardized File Naming Utility for SRMIST Faculty Appraisal System
 *
 * Format: EmployeeID_FacultyName_Department_DocumentType_AcademicYear.<ext>
 * Example: 12345_Agusthiyar_MCA_ResearchPublication_2026-27.pdf
 */

export const ALLOWED_UPLOAD_EXTENSIONS = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'] as const;
export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export const MAX_UPLOAD_SIZE_BYTES = 1 * 1024 * 1024; // 1MB

/**
 * Sanitizes a segment by removing titles/punctuation and keeping alphanumeric + hyphens.
 */
export function sanitizeSegment(raw: string, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s*/i, '')
    .replace(/&/g, 'And')
    .replace(/[^a-zA-Z0-9-]+/g, '')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

/**
 * Derives Academic Year string (e.g. "2026-27") from monthYear (e.g. "January 2026") or current date.
 */
export function deriveAcademicYear(monthYear?: string): string {
  if (monthYear) {
    const match = monthYear.match(/\b(20\d{2})\b/);
    if (match) {
      const startYear = parseInt(match[1], 10);
      const nextShort = String((startYear + 1) % 100).padStart(2, '0');
      return `${startYear}-${nextShort}`;
    }
  }
  const now = new Date();
  const y = now.getFullYear();
  const nextShort = String((y + 1) % 100).padStart(2, '0');
  return `${y}-${nextShort}`;
}

/**
 * Extracts and validates the lowercase file extension.
 */
export function getSafeExtension(originalFileName: string): string {
  const parts = (originalFileName || '').split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'pdf';
  return ext || 'pdf';
}

export function isSupportedDocumentFile(fileName: string, mimeType?: string): boolean {
  const ext = getSafeExtension(fileName);
  const extOk = (ALLOWED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext);
  if (!mimeType) return extOk;
  return extOk || ALLOWED_UPLOAD_MIME_TYPES.has(mimeType.toLowerCase());
}

/**
 * Builds the standardized filename:
 * EmployeeID_FacultyName_Department_DocumentType_AcademicYear[.uniqueSuffix].ext
 */
export function buildStandardizedFileName(params: {
  empId?: string;
  facultyName?: string;
  department?: string;
  documentType?: string;
  academicYear?: string;
  originalFileName: string;
  uniqueSuffix?: string;
}): string {
  const emp = sanitizeSegment(params.empId || '', 'EMP000');
  const name = sanitizeSegment(params.facultyName || '', 'Faculty');
  const dept = sanitizeSegment(params.department || '', 'Dept');
  const docType = sanitizeSegment(params.documentType || '', 'SupportingDocument');
  const ay = sanitizeSegment(params.academicYear || deriveAcademicYear(), '2026-27');
  const ext = getSafeExtension(params.originalFileName);

  const base = `${emp}_${name}_${dept}_${docType}_${ay}`;
  if (params.uniqueSuffix) {
    const safeSuffix = params.uniqueSuffix.replace(/[^a-zA-Z0-9_-]/g, '');
    return `${base}_${safeSuffix}.${ext}`;
  }
  return `${base}.${ext}`;
}
