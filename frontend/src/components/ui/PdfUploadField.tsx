'use client';

import React, { useRef, useState } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, ExternalLink, Loader2, X } from 'lucide-react';

interface PdfUploadFieldProps {
  value: string;
  onChange: (url: string) => void;
  facultyId?: string;
  criterionKey?: string;
  disabled?: boolean;
  label?: string;
}

export const PdfUploadField: React.FC<PdfUploadFieldProps> = ({
  value,
  onChange,
  facultyId = 'faculty',
  criterionKey = 'proof',
  disabled = false,
  label = 'Document Proof (PDF ≤ 1MB)',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset state
    setErrorMsg(null);

    // Validate PDF
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMsg('Only PDF files (.pdf) are allowed.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate 1MB limit
    const MAX_SIZE = 1 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      const msg = `File exceeds 1MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please upload a PDF under 1MB.`;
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
      formData.append('criterionKey', criterionKey);

      const res = await fetch('/api/upload-proof', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Upload failed');
      }

      onChange(data.url);
    } catch (err: any) {
      console.error('PDF upload error:', err);
      setErrorMsg(err?.message || 'Failed to upload PDF proof.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setErrorMsg(null);
  };

  const hasFile = Boolean(value && value !== 'NA');

  return (
    <div className="w-full space-y-1">
      {label && (
        <label className="text-xs text-slate-500 font-semibold uppercase tracking-wide block">
          {label}
        </label>
      )}

      <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
        {/* Hidden native input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileSelect}
          disabled={disabled || isUploading}
          className="hidden"
        />

        {/* Upload Button / Trigger */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isUploading}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-2xs ${
            hasFile
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-blue-400'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
          title="Upload PDF Proof (Max 1MB)"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span>Uploading...</span>
            </>
          ) : hasFile ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Change PDF</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Upload PDF</span>
            </>
          )}
        </button>

        {/* View / Open PDF Link */}
        {hasFile && (
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-xs min-w-0">
            <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 font-medium underline flex items-center gap-1 truncate max-w-[140px] sm:max-w-[200px]"
              title="Click to open verified PDF proof in new tab"
            >
              <span>View PDF</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            {!disabled && (
              <button
                type="button"
                onClick={handleClear}
                className="text-slate-400 hover:text-rose-600 ml-1 p-0.5 rounded cursor-pointer transition-colors"
                title="Remove attached PDF"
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
