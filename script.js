// ===== Pomodoro Clock =====

const DEFAULT_SETTINGS = {
    work: 25,        // minutes
    short: 5,        // minutes
    long: 15,        // minutes
    interval: 4,     // pomodoros before a long break
    autoStart: false,
    sound: true,
    notify: false
};

const MODE_LABELS = {
    work: 'Time to focus!',
    short: 'Time for a short break!',
    long: 'Time for a long break!'
};

const MODE_COLORS = {
    work: '#d95550',
    short: '#4c9195',
    long: '#457ca3'
};

// ---- Persistent state ----
function loadSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem('pomodoro_settings'));
        return { ...DEFAULT_SETTINGS, ...(saved || {}) };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

function saveSettings() {
    localStorage.setItem('pomodoro_settings', JSON.stringify(settings));
}

function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function loadCompleted() {
    try {
        const saved = JSON.parse(localStorage.getItem('pomodoro_stats'));
        return saved && saved.date === todayKey() ? saved.count : 0;
    } catch {
        return 0;
    }
}

function saveCompleted() {
    localStorage.setItem('pomodoro_stats', JSON.stringify({ date: todayKey(), count: completedToday }));
}

let settings = loadSettings();
let completedToday = loadCompleted();

// ---- Timer state ----
let mode = 'work';
let pomodoroCount = 0;          // work sessions finished in the current cycle
let totalSeconds = settings.work * 60;
let remaining = totalSeconds;   // seconds left (used while paused)
let endTime = null;             // timestamp (ms) when running
let timerInterval = null;

// ---- DOM ----
const timerDiv = document.getElementById('timer');
const statusDiv = document.getElementById('status');
const progressBar = document.getElementById('progress_bar');
const startBtn = document.getElementById('start_btn');
const stopBtn = document.getElementById('stop_btn');
const resetBtn = document.getElementById('reset_btn');
const skipBtn = document.getElementById('skip_btn');
const randomBtn = document.getElementById('random_btn');
const modeTabs = document.querySelectorAll('.mode-tab');
const completedSpan = document.getElementById('completed_count');
const clearStatsBtn = document.getElementById('clear_stats');

function formatTime(secs) {
    const minutes = Math.floor(secs / 60);
    const seconds = secs % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function durationFor(m) {
    return settings[m] * 60;
}

function render() {
    const text = formatTime(remaining);
    timerDiv.textContent = text;
    document.title = `${text} — ${mode === 'work' ? 'Focus' : 'Break'}`;

    const done = totalSeconds > 0 ? (totalSeconds - remaining) / totalSeconds : 0;
    progressBar.style.width = `${Math.min(100, Math.max(0, done * 100))}%`;

    const sessionNo = mode === 'work' ? pomodoroCount + 1 : Math.max(1, pomodoroCount);
    statusDiv.textContent = `#${sessionNo} — ${MODE_LABELS[mode]}`;
    completedSpan.textContent = completedToday;

    modeTabs.forEach(tab => tab.classList.toggle('active', tab.dataset.mode === mode));
    document.documentElement.style.setProperty('--accent', MODE_COLORS[mode]);

    const running = timerInterval !== null;
    startBtn.disabled = running;
    stopBtn.disabled = !running;
}

function tick() {
    remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    render();
    if (remaining <= 0) {
        finishSession();
    }
}

function startTimer() {
    if (timerInterval || remaining <= 0) return;
    unlockAudio();
    endTime = Date.now() + remaining * 1000;
    timerInterval = setInterval(tick, 250); // timestamp-based, so it stays accurate in background tabs
    render();
}

function stopTimer() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;
    remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    endTime = null;
    render();
}

function setMode(newMode, { autoStart = false } = {}) {
    clearInterval(timerInterval);
    timerInterval = null;
    endTime = null;
    mode = newMode;
    totalSeconds = durationFor(mode);
    remaining = totalSeconds;
    render();
    if (autoStart) startTimer();
}

function resetTimer() {
    setMode(mode);
}

function nextMode() {
    if (mode === 'work') {
        return pomodoroCount % settings.interval === 0 ? 'long' : 'short';
    }
    return 'work';
}

function finishSession() {
    clearInterval(timerInterval);
    timerInterval = null;

    const finished = mode;
    if (finished === 'work') {
        pomodoroCount++;
        completedToday = loadCompleted() + 1; // reload in case the date changed
        saveCompleted();
    }

    const upcoming = nextMode();
    if (finished === 'long') pomodoroCount = 0; // start a new cycle after a long break

    if (settings.sound) playAlarm();
    notify(finished === 'work'
        ? `Pomodoro done! ${upcoming === 'long' ? 'Take a long break.' : 'Take a short break.'}`
        : 'Break is over — time to focus!');

    setMode(upcoming, { autoStart: settings.autoStart });
}

function skipSession() {
    // Skipping moves to the next session without counting it as completed.
    const upcoming = mode === 'work'
        ? ((pomodoroCount + 1) % settings.interval === 0 ? 'long' : 'short')
        : 'work';
    if (mode === 'work') pomodoroCount++;
    if (mode === 'long') pomodoroCount = 0;
    setMode(upcoming, { autoStart: timerInterval !== null && settings.autoStart });
}

function randomTimer() {
    const min = 10;
    const max = 60;
    const randomMinutes = Math.floor(Math.random() * (max - min + 1)) + min;
    clearInterval(timerInterval);
    timerInterval = null;
    endTime = null;
    totalSeconds = randomMinutes * 60;
    remaining = totalSeconds;
    render();
}

startBtn.addEventListener('click', startTimer);
stopBtn.addEventListener('click', stopTimer);
resetBtn.addEventListener('click', resetTimer);
skipBtn.addEventListener('click', skipSession);
randomBtn.addEventListener('click', randomTimer);

modeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        if (timerInterval && !confirm('The timer is running. Switch mode anyway?')) return;
        setMode(tab.dataset.mode);
    });
});

clearStatsBtn.addEventListener('click', () => {
    completedToday = 0;
    pomodoroCount = 0;
    saveCompleted();
    render();
});

// Keyboard shortcuts (ignored while typing in an input)
document.addEventListener('keydown', (e) => {
    if (!settingsModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeSettings();
        return;
    }
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' && e.code === 'Space') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
        e.preventDefault();
        timerInterval ? stopTimer() : startTimer();
    } else if (e.key === 'r' || e.key === 'R') {
        resetTimer();
    } else if (e.key === 's' || e.key === 'S') {
        skipSession();
    }
});

// ---- Sound (Web Audio, no external file needed) ----
let audioCtx = null;

function unlockAudio() {
    // Browsers only allow audio after a user gesture, so create the context on Start.
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

function playAlarm() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    for (let i = 0; i < 3; i++) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        const t = now + i * 0.4;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.32);
    }
}

// ---- Desktop notifications ----
function notify(message) {
    if (!settings.notify || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
        new Notification('Pomodoro Clock', { body: message });
    }
}

// ---- Settings modal ----
const settingsBtn = document.getElementById('settings_btn');
const settingsModal = document.getElementById('settings_modal');
const settingsForm = document.getElementById('settings_form');
const settingsCancel = document.getElementById('settings_cancel');
const fields = {
    work: document.getElementById('set_work'),
    short: document.getElementById('set_short'),
    long: document.getElementById('set_long'),
    interval: document.getElementById('set_interval'),
    autoStart: document.getElementById('set_autostart'),
    sound: document.getElementById('set_sound'),
    notify: document.getElementById('set_notify')
};

function openSettings() {
    fields.work.value = settings.work;
    fields.short.value = settings.short;
    fields.long.value = settings.long;
    fields.interval.value = settings.interval;
    fields.autoStart.checked = settings.autoStart;
    fields.sound.checked = settings.sound;
    fields.notify.checked = settings.notify;
    settingsModal.classList.remove('hidden');
    fields.work.focus();
}

function closeSettings() {
    settingsModal.classList.add('hidden');
}

settingsBtn.addEventListener('click', openSettings);
settingsCancel.addEventListener('click', closeSettings);
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
});

settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const durationsChanged =
        settings.work !== +fields.work.value ||
        settings.short !== +fields.short.value ||
        settings.long !== +fields.long.value;

    settings = {
        work: +fields.work.value,
        short: +fields.short.value,
        long: +fields.long.value,
        interval: +fields.interval.value,
        autoStart: fields.autoStart.checked,
        sound: fields.sound.checked,
        notify: fields.notify.checked
    };
    saveSettings();

    if (settings.notify && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }

    // Apply new durations right away unless a session is in progress.
    if (durationsChanged && !timerInterval) setMode(mode);
    closeSettings();
});

// ===== Background image functionality =====
const bgBtn = document.getElementById('bg_btn');
const wallpapers = [
    "url('https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1500&q=80')",
    "url('https://images.unsplash.com/photo-1465101046530-73398c7f28ca?auto=format&fit=crop&w=1500&q=80')",
    "url('https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1500&q=80')"
];
let wallpaperIndex = Number(localStorage.getItem('pomodoro_wallpaper')) || 0;
if (wallpaperIndex >= wallpapers.length) wallpaperIndex = 0;

function applyWallpaper() {
    document.body.style.backgroundImage = wallpapers[wallpaperIndex];
}

bgBtn.addEventListener('click', () => {
    wallpaperIndex = (wallpaperIndex + 1) % wallpapers.length;
    localStorage.setItem('pomodoro_wallpaper', wallpaperIndex);
    applyWallpaper();
});

// ===== Spotify embed functionality =====
const loadSpotifyBtn = document.getElementById('load_spotify');
const spotifyUrlInput = document.getElementById('spotify_url');
const spotifyIframe = document.getElementById('spotify_iframe');

function loadSpotify() {
    const url = spotifyUrlInput.value.trim();
    // Accepts e.g. https://open.spotify.com/intl-de/track/ID?si=... and spotify:playlist:ID
    const match = url.match(/(?:spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(track|album|playlist|episode|show|artist)[\/:]([a-zA-Z0-9]+)/);
    if (match) {
        const [, type, id] = match;
        const embedUrl = `https://open.spotify.com/embed/${type}/${id}?utm_source=generator`;
        spotifyIframe.src = embedUrl;
        localStorage.setItem('pomodoro_spotify', embedUrl);
    } else {
        alert('Please enter a valid Spotify track, album, playlist, episode, show or artist URL.');
    }
}

loadSpotifyBtn.addEventListener('click', loadSpotify);
spotifyUrlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadSpotify();
});

const savedSpotify = localStorage.getItem('pomodoro_spotify');
if (savedSpotify && savedSpotify.startsWith('https://open.spotify.com/embed/')) {
    spotifyIframe.src = savedSpotify;
}

// ===== Init =====
applyWallpaper();
setMode('work');
