    const cv = document.getElementById('cv');
    const ctx = cv.getContext('2d');

    const el = id => document.getElementById(id);
    const foodBar = el('foodBar');
    const foodPct = el('foodPct');
    const balBox = el('balBox');
    const balPin = el('balPin');
    const balTxt = el('balTxt');

    const imgs = {
    b1: el('imgBear1'),
    b2: el('imgBear2'),
    b3: el('imgBear3'),
    b4: el('imgBear4'),
    b4Fall: el('imgBear4Fall')
    };

    const LEVELS = [
    { num: 1, name: 'Bukit Santai',  dist: 180, amp: 55,  freq: 0.0040, torque: 1.00, drain: 0.050 },
    { num: 2, name: 'Tanjakan Es',   dist: 280, amp: 75,  freq: 0.0046, torque: 1.15, drain: 0.058 },
    { num: 3, name: 'Lembah Terjal', dist: 400, amp: 95,  freq: 0.0052, torque: 1.28, drain: 0.065 },
    { num: 4, name: 'Badai Salju',   dist: 550, amp: 112, freq: 0.0058, torque: 1.40, drain: 0.072 },
    { num: 5, name: 'Puncak Kutub',  dist: 750, amp: 128, freq: 0.0064, torque: 1.52, drain: 0.080 }
    ];

    let lvlIdx = 0;
    let state = 'menu';
    let prevState = 'menu';
    let input = { gas: false, brake: false, balance: false };

    let p = {};
    let fallen = [];
    let chips = [];
    let confetti = [];
    let foods = [];
    let nextFoodX = 440;

    const cfg = () => LEVELS[lvlIdx];
    const finishX = () => 180 + cfg().dist * 14;
    const imgReady = img => img && img.complete && img.naturalWidth > 0;

    let actx = null;
    let muted = false;
    let bgm = null;

    function initAudio() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    }

    function tone(freq, type, dur, vol, slide = null) {
    if (muted || !actx) return;
    const t = actx.currentTime;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start(t);
    osc.stop(t + dur);
    }

    function sfxSlip() {
    tone(320, 'sine', 0.45, 0.14, 880);
    setTimeout(() => tone(720, 'triangle', 0.45, 0.12, 160), 300);
    [330, 311, 293].forEach((f, i) => {
        setTimeout(() => tone(f, 'sawtooth', 0.22, 0.1, f - 18), 680 + i * 240);
    });
    setTimeout(() => tone(277, 'sawtooth', 0.75, 0.12, 110), 1400);
    }

    function sfxWin() {
    [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
        setTimeout(() => tone(f, 'triangle', 0.25, 0.12), i * 130);
    });
    }

    function startMusic() {
    if (bgm) clearInterval(bgm);
    const notes = [261.6, 329.6, 392.0, 329.6, 293.7, 349.2, 440.0, 349.2, 261.6, 329.6, 392.0, 523.3, 392.0, 329.6, 293.7, 246.9];
    let step = 0;
    bgm = setInterval(() => {
        if (!muted && state === 'play') {
        const f = notes[step % notes.length];
        tone(f, 'triangle', 0.2, 0.05);
        if (step % 2 === 0) tone(f * 0.5, 'sine', 0.22, 0.06);
        step++;
        }
    }, 215);
    }

    function hillY(x) {
    const c = cfg();
    const fx = finishX();
    const flatStart = Math.min(1, Math.max(0, (x - 240) / 220));
    const flatEnd = Math.min(1, Math.max(0, (fx - x) / 240));
    const wave = Math.sin(x * c.freq) * c.amp
        + Math.cos(x * c.freq * 2.2) * (c.amp * 0.45)
        + Math.sin(x * 0.0016) * 50;
    return 410 + wave * flatStart * flatEnd;
    }

    const hillSlope = x => Math.atan2(hillY(x + 12) - hillY(x - 12), 24);

    function addChips(x, y, n = 4, spd = 1) {
    for (let i = 0; i < n; i++) {
        chips.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 5 * spd,
        vy: -(1.2 + Math.random() * 3) * spd,
        size: 3 + Math.random() * 3.5,
        life: 1
        });
    }
    }

    function showModal(id) {
    ['startModal', 'levelModal', 'winModal', 'overModal'].forEach(m => {
        el(m).classList.toggle('hidden', m !== id);
    });
    }

    function loadLevel(idx) {
    lvlIdx = idx;
    initAudio();

    p = {
        x: 180, y: hillY(180), vx: 0, vy: 0,
        ang: 0, lean: 0, gasHold: 0, brakeHold: 0,
        food: 100, run: 0, squash: 1, ground: true
    };

    fallen = [];
    chips = [];
    confetti = [];
    foods = [];
    nextFoodX = 440;
    spawnFoods();

    el('lvlVal').textContent = cfg().num;
    el('targetDistVal').textContent = cfg().dist;
    el('distVal').textContent = 0;

    state = 'play';
    showModal(null);
    updateHUD();
    startMusic();
    }

    function openSelect() {
    if (state !== 'select') prevState = state;
    state = 'select';
    input = { gas: false, brake: false, balance: false };

    const grid = el('levelGrid');
    grid.innerHTML = '';
    LEVELS.forEach((l, i) => {
        const btn = document.createElement('button');
        btn.className = 'lvl-item' + (i === lvlIdx ? ' active' : '');
        btn.innerHTML = `LEVEL ${l.num}<small>${l.name} (${l.dist}m)</small>`;
        btn.onclick = () => loadLevel(i);
        grid.appendChild(btn);
    });
    showModal('levelModal');
    }

    function spawnFoods() {
    const types = ['icecream', 'burger', 'donut'];
    const fx = finishX();
    while (nextFoodX < Math.min(p.x + 1400, fx - 100)) {
        const kind = types[Math.floor(Math.random() * types.length)];
        foods.push({ x: nextFoodX, y: hillY(nextFoodX) - 34, kind, got: false });
        nextFoodX += 360;
    }
    }

    function triggerWin() {
    if (state !== 'play') return;
    state = 'win';
    sfxWin();

    const cols = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#eab308'];
    for (let i = 0; i < 45; i++) {
        confetti.push({
        x: finishX(), y: hillY(finishX()) - 100,
        vx: (Math.random() - 0.5) * 12, vy: -(4 + Math.random() * 8),
        color: cols[i % cols.length], size: 7, life: 1
        });
    }

    setTimeout(() => {
        const isLast = lvlIdx >= LEVELS.length - 1;
        el('prevWinBtn').classList.toggle('hidden', lvlIdx === 0);
        el('winTitle').textContent = isLast ? 'TAMAT! JUARA KUTUB!' : `FINISH LEVEL ${cfg().num}!`;
        el('winMsg').textContent = isLast ? 'Semua 5 level berhasil ditaklukkan!' : `${cfg().name} berhasil dilewati!`;
        el('nextBtn').textContent = isLast ? 'MAIN DARI AWAL ↻' : `LEVEL ${cfg().num + 1} ➔`;
        showModal('winModal');
    }, 1100);
    }

    function triggerFall(title, msg, dir) {
    if (state !== 'play') return;
    state = 'falling';
    sfxSlip();

    const ang = p.ang + p.lean * 0.95;
    const specs = [
        { dist: 55,  img: imgs.b1,     r: 43, lift: -1.5, spin: 0.06, top: false },
        { dist: 127, img: imgs.b2,     r: 43, lift: -2.5, spin: 0.08, top: false },
        { dist: 199, img: imgs.b3,     r: 43, lift: -3.5, spin: 0.10, top: false },
        { dist: 274, img: imgs.b4Fall, r: 46, lift: -4.8, spin: 0.12, top: true }
    ];

    fallen = specs.map((s, i) => {
        const bx = p.x + Math.sin(ang) * s.dist;
        const by = p.y - Math.cos(ang) * s.dist;
        addChips(bx, by, 5, 1);
        return {
        x: bx, y: by,
        vx: p.vx * 0.45 + dir * (3.2 + i * 1.4),
        vy: s.lift, ang, spin: dir * s.spin,
        r: s.r, img: s.img, top: s.top, onIce: false
        };
    });

    setTimeout(() => {
        state = 'over';
        el('overTitle').textContent = title;
        el('overMsg').textContent = msg;
        el('finalDist').textContent = Math.max(0, Math.floor((p.x - 180) / 14));
        el('finalTarget').textContent = cfg().dist;
        el('prevOverBtn').classList.toggle('hidden', lvlIdx === 0);
        showModal('overModal');
    }, 2400);
    }

    function updateHUD() {
    const absLean = Math.abs(p.lean || 0);
    balPin.style.left = Math.max(2, Math.min(98, 50 + (p.lean || 0) * 50)) + '%';

    if (input.balance) {
        balTxt.textContent = 'MENYEIMBANGKAN';
        balTxt.style.color = '#38bdf8';
        balBox.classList.remove('danger');
    } else if (absLean > 0.65) {
        balTxt.textContent = 'AWAS JATUH!';
        balTxt.style.color = '#ef4444';
        balBox.classList.add('danger');
    } else if (absLean > 0.3) {
        balTxt.textContent = 'MIRING!';
        balTxt.style.color = '#eab308';
        balBox.classList.remove('danger');
    } else {
        balTxt.textContent = 'AMAN';
        balTxt.style.color = '#22c55e';
        balBox.classList.remove('danger');
    }

    el('distVal').textContent = Math.min(cfg().dist, Math.max(0, Math.floor((p.x - 180) / 14)));
    foodBar.style.width = p.food + '%';
    foodPct.textContent = Math.ceil(p.food) + '%';
    foodBar.style.background = p.food < 25 ? '#ef4444' : '#22c55e';
    }

    function step() {
    chips.forEach((c, i) => {
        c.x += c.vx; c.y += c.vy; c.vy += 0.22; c.life -= 0.03;
        if (c.life <= 0) chips.splice(i, 1);
    });
    confetti.forEach((c, i) => {
        c.x += c.vx; c.y += c.vy; c.vy += 0.25; c.life -= 0.015;
        if (c.life <= 0) confetti.splice(i, 1);
    });

    if (state === 'win') {
        p.vx *= 0.93; p.x += p.vx; p.y = hillY(p.x);
        p.lean *= 0.85; p.ang += (hillSlope(p.x) - p.ang) * 0.2;
        return;
    }

    if (state === 'falling') {
        fallen.forEach((b, i) => {
        if (!b.onIce) {
            b.vy += 0.38; b.x += b.vx; b.y += b.vy; b.ang += b.spin;
            const gy = hillY(b.x) - (b.r - 6);
            if (b.y >= gy) {
            b.y = gy; b.vy = 0; b.onIce = true;
            addChips(b.x, gy + b.r - 8, 6, 1);
            }
        } else {
            const slp = hillSlope(b.x);
            b.vx = (b.vx + Math.sin(slp) * 0.34) * 0.986;
            const minV = 1.6 + i * 0.25;
            if (Math.abs(b.vx) < minV) b.vx += b.vx >= 0 ? 0.14 : -0.14;
            b.x += b.vx;
            b.y = hillY(b.x) - (b.r - 6);
            b.ang += b.vx * 0.032;
            if (Math.random() < 0.45) addChips(b.x, b.y + b.r - 8, 1, 0.75);
        }
        });
        return;
    }

    if (state !== 'play') return;

    const c = cfg();
    p.food -= 0.025;

    if (input.gas && p.food > 0) {
        if (p.ground) {
        p.vx += 0.34;
        if (Math.random() < 0.35) addChips(p.x - 15, p.y, 1, 0.6);
        }
        p.food -= c.drain;
        p.gasHold++;
        p.brakeHold = Math.max(0, p.brakeHold - 2.5);
        p.lean -= (0.0068 + Math.min(p.gasHold * 0.00024, 0.018)) * c.torque;
    } else {
        p.gasHold = Math.max(0, p.gasHold - 1.5);
    }

    if (input.brake && p.food > 0) {
        if (p.ground) {
        p.vx -= 0.28;
        if (Math.random() < 0.35) addChips(p.x + 15, p.y, 1, 0.6);
        }
        p.food -= c.drain * 0.7;
        p.brakeHold++;
    p.gasHold = Math.max(0, p.gasHold - 2.5);
    p.lean += (0.0068 + Math.min(p.brakeHold * 0.00024, 0.018)) * c.torque;
    } else {
    p.brakeHold = Math.max(0, p.brakeHold - 1.5);
    }
    if (input.balance && p.food > 0) {
    p.lean *= 0.84;
    p.gasHold = Math.max(0, p.gasHold - 3);
    p.brakeHold = Math.max(0, p.brakeHold - 3);
    p.food -= 0.015;
    } else if (!input.gas && !input.brake) {
    p.lean *= 0.985;
    }
    p.vx = Math.max(-8.5, Math.min(14.5, p.vx * 0.978));
    p.x = Math.max(90, p.x + p.vx);
    if (p.x === 90) p.vx = 0;
    p.vy += 0.44;
    p.y += p.vy;
    const gy = hillY(p.x);
    const slp = hillSlope(p.x);
    if (p.y >= gy) {
    if (!p.ground && p.vy > 4) {
    p.squash = 0.85;
    tone(110, 'sine', 0.1, 0.07);
    addChips(p.x, gy, 8, 1);
    }
    p.y = gy; p.vy = 0; p.ground = true;
    p.vx -= Math.sin(slp) * 0.19;
    p.ang += (slp - p.ang) * 0.2;
    } else {
    p.ground = false;
    }
    p.squash += (1 - p.squash) * 0.18;
    if (p.ground) p.run += p.vx * 0.11;
    updateHUD();
    if (p.x >= finishX()) return triggerWin();
    if (p.lean <= -1) return triggerFall('TERGELINCIR KE BELAKANG!', 'Lupa tekan keseimbangan saat ngegas!', -1);
    if (p.lean >= 1) return triggerFall('TERGELINCIR KE DEPAN!', 'Lupa tekan keseimbangan saat ngerem!', 1);
    if (p.food <= 0) {
    p.food = 0;
    return triggerFall('KELAPARAN!', 'Tenaga makanan habis! Jangan diam terlalu lama.', 1);
    }
    const ang = p.ang + p.lean * 0.95;
    const hx = p.x + Math.sin(ang) * 240;
    const hy = p.y - Math.cos(ang) * 240;
    foods.forEach(f => {
    if (f.got) return;
    if (Math.hypot(f.x - p.x, f.y - (p.y - 50)) < 60 || Math.hypot(f.x - hx, f.y - hy) < 60) {
    f.got = true;
    p.food = Math.min(100, p.food + 45);
    tone(520, 'triangle', 0.12, 0.09);
    setTimeout(() => tone(780, 'triangle', 0.18, 0.09), 70);
    }
    });
    spawnFoods();
    }
    function drawAvatar(img, r, fallbackTop = false) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    if (imgReady(img)) {
    ctx.clip();
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - s) / 2;
    const sy = (img.naturalHeight - s) / 2;
    ctx.drawImage(img, sx, sy, s, s, -r * 1.03, -r * 1.03, r * 2.06, r * 2.06);
    } else {
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(fallbackTop ? 1 : 20, fallbackTop ? -6 : 2, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    }
    function drawPlayer() {
    if (fallen.length) {
    fallen.forEach(b => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.ang);
    drawAvatar(b.img, b.r, b.top);
    ctx.restore();
    });
    return;
    }
    const ang = p.ang + (p.lean || 0) * 0.95;
    const shake = (state === 'play' && Math.abs(p.lean || 0) > 0.65) ? (Math.random() - 0.5) * 4 : 0;
    ctx.save();
    ctx.translate(p.x + shake, p.y);
    ctx.rotate(ang);
    ctx.scale(2 - p.squash, p.squash);
    const swing = Math.sin(p.run) * 15;
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(-22 + swing, -22, 18, 24, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(6 - swing, -22, 18, 24, 8); ctx.fill(); ctx.stroke();
    [
    { y: -55,  img: imgs.b1, r: 43 },
    { y: -127, img: imgs.b2, r: 43 },
    { y: -199, img: imgs.b3, r: 43 }
    ].forEach(b => {
    ctx.save();
    ctx.translate(0, b.y);
    drawAvatar(b.img, b.r, false);
    ctx.restore();
    });
    ctx.save();
    ctx.translate(0, -274);
    ctx.rotate(Math.sin(p.run * 0.7) * 0.07 + (p.lean || 0) * 0.25);
    drawAvatar(imgs.b4, 46, true);
    ctx.restore();
    ctx.restore();
    }
    function drawFood(f) {
    ctx.save();
    ctx.translate(f.x, f.y + Math.sin(Date.now() * 0.006 + f.x) * 4);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111';
    if (f.kind === 'icecream') {
    ctx.fillStyle = '#d97706';
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.lineTo(0, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath(); ctx.arc(0, -4, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (f.kind === 'burger') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.roundRect(-15, 4, 30, 9, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-16, 0, 32, 5);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-15, -5, 30, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(0, -5, 15, Math.PI, 0); ctx.fill(); ctx.stroke();
    } else {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    }
    function drawFinish() {
    const fx = finishX();
    ctx.save();
    ctx.translate(fx, hillY(fx));
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.fillRect(-5, -180, 10, 180);
    ctx.strokeRect(-5, -180, 10, 180);
    for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
    ctx.fillStyle = (r + c) % 2 === 0 ? '#fff' : '#111';
    ctx.fillRect(5 + c * 12, -178 + r * 12, 12, 12);
    }
    }
    ctx.strokeRect(5, -178, 72, 48);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-38, -215, 86, 28);
    ctx.strokeRect(-38, -215, 86, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px Arial';
    ctx.fillText('FINISH', -24, -195);
    ctx.restore();
    }
    function render() {
    step();
    ctx.clearRect(0, 0, cv.width, cv.height);
    const skies = ['#bae6fd', '#a5f3fc', '#93c5fd', '#cbd5e1', '#818cf8'];
    ctx.fillStyle = skies[lvlIdx % skies.length];
    ctx.fillRect(0, 0, cv.width, cv.height);
    for (let i = -1; i < 6; i++) {
    const bx = i * 280 - ((p.x * 0.22) % 280);
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath(); ctx.moveTo(bx, 540); ctx.lineTo(bx + 140, 190); ctx.lineTo(bx + 280, 540); ctx.fill();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath(); ctx.moveTo(bx + 140, 190); ctx.lineTo(bx + 102, 285); ctx.lineTo(bx + 145, 290); ctx.lineTo(bx + 178, 285); ctx.closePath(); ctx.fill();
    }
    const focusX = fallen.length ? fallen.reduce((s, b) => s + b.x, 0) / fallen.length : p.x;
    const camX = focusX - 320;
    ctx.save();
    ctx.translate(-camX, 0);
    ctx.beginPath();
    ctx.moveTo(camX - 20, 560);
    for (let x = camX - 20; x <= camX + cv.width + 40; x += 16) ctx.lineTo(x, hillY(x));
    ctx.lineTo(camX + cv.width + 40, 560);
    ctx.closePath();
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.beginPath();
    for (let x = camX - 20; x <= camX + cv.width + 40; x += 16) {
    const y = hillY(x);
    x === camX - 20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    drawFinish();
    foods.forEach(f => { if (!f.got && f.x > camX - 40 && f.x < camX + cv.width + 40) drawFood(f); });
    drawPlayer();
    chips.forEach(c => {
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = Math.max(0, c.life);
    ctx.fillRect(c.x, c.y, c.size, c.size);
    });
    confetti.forEach(c => {
    ctx.fillStyle = c.color;
    ctx.globalAlpha = Math.max(0, c.life);
    ctx.fillRect(c.x, c.y, c.size, c.size);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    requestAnimationFrame(render);
    }
    function bindHold(elBtn, key) {
    elBtn.onpointerdown = () => { if (state === 'play') input[key] = true; };
    elBtn.onpointerup = elBtn.onpointerleave = () => { input[key] = false; };
    }
    bindHold(el('btnGas'), 'gas');
    bindHold(el('btnBrake'), 'brake');
    bindHold(balBox, 'balance');
    window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowRight' || k === 'd') { input.gas = true; el('btnGas').classList.add('active'); }
    if (e.key === 'ArrowLeft' || k === 'a') { input.brake = true; el('btnBrake').classList.add('active'); }
    if ((e.key === 'ArrowDown' || k === 's' || e.code === 'Space') && state === 'play') {
    e.preventDefault(); input.balance = true; balBox.classList.add('active');
    }
    if (e.key === 'Enter') {
    if (state === 'over') loadLevel(lvlIdx);
    else if (state === 'win') loadLevel(lvlIdx < LEVELS.length - 1 ? lvlIdx + 1 : 0);
    }
    });
    window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowRight' || k === 'd') { input.gas = false; el('btnGas').classList.remove('active'); }
    if (e.key === 'ArrowLeft' || k === 'a') { input.brake = false; el('btnBrake').classList.remove('active'); }
    if (e.key === 'ArrowDown' || k === 's' || e.code === 'Space') { input.balance = false; balBox.classList.remove('active'); }
    });
    el('soundBtn').onclick = () => {
    muted = !muted;
    el('soundBtn').textContent = muted ? 'MUSIK: OFF' : 'MUSIK: ON';
    };
    el('lvlBtn').onclick = openSelect;
    el('openSelectBtn').onclick = openSelect;
    el('closeLvlBtn').onclick = () => {
    state = prevState;
    showModal(state === 'menu' ? 'startModal' : state === 'win' ? 'winModal' : state === 'over' ? 'overModal' : null);
    };
    el('startBtn').onclick = () => loadLevel(0);
    el('retryBtn').onclick = () => loadLevel(lvlIdx);
    el('prevWinBtn').onclick = () => { if (lvlIdx > 0) loadLevel(lvlIdx - 1); };
    el('prevOverBtn').onclick = () => { if (lvlIdx > 0) loadLevel(lvlIdx - 1); };
    el('nextBtn').onclick = () => loadLevel(lvlIdx < LEVELS.length - 1 ? lvlIdx + 1 : 0);
    p = { x: 180, y: hillY(180), vx: 0, vy: 0, ang: hillSlope(180), lean: 0, run: 0, squash: 1 };
    render();