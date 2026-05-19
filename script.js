const app = {
    currentUser: null,
    timerInterval: null,
    activeChallenge: null, // Store active challenge locally
    completedChallenges: [], // Store completed locally
    
    // Elements
    views: {
        auth: document.getElementById('auth-view'),
        setup: document.getElementById('setup-view'),
        dashboard: document.getElementById('dashboard-view')
    },
    
    // Initialize application
    async init() {
        const storedUser = localStorage.getItem('coding_app_current_user');
        if (storedUser) {
            this.currentUser = storedUser;
            await this.loadUserData();
        } else {
            this.showView('auth');
        }
        
        // Save timer progress on window close to avoid losing data
        window.addEventListener('beforeunload', () => {
            if (this.timerInterval && this.activeChallenge) {
                // We use a synchronous XHR or sendBeacon in beforeunload for reliability, 
                // but standard fetch sometimes works. We'll use keepalive.
                fetch(`/api/challenges/${this.activeChallenge.id}`, {
                    method: 'PUT',
                    keepalive: true,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        currentDay: this.activeChallenge.currentDay,
                        timerSeconds: this.activeChallenge.timerSeconds,
                        lastUpdatedDate: this.activeChallenge.lastUpdatedDate,
                        status: this.activeChallenge.status
                    })
                });
            }
        });
    },

    // --- View Management ---
    showView(viewName) {
        Object.values(this.views).forEach(view => {
            view.classList.remove('active');
            view.classList.add('hidden');
        });
        this.views[viewName].classList.remove('hidden');
        this.views[viewName].classList.add('active');
    },

    switchAuthTab(tab) {
        document.getElementById('tab-login').classList.toggle('active', tab === 'login');
        document.getElementById('tab-register').classList.toggle('active', tab === 'register');
        const btn = document.getElementById('auth-submit-btn');
        btn.textContent = tab === 'login' ? 'Login' : 'Register';
    },

    // --- Backend API Helpers ---
    mapChallengeFromDB(dbChallenge) {
        return {
            id: dbChallenge.id,
            totalDays: dbChallenge.total_days,
            hoursPerDay: Number(dbChallenge.hours_per_day),
            description: dbChallenge.description,
            currentDay: dbChallenge.current_day,
            timerSeconds: dbChallenge.timer_seconds,
            lastUpdatedDate: dbChallenge.last_updated_date,
            startDate: dbChallenge.start_date,
            status: dbChallenge.status
        };
    },

    async loadUserData() {
        try {
            const res = await fetch(`/api/users/${this.currentUser}`);
            const data = await res.json();
            
            if (data.activeChallenge) {
                this.activeChallenge = this.mapChallengeFromDB(data.activeChallenge);
            } else {
                this.activeChallenge = null;
            }
            
            if (data.completed) {
                this.completedChallenges = data.completed.map(c => this.mapChallengeFromDB(c));
            } else {
                this.completedChallenges = [];
            }
            
            await this.checkDailyReset();
            await this.checkAuth();
        } catch (e) {
            console.error('Failed to load user data', e);
            this.logout();
        }
    },

    async updateChallengeProgress() {
        if (!this.activeChallenge || !this.activeChallenge.id) return;
        try {
            await fetch(`/api/challenges/${this.activeChallenge.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentDay: this.activeChallenge.currentDay,
                    timerSeconds: this.activeChallenge.timerSeconds,
                    lastUpdatedDate: this.activeChallenge.lastUpdatedDate,
                    status: this.activeChallenge.status
                })
            });
        } catch (e) {
            console.error('Failed to update progress', e);
        }
    },

    // --- Authentication ---
    async handleAuth(e) {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value; 
        const isLogin = document.getElementById('tab-login').classList.contains('active');

        if (!username) return;

        try {
            if (isLogin) {
                const res = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);
                await this.login(username);
            } else {
                const res = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);
                await this.login(username);
            }
        } catch (error) {
            alert(error.message);
        }
    },

    async login(username) {
        this.currentUser = username;
        localStorage.setItem('coding_app_current_user', username);
        await this.loadUserData();
    },

    async logout() {
        if (this.timerInterval) {
            await this.pauseTimer();
        }
        this.currentUser = null;
        this.activeChallenge = null;
        this.completedChallenges = [];
        localStorage.removeItem('coding_app_current_user');
        document.getElementById('username').value = '';
        document.getElementById('password').value = '';
        this.showView('auth');
    },

    async checkAuth() {
        if (this.currentUser) {
            if (this.activeChallenge && this.activeChallenge.status === 'active') {
                this.showView('dashboard');
                this.updateDashboardUI();
            } else {
                this.showView('setup');
            }
        } else {
            this.showView('auth');
        }
    },

    // --- Challenge State ---
    async handleSetup(e) {
        e.preventDefault();
        const days = parseInt(document.getElementById('days').value);
        const hours = parseFloat(document.getElementById('hours').value);
        const description = document.getElementById('description').value.trim();

        try {
            const res = await fetch('/api/challenges', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: this.currentUser,
                    totalDays: days,
                    hoursPerDay: hours,
                    description: description,
                    startDate: new Date().toDateString(),
                    lastUpdatedDate: new Date().toDateString()
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            
            this.activeChallenge = this.mapChallengeFromDB(data);
            this.showView('dashboard');
            this.updateDashboardUI();
        } catch (error) {
            alert('Failed to start challenge: ' + error.message);
        }
    },

    async checkDailyReset() {
        if (!this.activeChallenge) return;

        const today = new Date().toDateString();
        if (this.activeChallenge.lastUpdatedDate !== today) {
            // A new day has started
            this.activeChallenge.currentDay++;
            this.activeChallenge.timerSeconds = 0; // Reset time to 0
            this.activeChallenge.lastUpdatedDate = today;

            // Check if challenge is completed
            if (this.activeChallenge.currentDay > this.activeChallenge.totalDays) {
                this.activeChallenge.status = 'completed';
                await this.updateChallengeProgress(); // Save completion state
                this.completedChallenges.push(this.activeChallenge);
                this.activeChallenge = null;
                this.showView('setup');
                return;
            }

            // Save reset state
            await this.updateChallengeProgress();
        }
    },

    // --- Timer Logic ---
    async startTimer() {
        if (this.timerInterval) return;
        
        if (!this.activeChallenge) return;

        const targetSeconds = this.activeChallenge.hoursPerDay * 3600;
        
        if (this.activeChallenge.timerSeconds >= targetSeconds) {
            alert('You have already reached your goal for today!');
            return;
        }

        document.getElementById('btn-start').disabled = true;
        document.getElementById('btn-pause').disabled = false;

        this.timerInterval = setInterval(() => {
            this.activeChallenge.timerSeconds++;
            
            // Auto stop when goal reached
            if (this.activeChallenge.timerSeconds >= targetSeconds) {
                this.activeChallenge.timerSeconds = targetSeconds;
                this.pauseTimer(); // Will also save progress to DB
                this.updateDashboardUI();
                alert('Congratulations! You reached your daily goal!');
                return;
            }

            this.updateDashboardUI();
        }, 1000);
    },

    async pauseTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
            document.getElementById('btn-start').disabled = false;
            document.getElementById('btn-pause').disabled = true;
            
            // Save progress to DB when paused to avoid heavy API usage
            await this.updateChallengeProgress();
        }
    },

    formatTime(totalSeconds) {
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        return [h, m, s].map(v => v < 10 ? "0" + v : v).join(":");
    },

    // --- UI Updates ---
    updateDashboardUI() {
        const challenge = this.activeChallenge;
        if (!challenge) return;

        // Headers
        document.getElementById('dash-day-progress').textContent = `Day ${challenge.currentDay} of ${challenge.totalDays}`;
        document.getElementById('dash-description').textContent = challenge.description;
        document.getElementById('daily-goal-text').textContent = `Daily Goal: ${challenge.hoursPerDay} Hours`;

        // Timer Display
        document.getElementById('timer-display').textContent = this.formatTime(challenge.timerSeconds);

        // Timer Ring Animation
        const targetSeconds = challenge.hoursPerDay * 3600;
        const progress = Math.min(challenge.timerSeconds / targetSeconds, 1);
        const circle = document.querySelector('.active-ring');
        const circumference = 2 * Math.PI * 110; // r=110
        
        // Update stroke dash array and offset
        circle.style.strokeDasharray = `${circumference} ${circumference}`;
        const offset = circumference - progress * circumference;
        circle.style.strokeDashoffset = offset;

        // Button state if goal reached
        if (challenge.timerSeconds >= targetSeconds) {
            document.getElementById('btn-start').disabled = true;
            document.getElementById('btn-pause').disabled = true;
            if(this.timerInterval) this.pauseTimer();
        }

        this.updateStatsUI();
    },

    updateStatsUI() {
        const completed = this.completedChallenges || [];
        
        document.getElementById('stat-completed-challenges').textContent = completed.length;
        
        const list = document.getElementById('completed-challenges-list');
        list.innerHTML = '';
        
        if (completed.length === 0) {
            list.innerHTML = '<li><span style="color:var(--text-secondary)">No completed challenges yet. Keep coding!</span></li>';
        } else {
            completed.forEach(c => {
                const li = document.createElement('li');
                li.innerHTML = `
                    ${c.description} (${c.totalDays} Days)
                    <span class="date">Completed</span>
                `;
                list.appendChild(li);
            });
        }
    }
};

// Initialize the app when the DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
