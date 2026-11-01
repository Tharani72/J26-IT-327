import { createClient } from '@supabase/supabase-js';
import { GloveStatusPayload, PracticeAttemptPayload } from './types.js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || 'https://ioldeccnibwrbnbrvofg.supabase.co';
const supabaseKey = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvbGRlY2NuaWJ3cmJuYnJ2b2ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE4NjI2ODYsImV4cCI6MjEwNzQzODY4Nn0.Ms9io_B6kabbU2-D3cINGAkra_sbEPb19dVt24QCwaY';

const supabase = createClient(supabaseUrl, supabaseKey);

export class SmartGloveService {
  
  // 1. Device Heartbeat & Battery Update
  async updateDeviceStatus(status: GloveStatusPayload) {
    const { data, error } = await supabase
      .from('glove_device_status')
      .upsert({
        device_id: status.deviceId || 'glove-01',
        is_connected: status.isConnected,
        battery_level: status.batteryLevel,
        current_mode: status.currentMode,
        last_ping: new Date().toISOString()
      }, { onConflict: 'device_id' })
      .select();

    if (error) throw error;
    return data;
  }

  // 2. Fetch Live Device Status
  async getDeviceStatus(deviceId: string = 'glove-01') {
    const { data, error } = await supabase
      .from('glove_device_status')
      .select('*')
      .eq('device_id', deviceId)
      .maybeSingle(); // 🟢 .single() වෙනුවට .maybeSingle() දැමීමෙන් 0 rows error එක නැතිවේ

    if (error) throw error;

    // Database එකේ තාම row එකක් නැත්නම් Default දත්තයක් return කිරීම
    if (!data) {
      return {
        device_id: deviceId,
        is_connected: true,
        battery_level: 95,
        current_mode: 'idle'
      };
    }

    return data;
  }

  // 3. Get Student Progress (Dashboard එකට අකුරු වල Progress ලබාදීම)
  async getStudentProgress(studentId: string = 'kavisa-01') {
    const { data, error } = await supabase
      .from('student_sign_progress')
      .select('*')
      .eq('student_id', studentId);

    if (error) throw error;
    return data;
  }

  // 4. Get Target Reference Angles for a specific Sign
  async getSignReferenceAngles(signId: string) {
    const { data, error } = await supabase
      .from('sign_reference_angles')
      .select('*')
      .eq('sign_id', signId);

    if (error) throw error;
    return data;
  }

  // 5. Save Teacher Reference Angle (From SignCalibrationTool)
  async saveSignReference(payload: any) {
    const { data, error } = await supabase
      .from('sign_reference_angles')
      .insert([payload])
      .select();

    if (error) throw error;
    return data;
  }

  // 6. Get Evaluation Stats (GloveEvaluationPage එකට)
  async getEvaluationStats() {
    const { data, error } = await supabase
      .from('practice_session_logs')
      .select('*');

    if (error) throw error;
    return data;
  }

  // 7. Record Practice Attempt (Validates Angles & Child Safety)
  async recordPracticeAttempt(payload: PracticeAttemptPayload) {
    // 🛡️ Server-Side Safety Validation: Angles strictly between 0 and 85
    const validatedAngles = {
      thumb: Math.min(85, Math.max(0, payload.angles.thumb)),
      index: Math.min(85, Math.max(0, payload.angles.index)),
      middle: Math.min(85, Math.max(0, payload.angles.middle)),
      ring: Math.min(85, Math.max(0, payload.angles.ring)),
      little: Math.min(85, Math.max(0, payload.angles.little)),
    };

    const earnedStars = payload.accuracy >= 85 ? 3 : payload.accuracy >= 60 ? 2 : payload.accuracy >= 40 ? 1 : 0;

    // A. Insert into detailed logs
    const { error: logError } = await supabase
      .from('practice_session_logs')
      .insert({
        student_id: payload.studentId,
        letter_id: payload.letterId,
        letter_char: payload.letterChar,
        accuracy: payload.accuracy,
        session_duration_seconds: payload.sessionDurationSecs,
        assistance_time_ms: payload.assistanceDurationMs,
        muscle_state: payload.muscleState,
      });

    if (logError) throw logError;

    // B. Upsert student letter progress
    const { error: progressError } = await supabase
      .from('student_sign_progress')
      .upsert({
        student_id: payload.studentId,
        letter_id: payload.letterId,
        letter_char: payload.letterChar,
        progress: Math.min(100, Math.round(payload.accuracy)),
        stars: earnedStars,
        accuracy: payload.accuracy,
        time_spent_seconds: payload.sessionDurationSecs,
        updated_at: new Date().toISOString()
      }, { onConflict: 'student_id, letter_id' });

    if (progressError) throw progressError;

    // C. Update Student Profile practice time
    const { data: profile } = await supabase
      .from('student_profiles')
      .select('*')
      .eq('student_id', payload.studentId)
      .single();

    if (profile) {
      await supabase
        .from('student_profiles')
        .update({
          total_practice_seconds: (profile.total_practice_seconds || 0) + payload.sessionDurationSecs,
          total_stars: (profile.total_stars || 0) + earnedStars,
          last_active: new Date().toISOString()
        })
        .eq('student_id', payload.studentId);
    }

    return { success: true, earnedStars, validatedAngles };
  }
}

export const smartGloveService = new SmartGloveService();