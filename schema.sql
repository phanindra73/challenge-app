-- Create the users table
CREATE TABLE public.users (
    username TEXT PRIMARY KEY,
    password TEXT NOT NULL
);

-- Create the challenges table
CREATE TABLE public.challenges (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT REFERENCES public.users(username) ON DELETE CASCADE,
    description TEXT NOT NULL,
    total_days INTEGER NOT NULL,
    hours_per_day NUMERIC NOT NULL,
    current_day INTEGER DEFAULT 1,
    timer_seconds INTEGER DEFAULT 0,
    start_date TEXT,
    last_updated_date TEXT,
    status TEXT DEFAULT 'active' -- can be 'active' or 'completed'
);

-- Note: We disable RLS (Row Level Security) for this simple setup 
-- since we are interacting with Supabase directly from our backend server using the Anon Key.
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges DISABLE ROW LEVEL SECURITY;
