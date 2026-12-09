'use client';

import React, { useRef, useState } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, ExternalLink, Loader2, X } from 'lucide-react';
import {
  buildStandardizedFileName,
  deriveAcademicYear,
  isSupportedDocumentFile,
  MAX_UPLOAD_SIZE_BYTES,
} from '@/lib/fileNaming';

interface PdfUploadFieldProps {
  value: string;
  onChange: (url: string, standardizedFileName?: string) => void;
  facultyId?: string;
  facultyName?: string;
  department?: string;
  documentType?: string;
  academicYear?: string;
  criterionKey?: string;
  disabled?: boolean;
  label?: string;
  storedFileName?: string;
}

export const PdfUploadField: React.FC<PdfUploadFieldProps> = ({
  value,
  onChange,
  facultyId = 'EMP000',
  facultyName = 'Faculty',
  department = 'Dept',
  documentType,
  academicYear,
  criterionKey = 'proof',
  disabled = false,
  label = 'Document Proof (PDF/DOC/JPG/PNG ≤ 1MB)',
  storedFileName,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(storedFileName || null);

  const effectiveDocType = documentType || criterionKey || 'SupportingDocument';
  const effectiveAy = academicYear || deriveAcademicYear();

  const extractDisplayFileName = (urlStr: string): string => {
    if (uploadedName) return uploadedName;
    if (storedFileName) return storedFileName;
    if (!urlStr || urlStr.startsWith('data:')) {
      return buildStandardizedFileName({
        empId: facultyId,
        facultyName,
        department,
        documentType: effectiveDocType,
        academicYear: effectiveAy,
        originalFileName: 'document.pdf',
      });
    }
    try {
      const cleanPath = urlStr.split('?')[0];
      const lastSeg = cleanPath.split('/').pop();
      if (lastSeg) return decodeURIComponent(lastSeg);
    } catch {
      // ignore
    }
    return 'Attached Document';
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);

    if (!isSupportedDocumentFile(file.name, file.type)) {
      const msg = 'Unsupported file type. Allowed formats: PDF, DOC, DOCX, JPG, PNG.';
      setErrorMsg(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      const msg = `File exceeds 1MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please upload a file under 1MB.`;
      setErrorMsg(msg);
      if (typeof window !== 'undefined') {
        window.alert(msg);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('facultyId', facultyId);
      formData.append('facultyName', facultyName);
      formData.append('department', department);
      formData.append('documentType', effectiveDocType);
      formData.append('academicYear', effectiveAy);
      formData.append('criterionKey', criterionKey);

      const res = await fetch('/api/upload-proof', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Upload failed');
      }

      const finalName =
        data.fileName ||
        buildStandardizedFileName({
          empId: facultyId,
          facultyName,
          department,
          documentType: effectiveDocType,
          academicYear: effectiveAy,
          originalFileName: file.name,
        });

      setUploadedName(finalName);
      onChange(data.url, finalName);
    } catch (err: any) {
      console.error('Document upload error:', err);
      setErrorMsg(err?.message || 'Failed to upload document.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setUploadedName(null);
    onChange('', undefined);
    setErrorMsg(null);
  };

  const hasFile = Boolean(value && value !== 'NA');
  const displayName = hasFile ? extractDisplayFileName(value) : '';

  return (
    <div className="w-full space-y-1">
      {label && (
        <label className="text-xs text-slate-500 font-semibold uppercase tracking-wide block">
          {label}
        </label>
      )}

      <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
          onChange={handleFileSelect}
          disabled={disabled || isUploading}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isUploading}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-2xs shrink-0 ${
            hasFile
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-blue-400'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
          title="Upload Proof (PDF, DOC, DOCX, JPG, PNG — Max 1MB)"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span>Uploading...</span>
            </>
          ) : hasFile ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Change File</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Upload Proof</span>
            </>
          )}
        </button>

        {hasFile && (
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-xs min-w-0">
            <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 font-medium underline flex items-center gap-1 truncate max-w-[180px] sm:max-w-[260px]"
              title={displayName}
            >
              <span className="truncate">{displayName}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            {!disabled && (
              <button
                type="button"
                onClick={handleClear}
                className="text-slate-400 hover:text-rose-600 ml-1 p-0.5 rounded cursor-pointer transition-colors"
                title="Remove attached file"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1 mt-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
