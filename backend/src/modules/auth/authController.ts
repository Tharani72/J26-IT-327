import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from '../../config/supabase.js';
import { sendOTPEmail } from '../../utils/mailer.js';

const JWT_SECRET = process.env.JWT_SECRET || 'omnisign_secret_key';

// 🌟 ළමයි 4 දෙනාගේ Module Parts 4 සඳහා Fixed Admin Logins (අලුතින් එකතු කළ කොටස)
const MODULE_ADMINS = [
  { identifier: "gaze@admin.lk", password: "gaze123", name: "Gaze Interaction Admin", module: "gaze-interaction", unique_id: "ADM-GAZE" },
  { identifier: "hand@admin.lk", password: "hand123", name: "Hand Assessment Admin", module: "hand-assessment", unique_id: "ADM-HAND" },
  { identifier: "glove@admin.lk", password: "glove123", name: "Smart Glove Admin", module: "smart-glove", unique_id: "ADM-GLOVE" },
  { identifier: "tutor@admin.lk", password: "tutor123", name: "Tutor Analytics Admin", module: "tutor-analytics", unique_id: "ADM-TUTOR" },
];

// 1. පාසල් 30 ම ලබා ගැනීම (Dropdown එකට)
export const getSchools = async (req: Request, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('schools')
      .select('school_code, school_name, district, province')
      .order('school_name', { ascending: true });

    if (error) throw error;
    return res.status(200).json({ success: true, schools: data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 2. OTP එකක් Generate කර Email එකට යැවීම (Teacher & Parent සඳහා)
export const sendOTP = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    // ඉලක්කම් 6ක OTP එකක් සෑදීම
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // විනාඩි 10ක් වලංගුයි

    // Database එකේ Save කිරීම
    await supabase.from('email_otps').insert({
      email,
      otp_code: otp,
      expires_at: expiresAt.toISOString(),
      is_used: false,
    });

    await sendOTPEmail(email, otp);
    return res.status(200).json({ success: true, message: 'OTP කේතය ඔබගේ ඊමේල් ලිපිනයට යවන ලදී', otp });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 3. User Registration (Student, Teacher, Parent)
export const registerUser = async (req: Request, res: Response) => {
  try {
    const { role, fullName, email, mobile, age, schoolCode, studentUniqueId, password, otp } = req.body;

    if (!role || !fullName) {
      return res.status(400).json({ message: 'අවශ්‍ය සියලු තොරතුරු ඇතුළත් කරන්න' });
    }

    // --- STUDENT REGISTRATION ---
    if (role === 'student') {
      if (!schoolCode) {
        return res.status(400).json({ message: 'කරුණාකර විශේෂ පාසල තෝරන්න' });
      }

      const { data, error } = await supabase
        .from('profiles')
        .insert({
          role: 'student',
          full_name: fullName,
          school_code: schoolCode,
          age: age ? parseInt(age) : null,
          is_verified: true,
        })
        .select('unique_id, full_name, role, school_code')
        .single();

      if (error) throw error;

      return res.status(201).json({
        success: true,
        message: 'ශිෂ්‍ය ගිණුම සාර්ථකව නිර්මාණය විය!',
        user: data,
      });
    }

    // --- TEACHER & PARENT REGISTRATION ---
    if (!email || !password || !otp) {
      return res.status(400).json({ message: 'Email, Password සහ OTP අනිවාර්ය වේ' });
    }

    // OTP Verify කිරීම
    const { data: otpData } = await supabase
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('otp_code', otp)
      .eq('is_used', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!otpData) {
      return res.status(400).json({ message: 'වැරදි හෝ කල් ඉකුත් වූ OTP කේතයකි!' });
    }

    await supabase.from('email_otps').update({ is_used: true }).eq('id', otpData.id);

    const hashedPassword = await bcrypt.hash(password, 10);

    // TEACHER
    if (role === 'teacher') {
      if (!schoolCode) return res.status(400).json({ message: 'කරුණාකර ඔබගේ පාසල තෝරන්න' });

      const { data: teacher, error } = await supabase
        .from('profiles')
        .insert({
          role: 'teacher',
          full_name: fullName,
          email,
          mobile,
          school_code: schoolCode,
          password_hash: hashedPassword,
          is_verified: true,
        })
        .select('unique_id, full_name, role, school_code, email')
        .single();

      if (error) throw error;

      return res.status(201).json({
        success: true,
        message: 'ගුරු ගිණුම සාර්ථකව නිර්මාණය විය!',
        user: teacher,
      });
    }

    // PARENT
    if (role === 'parent') {
      if (!studentUniqueId) {
        return res.status(400).json({ message: 'දරුවාගේ Unique Student ID එක අනිවාර්ය වේ' });
      }

      const { data: student } = await supabase
        .from('profiles')
        .select('unique_id, full_name, school_code')
        .eq('unique_id', studentUniqueId.trim().toUpperCase())
        .eq('role', 'student')
        .single();

      if (!student) {
        return res.status(404).json({ message: 'මෙම Unique ID එක සහිත ශිෂ්‍යයෙකු පද්ධතියේ හමු නොවීය!' });
      }

      const { data: parent, error: parentError } = await supabase
        .from('profiles')
        .insert({
          role: 'parent',
          full_name: fullName,
          email,
          mobile,
          password_hash: hashedPassword,
          is_verified: true,
        })
        .select('unique_id, full_name, role, email')
        .single();

      if (parentError) throw parentError;

      await supabase.from('parent_students').insert({
        parent_unique_id: parent.unique_id,
        student_unique_id: student.unique_id,
      });

      return res.status(201).json({
        success: true,
        message: `දෙමාපිය ගිණුම සෑදුණි! ${student.full_name} සමඟ සාර්ථකව සම්බන්ධ විය.`,
        user: parent,
      });
    }
  } catch (err: any) {
    console.error('Registration error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 4. User Login (Student, Teacher, Parent, Admin)
export const loginUser = async (req: Request, res: Response) => {
  try {
    const { role, identifier, password } = req.body;

    // --- 🌟 ADMIN / MODULE ADMIN LOGIN (අලුතින් එකතු කළ කොටස) ---
    if (role === 'admin') {
      const foundAdmin = MODULE_ADMINS.find(
        (adm) => adm.identifier === identifier && adm.password === password
      );

      if (!foundAdmin) {
        return res.status(401).json({ success: false, message: 'වැරදි Module Admin Email හෝ Password එකකි!' });
      }

      const token = jwt.sign(
        { unique_id: foundAdmin.unique_id, role: 'admin', module: foundAdmin.module, full_name: foundAdmin.name },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(200).json({
        success: true,
        token,
        user: {
          unique_id: foundAdmin.unique_id,
          full_name: foundAdmin.name,
          email: foundAdmin.identifier,
          role: 'admin',
          module: foundAdmin.module,
        },
      });
    }

    // --- STUDENT LOGIN (Unique ID හෝ නම මඟින්) ---
    if (role === 'student') {
      const { data: student, error } = await supabase
        .from('profiles')
        .select('unique_id, full_name, role, school_code, age')
        .or(`unique_id.eq.${identifier},full_name.ilike.%${identifier}%`)
        .eq('role', 'student')
        .limit(1)
        .single();

      if (error || !student) {
        return res.status(404).json({ success: false, message: 'ශිෂ්‍යයා සොයාගත නොහැකි විය. කරුණාකර ID එක පරීක්ෂා කරන්න.' });
      }

      return res.status(200).json({
        success: true,
        message: `ආයුබෝවන් ${student.full_name}!`,
        user: student,
      });
    }

    // --- TEACHER & PARENT LOGIN (Email + Password) ---
    const { data: user, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', identifier)
      .eq('role', role)
      .single();

    if (error || !user) {
      return res.status(404).json({ success: false, message: 'ගිණුමක් හමු නොවීය. කරුණාකර විද්‍යුත් තැපෑල පරීක්ෂා කරන්න.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash || '');
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'මුරපදය (Password) වැරදියි!' });
    }

    const token = jwt.sign(
      { id: user.id, unique_id: user.unique_id, role: user.role, school_code: user.school_code },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(200).json({
      success: true,
      token,
      user: {
        unique_id: user.unique_id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        school_code: user.school_code,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 5. ගුරුවරයාගේ පාසලේ සියලුම සිසුන් සහ Parent-Student දත්ත ලබා ගැනීම
export const getTeacherDashboardData = async (req: Request, res: Response) => {
  try {
    const { schoolCode } = req.params;
    if (!schoolCode) return res.status(400).json({ message: 'School code is required' });

    const { data: students, error: studentError } = await supabase
      .from('profiles')
      .select('*')
      .eq('school_code', schoolCode)
      .eq('role', 'student');

    if (studentError) throw studentError;

    return res.status(200).json({ success: true, students });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// 6. දෙමාපියන්ට සම්බන්ධ කර ඇති දරුවාගේ විස්තර ලබා ගැනීම
export const getParentDashboardData = async (req: Request, res: Response) => {
  try {
    const { parentUniqueId } = req.params;
    if (!parentUniqueId) return res.status(400).json({ message: 'Parent ID is required' });

    const { data: relations, error: relError } = await supabase
      .from('parent_students')
      .select('student_unique_id')
      .eq('parent_unique_id', parentUniqueId);

    if (relError) throw relError;

    if (!relations || relations.length === 0) {
      return res.status(200).json({ success: true, students: [] });
    }

    const studentIds = relations.map((r) => r.student_unique_id);

    const { data: students, error: studError } = await supabase
      .from('profiles')
      .select('*')
      .in('unique_id', studentIds);

    if (studError) throw studError;

    return res.status(200).json({ success: true, students });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
};