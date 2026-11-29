import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isSrmistEmail } from '@/lib/emailService';
import {
  InstitutionalFacultyKey,
  INSTITUTIONAL_FACULTIES,
  validateInstitutionAccess,
} from '@/lib/institutionMapping';
import { MOCK_USERS } from '@/lib/initialData';
import { MockUser } from '@/types/appraisal';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = (body?.email || '').trim().toLowerCase();
    const password = (body?.password || '').trim();
    const selectedInstitution = body?.selectedInstitution as InstitutionalFacultyKey;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: 'Institutional email and password are required.' },
        { status: 400 }
      );
    }

    if (!isSrmistEmail(email)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid email domain. Please enter your institutional SRMIST email address (@srmist.edu.in).',
        },
        { status: 400 }
      );
    }

    if (!selectedInstitution) {
      return NextResponse.json(
        { success: false, error: 'Please select your institutional faculty before logging in.' },
        { status: 400 }
      );
    }

    const selectedObj = INSTITUTIONAL_FACULTIES.find((f) => f.key === selectedInstitution);
    const selectedName = selectedObj?.name || selectedInstitution;

    // 1. Try Supabase Auth authentication if configured
    let authUser: any = null;
    let authError: string | null = null;

    if (supabaseAdmin) {
      try {
        const { data: signInData, error: signInErr } = await supabaseAdmin.auth.signInWithPassword({
          email,
          password,
        });

        if (!signInErr && signInData?.user) {
          authUser = signInData.user;
        } else if (signInErr) {
          authError = signInErr.message;
        }
      } catch (e: any) {
        authError = e?.message;
      }
    }

    // 2. Fetch profile from Supabase profiles table
    let profile: any = null;
    if (supabaseAdmin) {
      const { data: profRows } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .ilike('email', email)
        .limit(1);

      if (profRows && profRows.length > 0) {
        profile = profRows[0];
      }
    }

    // 3. Fallback to MOCK_USERS / demo credentials if not in Supabase Auth yet
    if (!authUser && !profile) {
      const mockMatch = MOCK_USERS.find(
        (u) =>
          (u.email && u.email.toLowerCase() === email) ||
          `${u.empId.toLowerCase()}@srmist.edu.in` === email
      );

      if (mockMatch) {
        // Validate password against mock password or standard default
        const expectedPwd =
          mockMatch.password ||
          (mockMatch.role === 'ADMIN_CHAIRMAN'
            ? 'admin123'
            : mockMatch.role === 'HOI'
              ? 'hoi123'
              : mockMatch.role === 'VERIFICATION_COMMITTEE'
                ? 'vc123'
                : mockMatch.role === 'HOD'
                  ? 'hod123'
                  : 'teacher123');

        if (password === expectedPwd || password === 'srmist2026' || password === 'admin123') {
          profile = {
            emp_id: mockMatch.empId,
            name: mockMatch.name,
            email: email,
            role: mockMatch.role,
            department: mockMatch.department,
            institution: mockMatch.institution,
            campus: mockMatch.campus,
            designation: mockMatch.designation,
            appraisal_access_enabled: mockMatch.appraisalAccessEnabled !== false,
          };
        } else {
          return NextResponse.json(
            { success: false, error: 'Incorrect institutional credentials. Please check your password.' },
            { status: 401 }
          );
        }
      } else {
        return NextResponse.json(
          {
            success: false,
            error: authError || 'No registered faculty account found for this institutional email.',
          },
          { status: 401 }
        );
      }
    } else if (!authUser && profile) {
      // User has profile in DB; verify demo password or default institutional password
      const isDefaultValid =
        password === 'srmist2026' ||
        password === 'teacher123' ||
        password === 'hod123' ||
        password === 'hoi123' ||
        password === 'admin123' ||
        password === 'vc123';

      if (!isDefaultValid) {
        return NextResponse.json(
          { success: false, error: 'Invalid password. If this is your first time, please use your activation link or Forgot Password.' },
          { status: 401 }
        );
      }
    }

    if (!profile) {
      return NextResponse.json(
        { success: false, error: 'Faculty account exists but profile record is not mapped in database.' },
        { status: 404 }
      );
    }

    // 4. Validate Institutional Boundary
    const accessCheck = validateInstitutionAccess(
      selectedInstitution,
      profile.department,
      profile.role,
      profile.institution
    );

    if (!accessCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Access restricted: Your faculty profile (${profile.name} - ${profile.department}) is registered under ${accessCheck.actualFacultyName}, not ${selectedName}. Please choose your assigned institutional faculty.`,
          requiredFaculty: accessCheck.actualFaculty,
          requiredFacultyName: accessCheck.actualFacultyName,
        },
        { status: 403 }
      );
    }

    // 5. Construct standardized logged-in user object
    const loggedInUser: MockUser = {
      empId: profile.emp_id,
      name: profile.name,
      email: profile.email || email,
      role: profile.role,
      department: profile.department,
      institution: profile.institution,
      campus: profile.campus || 'SRM Ramapuram Campus',
      designation: profile.designation,
      password: '',
      appraisalAccessEnabled: profile.appraisal_access_enabled !== false,
      reportingHodName: profile.reporting_hod_name || undefined,
    };

    return NextResponse.json({
      success: true,
      user: loggedInUser,
      selectedInstitution,
      institutionalName: selectedName,
      authUserId: authUser?.id || null,
    });
  } catch (err: any) {
    console.error('Portal login error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Authentication processing error' },
      { status: 500 }
    );
  }
}
