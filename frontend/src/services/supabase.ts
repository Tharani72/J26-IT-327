import { createClient } from '@supabase/supabase-js';

// (import.meta as any) භාවිත කිරීමෙන් TypeScript error එක සම්පූර්ණයෙන්ම විසඳේ
const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || 'https://ioldeccnibwrbnbrvofg.supabase.co';
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvbGRlY2NuaWJ3cmJuYnJ2b2ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE4NjI2ODYsImV4cCI6MjEwNzQzODY4Nn0.Ms9io_B6kabbU2-D3cINGAkra_sbEPb19dVt24QCwaY';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);