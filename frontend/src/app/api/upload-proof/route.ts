import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  buildStandardizedFileName,
  deriveAcademicYear,
  isSupportedDocumentFile,
  MAX_UPLOAD_SIZE_BYTES,
} from '@/lib/fileNaming';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseSecretKey = process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabaseAdmin = (supabaseUrl && supabaseSecretKey)
  ? createClient(supabaseUrl, supabaseSecretKey)
  : null;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const facultyId = (formData.get('facultyId') as string) || 'EMP000';
    const facultyName = (formData.get('facultyName') as string) || 'Faculty';
    const department = (formData.get('department') as string) || 'Department';
    const documentType = (formData.get('documentType') as string) || (formData.get('criterionKey') as string) || 'SupportingDocument';
    const academicYear = (formData.get('academicYear') as string) || deriveAcademicYear();

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Validate supported formats: PDF, DOC, DOCX, JPG, PNG
    if (!isSupportedDocumentFile(file.name, file.type)) {
      return NextResponse.json(
        { error: 'Unsupported file format. Allowed formats: PDF, DOC, DOCX, JPG, PNG.' },
        { status: 400 }
      );
    }

    // Check size limit: 1MB (1 * 1024 * 1024 bytes)
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File size exceeds 1MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please upload a file under 1MB.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const standardizedFileName = buildStandardizedFileName({
      empId: facultyId,
      facultyName,
      department,
      documentType,
      academicYear,
      originalFileName: file.name,
    });

    // Ensure unique storage path to avoid duplicate overwrite while preserving standardized filename
    const uniqueFolder = `${facultyId}/${Date.now()}`;
    const storagePath = `${uniqueFolder}/${standardizedFileName}`;

    // Upload to Supabase Storage bucket 'proof-documents'
    if (supabaseAdmin) {
      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from('proof-documents')
        .upload(storagePath, buffer, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (!uploadError && uploadData) {
        const { data: pubData } = supabaseAdmin.storage
          .from('proof-documents')
          .getPublicUrl(storagePath);

        return NextResponse.json({
          success: true,
          url: pubData.publicUrl,
          fileName: standardizedFileName,
          originalFileName: file.name,
          size: file.size,
        });
      }

      console.warn('Supabase storage upload error:', uploadError);
    }

    // Fallback: Data URL if storage unavailable
    const base64 = buffer.toString('base64');
    const mime = file.type || 'application/pdf';
    const dataUrl = `data:${mime};base64,${base64}`;
    return NextResponse.json({
      success: true,
      url: dataUrl,
      fileName: standardizedFileName,
      originalFileName: file.name,
      size: file.size,
    });
  } catch (error: any) {
    console.error('File upload failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Upload processing failed' },
      { status: 500 }
    );
  }
}
