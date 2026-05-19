require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// --- Auth Endpoints ---
app.post('/api/auth/register', async (req, res) => {
    const { username, password } = req.body;
    
    // Check if user exists
    const { data: existingUser } = await supabase
        .from('users')
        .select('username')
        .eq('username', username)
        .single();
        
    if (existingUser) {
        return res.status(400).json({ error: 'Username already exists' });
    }
    
    // Create user
    const { data, error } = await supabase
        .from('users')
        .insert([{ username, password }]);
        
    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true });
});

app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;
    
    const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .eq('username', username)
        .single();
        
    if (error || !user) {
        return res.status(401).json({ error: 'Invalid username' });
    }
    
    if (user.password !== password) {
        return res.status(401).json({ error: 'Invalid password' });
    }
    
    res.json({ success: true });
});

// --- User Data Endpoints ---
app.get('/api/users/:username', async (req, res) => {
    const { username } = req.params;
    
    // Get active challenge
    const { data: activeChallenge } = await supabase
        .from('challenges')
        .select('*')
        .eq('username', username)
        .eq('status', 'active')
        .single();
        
    // Get completed challenges
    const { data: completedChallenges } = await supabase
        .from('challenges')
        .select('*')
        .eq('username', username)
        .eq('status', 'completed');
        
    res.json({
        activeChallenge: activeChallenge || null,
        completed: completedChallenges || []
    });
});

// --- Challenge Endpoints ---
app.post('/api/challenges', async (req, res) => {
    const { username, totalDays, hoursPerDay, description, startDate, lastUpdatedDate } = req.body;
    
    // Invalidate any existing active challenges just in case
    await supabase
        .from('challenges')
        .update({ status: 'completed' })
        .eq('username', username)
        .eq('status', 'active');
        
    const { data, error } = await supabase
        .from('challenges')
        .insert([{
            username,
            description,
            total_days: totalDays,
            hours_per_day: hoursPerDay,
            current_day: 1,
            timer_seconds: 0,
            start_date: startDate,
            last_updated_date: lastUpdatedDate,
            status: 'active'
        }])
        .select()
        .single();
        
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Update challenge progress (Timer Tick / Daily Reset)
app.put('/api/challenges/:id', async (req, res) => {
    const { id } = req.params;
    const { currentDay, timerSeconds, lastUpdatedDate, status } = req.body;
    
    const { data, error } = await supabase
        .from('challenges')
        .update({
            current_day: currentDay,
            timer_seconds: timerSeconds,
            last_updated_date: lastUpdatedDate,
            status: status || 'active'
        })
        .eq('id', id)
        .select()
        .single();
        
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
        console.log(`Connected to Supabase`);
    });
}

module.exports = app;
