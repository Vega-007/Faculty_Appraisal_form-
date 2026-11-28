import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseSecretKey = process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabaseAdmin = (supabaseUrl && supabaseSecretKey)
  ? createClient(supabaseUrl, supabaseSecretKey)
  : null;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const facultyId = (formData.get('facultyId') as string) || 'general';
    const criterionKey = (formData.get('criterionKey') as string) || 'proof';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Check file type: only PDF allowed
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json({ error: 'Only PDF documents (.pdf) are allowed' }, { status: 400 });
    }

    // Check size limit: 1MB (1 * 1024 * 1024 bytes)
    const MAX_SIZE = 1 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds 1MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please upload a PDF under 1MB.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sanitizedKey = criterionKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    const timestamp = Date.now();
    const cleanFileName = `${facultyId}/${sanitizedKey}_${timestamp}.pdf`;

    // Upload to Supabase Storage bucket 'proof-documents'
    if (supabaseAdmin) {
      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from('proof-documents')
        .upload(cleanFileName, buffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (!uploadError && uploadData) {
        const { data: pubData } = supabaseAdmin.storage
          .from('proof-documents')
          .getPublicUrl(cleanFileName);

        return NextResponse.json({
          success: true,
          url: pubData.publicUrl,
          fileName: file.name,
          size: file.size,
        });
      }

      console.warn('Supabase storage upload error:', uploadError);
    }

    // Fallback: Data URL if storage unavailable
    const base64 = buffer.toString('base64');
    const dataUrl = `data:application/pdf;base64,${base64}`;
    return NextResponse.json({
      success: true,
      url: dataUrl,
      fileName: file.name,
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
