/* Block Blast! — 8x8 Drag-and-Blast Puzzle with Live Clear-Line Preview, Streak Combos & Auto-Save */

(() => {
  const WORLD_W = 380;
  const WORLD_H = 530;
  const GRID = 8;
  const BOARD_PAD = 14;
  const BOARD_SIZE = WORLD_W - BOARD_PAD * 2; // 352
  const CELL = BOARD_SIZE / GRID; // 44
  const BOARD_X = BOARD_PAD;
  const BOARD_Y = 14;
  const TRAY_Y = BOARD_Y + BOARD_SIZE + 22; // 388
  const TRAY_H = WORLD_H - TRAY_Y - 10; // 132

  const STORAGE_STATE = 'block_blast_state_v1';
  const STORAGE_BEST = 'block_blast_best_v1';

  // Vivid Neon Glossy Block Colors
  const PALETTE = [
    { main: '#f43f5e', light: '#fda4af', dark: '#9f1239' }, // Ruby
    { main: '#38bdf8', light: '#bae6fd', dark: '#0369a1' }, // Sky
    { main: '#facc15', light: '#fef08a', dark: '#a16207' }, // Gold
    { main: '#22c55e', light: '#bbf7d0', dark: '#15803d' }, // Emerald
    { main: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' }, // Amethyst
    { main: '#fb923c', light: '#fed7aa', dark: '#c2410c' }, // Tangerine
    { main: '#ec4899', light: '#fbcfe8', dark: '#9d174d' }  // Pink
  ];

  // Classic Block Blast! Polyomino Shapes
  const SHAPES = [
    [[1]],
    [[1, 1]],
    [[1], [1]],
    [[1, 1, 1]],
    [[1], [1], [1]],
    [[1, 1, 1, 1]],
    [[1], [1], [1], [1]],
    [[1, 1, 1, 1, 1]],
    [[1], [1], [1], [1], [1]],
    [[1, 1], [1, 1]],
    [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[1, 1, 1], [1, 1, 1]],
    [[1, 1], [1, 1], [1, 1]],
    [[1, 0], [1, 1]],
    [[0, 1], [1, 1]],
    [[1, 1], [1, 0]],
    [[1, 1], [0, 1]],
    [[1, 0, 0], [1, 0, 0], [1, 1, 1]],
    [[0, 0, 1], [0, 0, 1], [1, 1, 1]],
    [[1, 1, 1], [1, 0, 0], [1, 0, 0]],
    [[1, 1, 1], [0, 0, 1], [0, 0, 1]],
    [[1, 1, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 1, 1]],
    [[1, 0], [1, 1], [1, 0]],
    [[0, 1], [1, 1], [0, 1]],
    [[1, 1, 0], [0, 1, 1]],
    [[0, 1, 1], [1, 1, 0]],
    [[1, 0], [1, 1], [0, 1]],
    [[0, 1], [1, 1], [1, 0]],
    [[1, 0, 0], [1, 1, 1]],
    [[0, 0, 1], [1, 1, 1]],
    [[1, 1, 1], [1, 0, 0]],
    [[1, 1, 1], [0, 0, 1]]
  ];

  // DOM
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.getElementById('boardFrame');
  const calloutLayer = document.getElementById('calloutLayer');

  const scoreVal = document.getElementById('scoreVal');
  const comboVal = document.getElementById('comboVal');
  const bestVal = document.getElementById('bestVal');

  const overlay = document.getElementById('overlay');
  const resScore = document.getElementById('resScore');
  const resCombo = document.getElementById('resCombo');
  const resBest = document.getElementById('resBest');

  const btnNewGame = document.getElementById('btnNewGame');
  const btnMusic = document.getElementById('btnMusic');
  const btnSound = document.getElementById('btnSound');
  const btnRestart = document.getElementById('btnRestart');

  const audio = new window.BlastAudio();

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(200, Math.round(rect.width * dpr));
    const h = Math.max(280, Math.round(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(w / WORLD_W, 0, 0, h / WORLD_H, 0, 0);
  }

  // State
  let board = []; // 8x8: null or colorIdx (0..6)
  let tray = [null, null, null]; // { shape, color }
  let score = 0;
  let bestScore = Number(localStorage.getItem(STORAGE_BEST) || 0);
  let combo = 0;
  let maxCombo = 0;
  let movesWithoutClear = 0;
  let gameOver = false;

  // Dragging State
  let drag = null; // { trayIdx, piece, pointerId, x, y, liftY, snap: { r, c } | null, previewRows: Set, previewCols: Set }

  // VFX
  let particles = [];
  let blasts = []; // { r, c, color, life }
  let popups = [];
  let comboFireTimer = 0;
  let clock = 0;

  function syncAudioButtons() {
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    btnSound.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnSound.classList.toggle('active', audio.sfxEnabled);
    btnSound.classList.toggle('muted', !audio.sfxEnabled);
  }

  function updateHUD() {
    scoreVal.textContent = score.toLocaleString();
    comboVal.textContent = `×${combo}`;
    if (score > bestScore) bestScore = score;
    bestVal.textContent = bestScore.toLocaleString();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_STATE, JSON.stringify({
        board, tray, score, combo, maxCombo, movesWithoutClear
      }));
      localStorage.setItem(STORAGE_BEST, String(bestScore));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_STATE);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!Array.isArray(d.board) || d.board.length !== GRID) return false;
      board = d.board;
      tray = Array.isArray(d.tray) && d.tray.length === 3 ? d.tray : [null, null, null];
      score = Number(d.score || 0);
      combo = Number(d.combo || 0);
      maxCombo = Number(d.maxCombo || 0);
      movesWithoutClear = Number(d.movesWithoutClear || 0);
      if (tray.every((p) => p === null)) refillTray();
      gameOver = !anyTrayPieceFits();
      return true;
    } catch (_) {
      return false;
    }
  }

  function showCallout(text, color = '#fde047') {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    el.style.color = color;
    calloutLayer.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function triggerShake() {
    boardFrame.classList.remove('shake');
    void boardFrame.offsetWidth;
    boardFrame.classList.add('shake');
    setTimeout(() => boardFrame.classList.remove('shake'), 95);
  }

  function canPlaceAt(shape, startR, startC) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = startR + r;
        const bc = startC + c;
        if (br < 0 || br >= GRID || bc < 0 || bc >= GRID) return false;
        if (board[br][bc] !== null) return false;
      }
    }
    return true;
  }

  function shapeFitsAnywhere(shape) {
    for (let r = 0; r <= GRID - shape.length; r++) {
      for (let c = 0; c <= GRID - shape[0].length; c++) {
        if (canPlaceAt(shape, r, c)) return true;
      }
    }
    return false;
  }

  function anyTrayPieceFits() {
    for (const p of tray) {
      if (p && shapeFitsAnywhere(p.shape)) return true;
    }
    return false;
  }

  function refillTray() {
    const newTray = [null, null, null];
    const fittingShapes = SHAPES.filter((s) => shapeFitsAnywhere(s));

    for (let i = 0; i < 3; i++) {
      let shape;
      // Guarantee at least first 2 pieces can fit when possible for fair, flow-state gameplay
      if (i < 2 && fittingShapes.length > 0) {
        shape = fittingShapes[Math.floor(Math.random() * fittingShapes.length)];
      } else {
        shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      }
      newTray[i] = {
        shape: shape.map((row) => row.slice()),
        color: Math.floor(Math.random() * PALETTE.length)
      };
    }
    tray = newTray;
  }

  function startNewGame() {
    board = Array.from({ length: GRID }, () => Array(GRID).fill(null));
    score = 0;
    combo = 0;
    maxCombo = 0;
    movesWithoutClear = 0;
    gameOver = false;
    drag = null;
    particles = [];
    blasts = [];
    popups = [];
    boardFrame.classList.remove('combo-fire');
    overlay.classList.remove('visible');

    refillTray();
    updateHUD();
    saveState();
  }

  function computeLinePreviews(shape, startR, startC) {
    const rows = new Set();
    const cols = new Set();
    const placed = new Set();
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (shape[r][c]) placed.add(`${startR + r},${startC + c}`);
      }
    }

    for (let r = 0; r < GRID; r++) {
      let full = true;
      for (let c = 0; c < GRID; c++) {
        if (board[r][c] === null && !placed.has(`${r},${c}`)) { full = false; break; }
      }
      if (full) rows.add(r);
    }

    for (let c = 0; c < GRID; c++) {
      let full = true;
      for (let r = 0; r < GRID; r++) {
        if (board[r][c] === null && !placed.has(`${r},${c}`)) { full = false; break; }
      }
      if (full) cols.add(c);
    }

    return { rows, cols };
  }

  function spawnBlockShards(r, c, colorIdx) {
    const cx = BOARD_X + (c + 0.5) * CELL;
    const cy = BOARD_Y + (r + 0.5) * CELL;
    const pal = PALETTE[colorIdx] || PALETTE[0];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6 + Math.random() * 0.6;
      const spd = 70 + Math.random() * 170;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        size: 3.5 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? pal.light : pal.main,
        life: 1
      });
    }
  }

  function commitDrop(trayIdx, piece, startR, startC) {
    let cellCount = 0;
    for (let r = 0; r < piece.shape.length; r++) {
      for (let c = 0; c < piece.shape[r].length; c++) {
        if (piece.shape[r][c]) {
          board[startR + r][startC + c] = piece.color;
          cellCount++;
        }
      }
    }
    tray[trayIdx] = null;
    score += cellCount * 10;

    // Check full rows & columns
    const fullRows = [];
    const fullCols = [];
    for (let r = 0; r < GRID; r++) {
      if (board[r].every((v) => v !== null)) fullRows.push(r);
    }
    for (let c = 0; c < GRID; c++) {
      let full = true;
      for (let r = 0; r < GRID; r++) {
        if (board[r][c] === null) { full = false; break; }
      }
      if (full) fullCols.push(c);
    }

    const totalLines = fullRows.length + fullCols.length;
    if (totalLines > 0) {
      movesWithoutClear = 0;
      combo++;
      if (combo > maxCombo) maxCombo = combo;

      const clearedSet = new Map();
      for (const r of fullRows) {
        for (let c = 0; c < GRID; c++) clearedSet.set(`${r},${c}`, { r, c, col: board[r][c] });
      }
      for (const c of fullCols) {
        for (let r = 0; r < GRID; r++) clearedSet.set(`${r},${c}`, { r, c, col: board[r][c] });
      }

      let sumX = 0;
      let sumY = 0;
      for (const { r, c, col } of clearedSet.values()) {
        blasts.push({ r, c, color: col, life: 1 });
        spawnBlockShards(r, c, col);
        sumX += BOARD_X + (c + 0.5) * CELL;
        sumY += BOARD_Y + (r + 0.5) * CELL;
        board[r][c] = null;
      }

      const lineBonus = totalLines * totalLines * 100;
      const gained = Math.round(lineBonus * (1 + (combo - 1) * 0.45));
      score += gained;

      const cx = sumX / clearedSet.size;
      const cy = sumY / clearedSet.size;
      popups.push({
        x: Math.max(48, Math.min(WORLD_W - 48, cx)),
        y: Math.max(40, cy),
        text: `+${gained}`,
        color: totalLines >= 2 ? '#fde047' : '#67e8f9',
        life: 1
      });

      audio.blast(totalLines, combo);
      triggerShake();
      if (combo >= 2 || totalLines >= 2) {
        comboFireTimer = 0.85;
        boardFrame.classList.add('combo-fire');
      }

      if (totalLines >= 4) showCallout(`💥 MEGA BLAST ×${totalLines}!!`, '#f472b6');
      else if (totalLines === 3) showCallout('🔥 TRIPLE BLAST!', '#fde047');
      else if (totalLines === 2) showCallout('⚡ DOUBLE BLAST!', '#67e8f9');
      else if (combo >= 3) showCallout(`🔥 COMBO ×${combo}!`, '#fde047');

      // Check All Clear Bonus!
      const isBoardEmpty = board.every((row) => row.every((v) => v === null));
      if (isBoardEmpty) {
        score += 1000;
        audio.allClear();
        showCallout('🌟 ALL CLEAR! +1000!!', '#fde047');
      }
    } else {
      audio.place();
      movesWithoutClear++;
      // Keep streak alive across up to 2 setup placements; reset on 3rd non-clear
      if (movesWithoutClear >= 3) {
        combo = 0;
      }
    }

    if (tray.every((p) => p === null)) {
      refillTray();
    }

    updateHUD();
    saveState();

    if (!anyTrayPieceFits()) {
      gameOver = true;
      audio.gameOver();
      setTimeout(() => {
        resScore.textContent = score.toLocaleString();
        resCombo.textContent = `×${maxCombo}`;
        resBest.textContent = bestScore.toLocaleString();
        overlay.classList.add('visible');
      }, 420);
    }
  }

  /* ==================== Drawing Helpers ==================== */

  function drawRoundedRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function drawGlossyBlock(x, y, size, colorIdx, alpha = 1, glowHighlight = false) {
    const pal = PALETTE[colorIdx] || PALETTE[0];
    const pad = Math.max(1.5, size * 0.055);
    const bx = x + pad;
    const by = y + pad;
    const bs = size - pad * 2;
    const rad = Math.max(4, bs * 0.18);

    ctx.save();
    ctx.globalAlpha = alpha;
    if (glowHighlight) {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
    }

    const g = ctx.createLinearGradient(bx, by, bx + bs, by + bs);
    g.addColorStop(0, glowHighlight ? '#fef08a' : pal.light);
    g.addColorStop(0.45, pal.main);
    g.addColorStop(1, pal.dark);

    drawRoundedRect(bx, by, bs, bs, rad);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = glowHighlight ? '#ffffff' : 'rgba(255,255,255,0.48)';
    ctx.lineWidth = glowHighlight ? 1.8 : 1.1;
    ctx.stroke();

    // Top inner glass shine
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    drawRoundedRect(bx + 3, by + 2.5, bs - 6, bs * 0.34, Math.max(2, rad * 0.6));
    ctx.fill();

    ctx.restore();
  }

  function getTraySlotCenter(idx) {
    const slotW = WORLD_W / 3;
    return {
      x: slotW * (idx + 0.5),
      y: TRAY_Y + TRAY_H * 0.52
    };
  }

  function update(dt) {
    clock += dt;

    if (comboFireTimer > 0) {
      comboFireTimer -= dt;
      if (comboFireTimer <= 0) boardFrame.classList.remove('combo-fire');
    }

    for (let i = blasts.length - 1; i >= 0; i--) {
      blasts[i].life -= dt * 3.8;
      if (blasts[i].life <= 0) blasts.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 380 * dt;
      p.life -= dt * 1.9;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 46 * dt;
      popups[i].life -= dt * 1.25;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function render() {
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);

    // Background
    ctx.fillStyle = '#0d112b';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Board recessed backdrop
    drawRoundedRect(BOARD_X - 4, BOARD_Y - 4, BOARD_SIZE + 8, BOARD_SIZE + 8, 12);
    ctx.fillStyle = '#080b1f';
    ctx.fill();

    // 8x8 Grid Slots
    const pRows = drag?.previewRows || new Set();
    const pCols = drag?.previewCols || new Set();

    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const x = BOARD_X + c * CELL;
        const y = BOARD_Y + r * CELL;
        const inLineGlow = pRows.has(r) || pCols.has(c);

        drawRoundedRect(x + 2, y + 2, CELL - 4, CELL - 4, 7);
        ctx.fillStyle = inLineGlow
          ? 'rgba(253, 224, 71, 0.2)'
          : (r + c) % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.032)';
        ctx.fill();

        const val = board[r][c];
        if (val !== null) {
          drawGlossyBlock(x, y, CELL, val, 1, inLineGlow);
        }
      }
    }

    // Snap Ghost Preview on Board
    if (drag && drag.snap) {
      const { r: sr, c: sc } = drag.snap;
      const sh = drag.piece.shape;
      for (let r = 0; r < sh.length; r++) {
        for (let c = 0; c < sh[r].length; c++) {
          if (!sh[r][c]) continue;
          const x = BOARD_X + (sc + c) * CELL;
          const y = BOARD_Y + (sr + r) * CELL;
          drawGlossyBlock(x, y, CELL, drag.piece.color, 0.44, pRows.has(sr + r) || pCols.has(sc + c));
        }
      }
    }

    // Blasting Flash Cells
    for (const b of blasts) {
      const x = BOARD_X + b.c * CELL;
      const y = BOARD_Y + b.r * CELL;
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life);
      ctx.fillStyle = '#ffffff';
      const shrink = (1 - b.life) * (CELL * 0.35);
      drawRoundedRect(x + shrink, y + shrink, CELL - shrink * 2, CELL - shrink * 2, 7);
      ctx.fill();
      ctx.restore();
    }

    // Tray Divider Line
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(16, TRAY_Y - 8);
    ctx.lineTo(WORLD_W - 16, TRAY_Y - 8);
    ctx.stroke();

    // 3 Piece Tray Slots
    for (let i = 0; i < 3; i++) {
      const piece = tray[i];
      if (!piece) continue;
      if (drag && drag.trayIdx === i) continue; // currently being dragged!

      const slot = getTraySlotCenter(i);
      const rows = piece.shape.length;
      const cols = piece.shape[0].length;
      const miniCell = Math.min(24, 96 / Math.max(rows, cols));
      const pw = cols * miniCell;
      const ph = rows * miniCell;
      const sx = slot.x - pw / 2;
      const sy = slot.y - ph / 2;
      const canFit = shapeFitsAnywhere(piece.shape);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!piece.shape[r][c]) continue;
          drawGlossyBlock(sx + c * miniCell, sy + r * miniCell, miniCell, piece.color, canFit ? 1 : 0.32, false);
        }
      }
    }

    // Currently Dragged Floating Piece (full board scale, lifted above thumb!)
    if (drag) {
      const sh = drag.piece.shape;
      const rows = sh.length;
      const cols = sh[0].length;
      const pw = cols * CELL;
      const ph = rows * CELL;
      const cx = drag.x;
      const cy = drag.y - drag.liftY;
      const sx = cx - pw / 2;
      const sy = cy - ph / 2;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!sh[r][c]) continue;
          drawGlossyBlock(sx + c * CELL, sy + r * CELL, CELL, drag.piece.color, 0.96, false);
        }
      }
    }

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Floating +SCORE Popups
    for (const pop of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.font = '900 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 7;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  /* ==================== Seamless Thumb-Lift Drag Controls ==================== */

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_W,
      y: ((clientY - rect.top) / rect.height) * WORLD_H
    };
  }

  function updateDragSnap() {
    if (!drag) return;
    const sh = drag.piece.shape;
    const rows = sh.length;
    const cols = sh[0].length;
    const topLeftX = drag.x - (cols * CELL) / 2;
    const topLeftY = (drag.y - drag.liftY) - (rows * CELL) / 2;

    const c = Math.round((topLeftX - BOARD_X) / CELL);
    const r = Math.round((topLeftY - BOARD_Y) / CELL);

    if (canPlaceAt(sh, r, c)) {
      drag.snap = { r, c };
      const pre = computeLinePreviews(sh, r, c);
      drag.previewRows = pre.rows;
      drag.previewCols = pre.cols;
    } else {
      drag.snap = null;
      drag.previewRows = new Set();
      drag.previewCols = new Set();
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (gameOver) return;
    e.preventDefault();
    audio.unlock();
    const pt = clientToWorld(e.clientX, e.clientY);

    // Check if pressed in Tray region
    if (pt.y >= TRAY_Y - 16) {
      const slotIdx = Math.max(0, Math.min(2, Math.floor(pt.x / (WORLD_W / 3))));
      const piece = tray[slotIdx];
      if (!piece) return;

      canvas.setPointerCapture?.(e.pointerId);
      audio.pick();
      drag = {
        trayIdx: slotIdx,
        piece,
        pointerId: e.pointerId,
        x: pt.x,
        y: pt.y,
        liftY: e.pointerType === 'touch' ? 68 : 0,
        snap: null,
        previewRows: new Set(),
        previewCols: new Set()
      };
      updateDragSnap();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const pt = clientToWorld(e.clientX, e.clientY);
    drag.x = pt.x;
    drag.y = pt.y;
    updateDragSnap();
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const finished = drag;
    drag = null;
    if (finished.snap) {
      commitDrop(finished.trayIdx, finished.piece, finished.snap.r, finished.snap.c);
    }
  });

  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // Buttons
  btnNewGame.addEventListener('click', startNewGame);
  btnRestart.addEventListener('click', startNewGame);
  btnMusic.addEventListener('click', () => { audio.toggleMusic(); syncAudioButtons(); });
  btnSound.addEventListener('click', () => { audio.toggleSfx(); syncAudioButtons(); });

  // Init
  if (!loadState()) {
    startNewGame();
  } else {
    updateHUD();
    if (gameOver) {
      resScore.textContent = score.toLocaleString();
      resCombo.textContent = `×${maxCombo}`;
      resBest.textContent = bestScore.toLocaleString();
      overlay.classList.add('visible');
    }
  }

  resizeCanvas();
  syncAudioButtons();

  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeCanvas).observe(boardFrame);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
