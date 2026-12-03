import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://kcdpdimclrmjjveanhfl.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtjZHBkaW1jbHJtamp2ZWFuaGZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzEyMTQsImV4cCI6MjExMTQ0NzIxNH0.meJi1CaaWEcNeRHzANj2it5iaVCBaP7Y9QXAKXVGdDo';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
