// ---------- Timer ----------
// Presets: minutes for each mode. long: null = no long break in this rhythm.
const PRESETS = {
    classic:  { name: 'Classic',  focus: 25, short: 5,  long: 15 },
    starter:  { name: 'Starter',  focus: 15, short: 3,  long: 15 },
    extended: { name: 'Extended', focus: 50, short: 10, long: 30 },
    '52-17':  { name: '52 / 17',  focus: 52, short: 17, long: null },
    deep:     { name: 'Deep work',focus: 90, short: 20, long: null },
};
const PRESET_KEY = 'pomodoro.preset';
let preset = PRESETS[localStorage.getItem(PRESET_KEY)] ? localStorage.getItem(PRESET_KEY) : 'classic';

const MODES = {
    focus: { label: 'Focus',       get minutes() { return PRESETS[preset].focus; } },
    short: { label: 'Short break', get minutes() { return PRESETS[preset].short; } },
    long:  { label: 'Long break',  get minutes() { return PRESETS[preset].long; } },
};
const SESSIONS_PER_LONG_BREAK = 4;

const timerDiv   = document.getElementById('timer');
const startBtn   = document.getElementById('start_btn');
const dialHint   = document.getElementById('dial_hint');
const resetBtn   = document.getElementById('reset_btn');
const randomBtn  = document.getElementById('random_btn');
const ring       = document.getElementById('ring_progress');
const sessionsEl = document.getElementById('sessions');
const modeBtns   = document.querySelectorAll('.mode');

const RING_LEN = 2 * Math.PI * ring.r.baseVal.value;
ring.style.strokeDasharray = RING_LEN;

let mode = 'focus';
let total = MODES.focus.minutes * 60; // length of the current session, in seconds
let time = total;                     // seconds left
let endTime = null;
let timerInterval = null;
let completed = 0;                    // focus sessions finished in this cycle

const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function render(remainingMs = time * 1000) {
    const secs = Math.ceil(remainingMs / 1000);
    timerDiv.classList.remove('done');
    timerDiv.textContent = fmt(secs);
    // Ring drains smoothly as time passes
    const frac = total > 0 ? remainingMs / (total * 1000) : 0;
    ring.style.strokeDashoffset = RING_LEN * (1 - frac);
    document.title = `${MODES[mode].label} · ${fmt(secs)}`;
}

function renderSessions() {
    sessionsEl.innerHTML = '';
    for (let i = 0; i < SESSIONS_PER_LONG_BREAK; i++) {
        const dot = document.createElement('span');
        if (i < completed) dot.className = 'filled';
        sessionsEl.appendChild(dot);
    }
}

function setRunningState(running) {
    document.body.classList.toggle('running', running);
    document.body.classList.toggle('paused', !running && time < total && time > 0);
    const label = running ? 'Pause' : (time < total && time > 0 ? 'Resume' : 'Start');
    dialHint.textContent = label;
    startBtn.setAttribute('aria-label', `${label} timer`);
}

function tick() {
    const remainingMs = Math.max(0, endTime - Date.now());
    time = Math.ceil(remainingMs / 1000);
    render(remainingMs);
    if (remainingMs <= 0) finish();
}

function startTimer() {
    if (timerInterval || time <= 0) return;
    endTime = Date.now() + time * 1000;
    timerInterval = setInterval(tick, 100);
    tick();
    setRunningState(true);
}

function pauseTimer() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;
    time = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    render();
    setRunningState(false);
}

function stop() {
    clearInterval(timerInterval);
    timerInterval = null;
}

function setMode(next, minutes = MODES[next].minutes) {
    stop();
    mode = next;
    total = time = minutes * 60;
    document.body.dataset.mode = next;
    modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === next));
    render();
    setRunningState(false);
}

function resetTimer() {
    setMode(mode, total / 60);
}

function randomTimer() {
    const min = 10, max = 60;
    setMode(mode, Math.floor(Math.random() * (max - min + 1)) + min);
}

function finish() {
    stop();
    chime();
    timerDiv.textContent = mode === 'focus' ? 'Take a break' : 'Back to focus';
    timerDiv.classList.add('done');

    // Advance through the pomodoro cycle; the next session waits for Start.
    let next;
    if (mode === 'focus') {
        completed++;
        const hasLong = MODES.long.minutes != null;
        next = hasLong && completed >= SESSIONS_PER_LONG_BREAK ? 'long' : 'short';
    } else {
        if (mode === 'long') completed = 0;
        next = 'focus';
    }
    renderSessions();
    setTimeout(() => setMode(next), 2500);
}

// Soft two-note chime, no audio file needed
function chime() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        [660, 880].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t = ctx.currentTime + i * 0.25;
            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.25, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 1.3);
        });
    } catch (_) { /* audio unavailable */ }
}

startBtn.addEventListener('click', () => (timerInterval ? pauseTimer() : startTimer()));
resetBtn.addEventListener('click', resetTimer);
randomBtn.addEventListener('click', randomTimer);
modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

// Keyboard: Space = start/pause, R = reset
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); startBtn.click(); }
    else if (e.key === 'r' || e.key === 'R') resetTimer();
});

// ---------- Preset picker ----------
const presetBtn   = document.getElementById('preset_btn');
const presetMenu  = document.getElementById('preset_menu');
const presetLabel = document.getElementById('preset_label');
const longTab     = document.querySelector('.mode[data-mode="long"]');

function buildPresetMenu() {
    presetMenu.innerHTML = '';
    Object.entries(PRESETS).forEach(([key, p]) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.setAttribute('role', 'menuitemradio');
        btn.setAttribute('aria-checked', key === preset);
        btn.innerHTML = `<span class="name"></span><span class="times"></span>`;
        btn.querySelector('.name').textContent = p.name;
        btn.querySelector('.times').textContent =
            `${p.focus} / ${p.short}` + (p.long ? ` / ${p.long}` : '');
        btn.addEventListener('click', () => { applyPreset(key); closePresetMenu(); });
        li.appendChild(btn);
        presetMenu.appendChild(li);
    });
}

function applyPreset(key) {
    preset = key;
    localStorage.setItem(PRESET_KEY, key);
    const p = PRESETS[key];
    presetLabel.textContent = `${p.focus} / ${p.short}`;
    const hasLong = p.long != null;
    longTab.hidden = !hasLong;
    sessionsEl.style.visibility = hasLong ? '' : 'hidden';
    completed = 0;
    renderSessions();
    buildPresetMenu();
    setMode(mode === 'long' && !hasLong ? 'focus' : mode);
}

function closePresetMenu() {
    presetMenu.hidden = true;
    presetBtn.setAttribute('aria-expanded', 'false');
}

presetBtn.addEventListener('click', e => {
    e.stopPropagation();
    const open = presetMenu.hidden;
    presetMenu.hidden = !open;
    presetBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', e => {
    if (!presetMenu.hidden && !presetMenu.contains(e.target)) closePresetMenu();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePresetMenu(); });

applyPreset(preset);

// ---------- Wallpaper ----------
const bgBtn = document.getElementById('bg_btn');
const wallpapers = [
    "url('https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1500&q=80')",
    "url('https://images.unsplash.com/photo-1465101046530-73398c7f28ca?auto=format&fit=crop&w=1500&q=80')",
    "url('https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1500&q=80')"
];
let wallpaperIndex = 0;
let switching = false;
const bgLayers = document.querySelectorAll('.bg');

bgBtn.addEventListener('click', () => {
    if (switching) return;
    switching = true;
    const nextIndex = (wallpaperIndex + 1) % wallpapers.length;
    const url = wallpapers[nextIndex].match(/url\('(.+)'\)/)[1];

    // Load the image first so it fades in whole instead of popping in
    const img = new Image();
    img.onload = img.onerror = () => {
        const current = document.querySelector('.bg.active');
        const next = [...bgLayers].find(l => l !== current);
        next.style.backgroundImage = wallpapers[nextIndex];
        next.classList.add('active');
        current.classList.remove('active');
        wallpaperIndex = nextIndex;
        setTimeout(() => (switching = false), 1200);
    };
    img.src = url;
});

// Warm the cache for the other wallpapers once the page has settled
window.addEventListener('load', () => {
    wallpapers.slice(1).forEach(w => { new Image().src = w.match(/url\('(.+)'\)/)[1]; });
});

// ---------- Spotify ----------
const loadSpotifyBtn = document.getElementById('load_spotify');
const spotifyUrlInput = document.getElementById('spotify_url');
const spotifyIframe = document.getElementById('spotify_iframe');
const spotifyResults = document.getElementById('spotify_results');

function message(text) {
    spotifyResults.innerHTML = '';
    const li = document.createElement('li');
    li.textContent = text;
    spotifyResults.appendChild(li);
}

async function searchSpotify() {
    const query = spotifyUrlInput.value.trim();
    if (!query) return;
    message('Searching…');
    try {
        const res = await fetch(`http://127.0.0.1:5000/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        spotifyResults.innerHTML = '';
        if (data.tracks && data.tracks.items.length > 0) {
            data.tracks.items.forEach(track => {
                const li = document.createElement('li');
                li.textContent = `${track.name} — ${track.artists.map(a => a.name).join(', ')}`;
                li.onclick = () => {
                    spotifyIframe.src = `https://open.spotify.com/embed/track/${track.id}?theme=0`;
                    spotifyResults.innerHTML = '';
                    spotifyUrlInput.value = '';
                };
                spotifyResults.appendChild(li);
            });
        } else {
            message('No tracks found.');
        }
    } catch (e) {
        message('Couldn’t reach the search server.');
    }
}

loadSpotifyBtn.addEventListener('click', searchSpotify);
spotifyUrlInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') searchSpotify();
    if (e.key === 'Escape') spotifyResults.innerHTML = '';
});
