// Pfötchen – ein Koop-Spiel für Hund und Katze
(() => {
  'use strict';

  const TS = 32;            // Kachelgröße in px
  const G = 900;            // Schwerkraft
  const INF = 1e9;
  const H_LOW = 18, H_HIGH = 40, H_CRATE = 18, ROBOT_H = 6, DOG_TOP = 14;
  const TOPM = 22;          // Rand oben, damit Mauern nicht abgeschnitten werden
  const VIS = 0.5;          // wie stark Höhe optisch nach oben verschiebt

  const KINDS = {
    dog: { label: 'Hund', speed: 130, swim: 80, jumpV: 159, w: 20, h: 16 },
    cat: { label: 'Katze', speed: 140, swim: 0, jumpV: 247, w: 16, h: 14 },
  };

  const CHANNEL_COLORS = {
    x: ['#e0524a', '#9c2f29'],
    y: ['#3f8fe0', '#245a94'],
    w: ['#f29a2e', '#a8641a'],
    z: ['#a45be0', '#6a3596'],
  };

  const CTRL = {
    dog: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space', 'KeyF'] },
    cat: {
      up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
      jump: ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0', 'ControlRight'],
    },
  };
  const GAME_KEYS = new Set([...Object.values(CTRL.dog).flat(), ...Object.values(CTRL.cat).flat()]);

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const stage = $('stage');

  // ---------- Speicher ----------
  const SAVE_KEY = 'pfoetchen-progress-v1';
  let progress = { unlocked: 1, best: {} };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s.unlocked === 'number') progress = { unlocked: s.unlocked, best: s.best || {} };
  } catch (e) { /* egal */ }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (e) { /* egal */ }
  }

  // ---------- Sound ----------
  let actx = null, muted = false;
  function beep(freq, dur = 0.1, type = 'square', vol = 0.05, slide = 0) {
    if (muted) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const now = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(actx.destination);
      o.start(now); o.stop(now + dur + 0.02);
    } catch (e) { /* kein Audio */ }
  }
  const sfx = {
    jumpDog: () => beep(260, 0.12, 'square', 0.04, 1.6),
    jumpCat: () => beep(520, 0.12, 'triangle', 0.06, 1.8),
    land: () => beep(120, 0.05, 'triangle', 0.04),
    collect: () => { beep(880, 0.08, 'square', 0.04); setTimeout(() => beep(1320, 0.1, 'square', 0.04), 70); },
    gateOpen: () => beep(330, 0.15, 'sawtooth', 0.03, 1.5),
    gateClose: () => beep(300, 0.15, 'sawtooth', 0.03, 0.6),
    push: () => beep(90, 0.12, 'sawtooth', 0.04, 0.8),
    plop: () => beep(200, 0.25, 'sine', 0.08, 0.3),
    ouch: () => beep(180, 0.3, 'square', 0.05, 0.4),
    bark: () => { beep(420, 0.07, 'square', 0.05, 0.7); },
    meow: () => beep(700, 0.2, 'triangle', 0.05, 1.4),
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'square', 0.05), i * 110)),
  };

  // ---------- Eingabe ----------
  const keys = new Set();
  const pressed = new Set();
  addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code) && state === 'play') e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
    onKey(e.code, e);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const padPrevJump = [false, false];
  function readInput(kind, idx) {
    const c = CTRL[kind];
    const any = (arr) => arr.some((k) => keys.has(k));
    let mx = (any(c.right) ? 1 : 0) - (any(c.left) ? 1 : 0);
    let my = (any(c.down) ? 1 : 0) - (any(c.up) ? 1 : 0);
    let jump = c.jump.some((k) => pressed.has(k));
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && pads[idx];
    if (pad) {
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.abs(ax) > 0.35) mx = Math.sign(ax);
      if (Math.abs(ay) > 0.35) my = Math.sign(ay);
      const b = (i) => pad.buttons[i] && pad.buttons[i].pressed;
      if (b(14)) mx = -1; if (b(15)) mx = 1; if (b(12)) my = -1; if (b(13)) my = 1;
      const j = b(0) || b(1);
      if (j && !padPrevJump[idx]) jump = true;
      padPrevJump[idx] = j;
    }
    if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
    return { mx, my, jump };
  }

  // ---------- Spielzustand ----------
  let state = 'menu';
  let levelIdx = 0, level, grid, cols, rows;
  let crates, robots, items, plates, gates, gateMap, latched, players, particles, starts;
  let time = 0, winT = 0, collected = 0, totalItems = 0, deaths = 0, frameT = 0;
  let scale = 1, dpr = 1;
  let curDt = 0;

  const key = (x, y) => x + ',' + y;
  const inB = (tx, ty) => tx >= 0 && ty >= 0 && tx < cols && ty < rows;
  const tileOf = (px) => Math.floor(px / TS);
  const isGate = (t) => t === 'X' || t === 'Y' || t === 'W' || t === 'Z';
  const isPlate = (t) => t === 'x' || t === 'y' || t === 'w' || t === 'z';

  function loadLevel(i) {
    levelIdx = i;
    level = window.LEVELS[i];
    rows = level.map.length;
    cols = level.map[0].length;
    grid = []; crates = []; robots = []; items = []; plates = []; gates = []; gateMap = new Map();
    latched = new Set(); particles = []; starts = {};
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const ch = level.map[y][x] || '#';
        let base = ch;
        const cx = x * TS + TS / 2, cy = y * TS + TS / 2;
        switch (ch) {
          case 'd': starts.dog = [cx, cy]; base = '.'; break;
          case 'c': starts.cat = [cx, cy]; base = '.'; break;
          case 'B': crates.push({ tx: x, ty: y, ox: 0, oy: 0, moving: false, sink: null }); base = '.'; break;
          case 'R': robots.push({ x: cx, y: cy, vx: 70, vy: 0, t: Math.random() * 6 }); base = '.'; break;
          case 'V': robots.push({ x: cx, y: cy, vx: 0, vy: 70, t: Math.random() * 6 }); base = '.'; break;
          case 'f': case 'b': items.push({ x: cx, y: cy, type: ch, got: false, t: Math.random() * 6 }); base = '.'; break;
          default:
            if (isPlate(ch)) plates.push({ tx: x, ty: y, ch, pressed: false });
            if (isGate(ch)) {
              const g = { tx: x, ty: y, ch: ch.toLowerCase(), open: false, anim: 0 };
              gates.push(g); gateMap.set(key(x, y), g);
            }
        }
        row.push(base);
      }
      grid.push(row);
    }
    players = [makePlayer('dog', starts.dog), makePlayer('cat', starts.cat)];
    time = 0; winT = 0; collected = 0; deaths = 0; totalItems = items.length;
    state = 'play';
    hideOverlays();
    $('hud').classList.remove('hidden');
    $('hint').textContent = level.hint;
    $('hud-level').textContent = `Level ${i + 1}/${window.LEVELS.length}: ${level.name}`;
    resize();
  }

  function makePlayer(kind, pos) {
    return {
      kind, def: KINDS[kind], x: pos[0], y: pos[1], sx: pos[0], sy: pos[1],
      z: 0, vz: 0, grounded: true, ground: 0, facing: 1, dead: 0, deadType: null,
      pushT: 0, pushing: false, anim: 0, moving: false, swimming: false, lastDX: 0, lastDY: 0,
    };
  }

  function crateAt(tx, ty) {
    for (const c of crates) if (c.tx === tx && c.ty === ty) return c;
    return null;
  }

  function solidHeight(tx, ty, kind) {
    if (!inB(tx, ty)) return INF;
    if (crateAt(tx, ty)) return H_CRATE;
    const t = grid[ty][tx];
    switch (t) {
      case '#': return INF;
      case 'L': return H_LOW;
      case 'H': return H_HIGH;
      case 'C': return kind === 'cat' ? 0 : INF;
      case 'D': return kind === 'dog' ? 0 : INF;
      case 'X': case 'Y': case 'W': case 'Z': return gateMap.get(key(tx, ty)).open ? 0 : INF;
    }
    return 0;
  }

  function forTiles(x, y, w, h, fn) {
    const x0 = tileOf(x - w / 2), x1 = tileOf(x + w / 2 - 0.01);
    const y0 = tileOf(y - h / 2), y1 = tileOf(y + h / 2 - 0.01);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (fn(tx, ty)) return true;
    return false;
  }

  function blocked(p, x, y) {
    return forTiles(x, y, p.def.w, p.def.h, (tx, ty) => solidHeight(tx, ty, p.kind) > p.z + 2);
  }

  function dogUnder(cat) {
    const d = players[0];
    if (d.dead) return null;
    if (Math.abs(d.x - cat.x) < 15 && Math.abs(d.y - cat.y) < 13) return d;
    return null;
  }

  function groundAt(p) {
    let g = 0;
    forTiles(p.x, p.y, p.def.w, p.def.h, (tx, ty) => {
      const h = solidHeight(tx, ty, p.kind);
      if (h < INF && h <= p.z + 2 && h > g) g = h;
    });
    if (p.kind === 'cat') {
      const d = dogUnder(p);
      if (d && !d.swimming) {
        const top = d.z + DOG_TOP;
        if (p.z >= top - 4 && top > g) g = top;
      }
    }
    return g;
  }

  function tileFreeOfActors(tx, ty, maxZ) {
    const x0 = tx * TS, y0 = ty * TS;
    for (const p of players) {
      if (p.dead || p.z >= maxZ) continue;
      if (p.x + p.def.w / 2 > x0 && p.x - p.def.w / 2 < x0 + TS && p.y + p.def.h / 2 > y0 && p.y - p.def.h / 2 < y0 + TS) return false;
    }
    for (const r of robots) {
      if (r.x + 11 > x0 && r.x - 11 < x0 + TS && r.y + 11 > y0 && r.y - 11 < y0 + TS) return false;
    }
    return true;
  }

  function crateCanEnter(tx, ty) {
    if (!inB(tx, ty) || crateAt(tx, ty)) return false;
    const t = grid[ty][tx];
    if ('#LHCD'.includes(t)) return false;
    if (isGate(t) && !gateMap.get(key(tx, ty)).open) return false;
    return tileFreeOfActors(tx, ty, H_CRATE - 2);
  }

  function tryPush(p, sx, sy) {
    const cx = sx ? tileOf(p.x + sx * (p.def.w / 2 + 2)) : tileOf(p.x);
    const cy = sy ? tileOf(p.y + sy * (p.def.h / 2 + 2)) : tileOf(p.y);
    const c = crateAt(cx, cy);
    if (!c || c.moving) return;
    p.pushing = true;
    p.pushT += curDt;
    if (p.pushT < 0.12) return;
    p.pushT = 0;
    const nx = cx + sx, ny = cy + sy;
    if (!crateCanEnter(nx, ny)) return;
    c.tx = nx; c.ty = ny; c.ox = -sx * TS; c.oy = -sy * TS; c.moving = true;
    const t = grid[ny][nx];
    if (t === '_' || t === '~') c.sink = t;
    sfx.push();
  }

  function moveAxis(p, dx, dy) {
    if (!dx && !dy) return;
    const nx = p.x + dx, ny = p.y + dy;
    if (!blocked(p, nx, ny)) { p.x = nx; p.y = ny; return; }
    if (p.kind === 'dog' && !p.swimming && p.z < 2) tryPush(p, Math.sign(dx), Math.sign(dy));
    // Ecken-Hilfe: leicht seitlich rutschen, wenn man knapp an einer Kante hängt
    const step = Math.abs(dx || dy);
    for (let o = 1; o <= 10; o++) {
      for (const s of [-1, 1]) {
        if (dx) {
          if (!blocked(p, nx, p.y + s * o)) {
            const m = s * Math.min(step, o);
            if (!blocked(p, p.x, p.y + m)) p.y += m;
            return;
          }
        } else if (!blocked(p, p.x + s * o, ny)) {
          const m = s * Math.min(step, o);
          if (!blocked(p, p.x + m, p.y)) p.x += m;
          return;
        }
      }
    }
  }

  function kill(p, type) {
    if (p.dead > 0) return;
    p.dead = 0.9; p.deadType = type; deaths++;
    if (type === 'splash') { splash(p.x, p.y); sfx.plop(); }
    else if (type === 'fall') sfx.plop();
    else { burst(p.x, p.y - 8, '#ffffff', 12); sfx.ouch(); }
  }

  function respawn(p) {
    p.x = p.sx; p.y = p.sy; p.z = 0; p.vz = 0; p.grounded = true; p.dead = 0; p.deadType = null;
    burst(p.x, p.y, '#fff6c0', 10);
  }

  function updatePlayer(p, inp, dt) {
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) respawn(p);
      return;
    }
    const startX = p.x, startY = p.y;
    const ctx0 = tileOf(p.x), cty0 = tileOf(p.y);
    p.swimming = p.kind === 'dog' && p.z < 1 && inB(ctx0, cty0) && grid[cty0][ctx0] === '~' && !crateAt(ctx0, cty0);

    // Katze wird vom Hund getragen
    if (p.kind === 'cat' && p.grounded && p.z > 1) {
      const d = dogUnder(p);
      if (d && Math.abs(p.z - (d.z + DOG_TOP)) < 3) {
        if (d.lastDX) moveAxis(p, d.lastDX, 0);
        if (d.lastDY) moveAxis(p, 0, d.lastDY);
      }
    }

    if (inp.jump && p.grounded && !p.swimming) {
      p.vz = p.def.jumpV; p.grounded = false;
      (p.kind === 'dog' ? sfx.jumpDog : sfx.jumpCat)();
      dust(p.x, p.y + 6);
    }

    const spd = p.swimming ? p.def.swim : p.def.speed;
    p.pushing = false;
    if (inp.mx || inp.my) {
      if (inp.mx) p.facing = Math.sign(inp.mx);
      const bx = p.x, by = p.y;
      moveAxis(p, inp.mx * spd * dt, 0);
      moveAxis(p, 0, inp.my * spd * dt);
      p.moving = Math.abs(p.x - bx) + Math.abs(p.y - by) > 0.01;
      p.anim += dt * (p.swimming ? 7 : 14);
    } else p.moving = false;
    if (!p.pushing) p.pushT = 0;

    const g = groundAt(p);
    if (!p.grounded || p.z > g + 0.01) {
      p.vz -= G * dt;
      p.z += p.vz * dt;
      if (p.z <= g) {
        if (p.vz < -150) { dust(p.x, p.y + 6); sfx.land(); }
        p.z = g; p.vz = 0; p.grounded = true;
      } else p.grounded = false;
    } else { p.z = g; p.grounded = true; }
    p.ground = groundAt(p);

    if (p.grounded && p.z < 1) {
      const tx = tileOf(p.x), ty = tileOf(p.y);
      const t = inB(tx, ty) ? grid[ty][tx] : '#';
      if (!crateAt(tx, ty)) {
        if (t === '_') kill(p, 'fall');
        else if (t === '~' && p.kind === 'cat') kill(p, 'splash');
        else if (t === '~' && p.swimming && Math.random() < dt * 6) ripple(p.x, p.y + 4);
      }
    }
    p.lastDX = p.x - startX; p.lastDY = p.y - startY;
  }

  function robotBlocked(tx, ty) {
    if (!inB(tx, ty)) return true;
    if (crateAt(tx, ty)) return true;
    const t = grid[ty][tx];
    if ('#LHCD_~'.includes(t)) return true;
    if (isGate(t) && !gateMap.get(key(tx, ty)).open) return true;
    return false;
  }

  function updateRobots(dt) {
    for (const r of robots) {
      r.t += dt;
      const nx = r.x + r.vx * dt, ny = r.y + r.vy * dt;
      const fx = nx + Math.sign(r.vx) * 12, fy = ny + Math.sign(r.vy) * 12;
      if (robotBlocked(tileOf(fx), tileOf(fy))) { r.vx = -r.vx; r.vy = -r.vy; }
      else { r.x = nx; r.y = ny; }
      for (const p of players) {
        if (p.dead > 0 || p.z >= ROBOT_H) continue;
        if (Math.abs(p.x - r.x) < p.def.w / 2 + 7 && Math.abs(p.y - r.y) < p.def.h / 2 + 7) kill(p, 'robot');
      }
    }
  }

  function updateCrates(dt) {
    for (let i = crates.length - 1; i >= 0; i--) {
      const c = crates[i];
      if (!c.moving) continue;
      const sp = (TS / 0.16) * dt;
      c.ox = Math.sign(c.ox) * Math.max(0, Math.abs(c.ox) - sp);
      c.oy = Math.sign(c.oy) * Math.max(0, Math.abs(c.oy) - sp);
      if (!c.ox && !c.oy) {
        c.moving = false;
        if (c.sink) {
          grid[c.ty][c.tx] = c.sink === '_' ? 'F' : '=';
          crates.splice(i, 1);
          if (c.sink === '~') splash(c.tx * TS + 16, c.ty * TS + 16); else burst(c.tx * TS + 16, c.ty * TS + 16, '#a0703c', 14);
          sfx.plop();
        }
      }
    }
  }

  function updateSwitches(dt) {
    for (const pl of plates) {
      const c = crateAt(pl.tx, pl.ty);
      pl.pressed = (c && !c.moving) || players.some((p) => p.dead <= 0 && p.z < 1 && tileOf(p.x) === pl.tx && tileOf(p.y) === pl.ty);
    }
    const chanOpen = {};
    for (const ch of ['x', 'y', 'w', 'z']) {
      const ps = plates.filter((p) => p.ch === ch);
      if (!ps.length) { chanOpen[ch] = false; continue; }
      if (ch === 'z') {
        if (!latched.has('z') && ps.every((p) => p.pressed)) { latched.add('z'); sfx.win(); }
        chanOpen[ch] = latched.has('z');
      } else chanOpen[ch] = ps.some((p) => p.pressed);
    }
    for (const g of gates) {
      let target = chanOpen[g.ch];
      if (!target && g.open && occupied(g.tx, g.ty)) target = true;
      if (target !== g.open) {
        g.open = target;
        (target ? sfx.gateOpen : sfx.gateClose)();
      }
      g.anim += ((g.open ? 1 : 0) - g.anim) * Math.min(1, dt * 12);
    }
  }

  function occupied(tx, ty) {
    if (crateAt(tx, ty)) return true;
    return !tileFreeOfActors(tx, ty, INF);
  }

  function updateItems() {
    for (const it of items) {
      if (it.got) continue;
      for (const p of players) {
        if (p.dead > 0) continue;
        if (Math.hypot(p.x - it.x, p.y - it.y) < 18 && p.z < 26) {
          it.got = true; collected++;
          burst(it.x, it.y - 8, '#ffe066', 12);
          sfx.collect();
          break;
        }
      }
    }
  }

  function checkWin(dt) {
    const onExit = players.every((p) => {
      if (p.dead > 0 || !p.grounded || p.z > 1) return false;
      const tx = tileOf(p.x), ty = tileOf(p.y);
      return inB(tx, ty) && grid[ty][tx] === 'E';
    });
    if (onExit) {
      winT += dt;
      if (winT > 0.35) completeLevel();
    } else winT = 0;
  }

  function completeLevel() {
    state = 'won';
    sfx.win();
    for (let i = 0; i < 40; i++) burst(players[0].x, players[0].y - 10, ['#ffd23f', '#ff6b9a', '#6bd3ff', '#9cff6b'][i % 4], 1);
    const n = levelIdx + 1;
    if (progress.unlocked < n + 1) progress.unlocked = Math.min(window.LEVELS.length, n + 1);
    const prevBest = progress.best[n];
    const newBest = !prevBest || time < prevBest;
    if (newBest) progress.best[n] = Math.round(time * 10) / 10;
    save();
    const last = levelIdx === window.LEVELS.length - 1;
    $('won-title').textContent = last ? 'Alle 10 Level geschafft! 🏆' : `Level ${n} geschafft!`;
    $('won-text').innerHTML =
      `Zeit: <b>${fmtTime(time)}</b>${newBest ? ' (neue Bestzeit!)' : ''}<br>` +
      `Leckerli: <b>${collected}/${totalItems}</b><br>` +
      `Ausrutscher: <b>${deaths}</b>` +
      (last ? '<br><br>Hund und Katze sind jetzt beste Freunde. 🐶❤️🐱' : '');
    $('btn-next').classList.toggle('hidden', last);
    setTimeout(() => { if (state === 'won') $('won').classList.remove('hidden'); }, 700);
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // ---------- Partikel ----------
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 90;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.6 + Math.random() * 0.4, max: 1, color, r: 2 + Math.random() * 2, g: 200 });
    }
  }
  function dust(x, y) {
    for (let i = 0; i < 5; i++) particles.push({ x: x + (Math.random() - 0.5) * 12, y, vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 20, life: 0.4, max: 0.4, color: 'rgba(240,230,210,0.9)', r: 2.5, g: 0 });
  }
  function splash(x, y) {
    for (let i = 0; i < 18; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, s = 60 + Math.random() * 80;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, max: 0.7, color: '#bfe6ff', r: 2.5, g: 400 });
    }
  }
  function ripple(x, y) {
    particles.push({ x, y, vx: 0, vy: 0, life: 0.8, max: 0.8, ring: true, color: 'rgba(255,255,255,0.7)', r: 4, g: 0 });
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life -= dt;
      if (q.life <= 0) { particles.splice(i, 1); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    }
  }

  // ---------- Hauptschleife ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    frameT += dt;
    if (state === 'play') step(dt);
    else if (state === 'won') { updateParticles(dt); }
    if (level) render();
    pressed.clear();
    requestAnimationFrame(frame);
  }

  function step(dt) {
    curDt = dt;
    time += dt;
    updateSwitches(dt);
    updatePlayer(players[0], readInput('dog', 0), dt);
    updatePlayer(players[1], readInput('cat', 1), dt);
    updateCrates(dt);
    updateRobots(dt);
    updateItems();
    updateParticles(dt);
    checkWin(dt);
    $('hud-items').textContent = `🦴🐟 ${collected}/${totalItems}`;
    $('hud-time').textContent = `⏱ ${fmtTime(time)}`;
  }

  // ---------- Zeichnen ----------
  function resize() {
    if (!level) return;
    const W = cols * TS, H = rows * TS + TOPM;
    const r = stage.getBoundingClientRect();
    scale = Math.max(0.3, Math.min(r.width / W, r.height / H));
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * scale * dpr);
    canvas.height = Math.round(H * scale * dpr);
    canvas.style.width = Math.round(W * scale) + 'px';
    canvas.style.height = Math.round(H * scale) + 'px';
  }
  addEventListener('resize', resize);

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ell(x, y, rx, ry, color, rot = 0) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
  }
  function circ(x, y, r, color) { ell(x, y, r, r, color); }

  // Erhöhter Block: Grundfläche (x,y,TS,TS), optische Höhe h
  function block(x, y, h, top, side, ox = 0, oy = 0) {
    const off = h * VIS;
    ctx.fillStyle = side;
    ctx.fillRect(x + ox, y + oy + TS - off, TS, off);
    ctx.fillStyle = top;
    ctx.fillRect(x + ox, y + oy - off, TS, TS);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + ox, y + oy + TS - off, TS, 2);
  }

  function drawFloor(tx, ty) {
    const x = tx * TS, y = ty * TS;
    const t = grid[ty][tx];
    const grass = (tx + ty) % 2 ? '#a5d98f' : '#9bd184';
    if (t === '_') {
      ctx.fillStyle = '#2a2134'; ctx.fillRect(x, y, TS, TS);
      ctx.fillStyle = '#3d3149';
      if (ty > 0 && grid[ty - 1][tx] !== '_') ctx.fillRect(x, y, TS, 8);
      return;
    }
    if (t === '~' || t === '=') {
      ctx.fillStyle = '#4aa3df'; ctx.fillRect(x, y, TS, TS);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        const yy = y + 9 + i * 14, ph = frameT * 2 + tx * 0.9 + ty * 1.7 + i;
        ctx.beginPath();
        ctx.moveTo(x + 4, yy + Math.sin(ph) * 2);
        ctx.quadraticCurveTo(x + 16, yy - 4 + Math.sin(ph + 1) * 2, x + 28, yy + Math.sin(ph + 2) * 2);
        ctx.stroke();
      }
      if (t === '=') {
        const bob = Math.sin(frameT * 2 + tx) * 1;
        ctx.fillStyle = '#a8743f'; ctx.fillRect(x + 2, y + 3 + bob, TS - 4, TS - 6);
        ctx.fillStyle = '#8a5a2c';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 2, y + 3 + bob + i * 6.5 + 5, TS - 4, 1.5);
      }
      return;
    }
    ctx.fillStyle = grass; ctx.fillRect(x, y, TS, TS);
    if ((tx * 7 + ty * 13) % 5 === 0) {
      ctx.fillStyle = '#86c06f';
      ctx.fillRect(x + 8, y + 10, 2, 4); ctx.fillRect(x + 11, y + 9, 2, 5); ctx.fillRect(x + 22, y + 20, 2, 4);
    }
    if (t === 'F') {
      ctx.fillStyle = '#8a5a2c'; ctx.fillRect(x + 1, y + 1, TS - 2, TS - 2);
      ctx.strokeStyle = '#6b4220'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, TS - 6, TS - 6);
    } else if (isPlate(t)) {
      const pl = plates.find((p) => p.tx === tx && p.ty === ty);
      const [c1, c2] = CHANNEL_COLORS[t];
      ctx.fillStyle = '#6d6a63'; rr(x + 4, y + 4, TS - 8, TS - 8, 6); ctx.fill();
      ctx.fillStyle = pl && pl.pressed ? c2 : c1;
      const inset = pl && pl.pressed ? 8 : 6;
      rr(x + inset, y + inset - (pl && pl.pressed ? 0 : 2), TS - inset * 2, TS - inset * 2, 5); ctx.fill();
      if (t === 'z') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('2×', x + 16, y + 15);
      }
    } else if (t === 'E') {
      const pulse = 0.5 + 0.5 * Math.sin(frameT * 3);
      ctx.fillStyle = `rgba(255, 214, 64, ${0.75 + pulse * 0.25})`;
      rr(x + 2, y + 2, TS - 4, TS - 4, 5); ctx.fill();
      ctx.fillStyle = '#d99a1e';
      paw(x + 16, y + 17, 0.9);
    } else if (isGate(t)) {
      const g = gateMap.get(key(tx, ty));
      if (g.open) {
        ctx.fillStyle = CHANNEL_COLORS[g.ch][1];
        ctx.fillRect(x, y + 2, TS, 3); ctx.fillRect(x, y + TS - 5, TS, 3);
      }
    }
  }

  function paw(x, y, s) {
    ell(x, y + 3 * s, 6 * s, 5 * s, ctx.fillStyle);
    const c = ctx.fillStyle;
    circ(x - 7 * s, y - 3 * s, 2.6 * s, c); circ(x - 2.5 * s, y - 7 * s, 2.6 * s, c);
    circ(x + 2.5 * s, y - 7 * s, 2.6 * s, c); circ(x + 7 * s, y - 3 * s, 2.6 * s, c);
  }

  function drawRaised(tx, ty) {
    const x = tx * TS, y = ty * TS;
    const t = grid[ty][tx];
    if (t === '#') {
      // unterste Reihe flach, damit nichts verdeckt wird
      block(x, y, ty === rows - 1 ? 6 : 28, '#4f8a3c', '#35632a');
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(x + 9, y - 14 + 8, 5, 0, 7); ctx.arc(x + 22, y - 14 + 20, 6, 0, 7); ctx.fill();
    } else if (t === 'L') {
      block(x, y, H_LOW, '#c9c3b5', '#948d7e');
      ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y - 9 + 2.5, 13, 13); ctx.strokeRect(x + 16.5, y - 9 + 16.5, 13, 13);
    } else if (t === 'H') {
      block(x, y, H_HIGH, '#d0785a', '#9a4f36');
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 4; i++) ctx.fillRect(x, y - 20 + i * 8 + 4, TS, 1.5);
      ctx.fillRect(x + 15, y - 20, 1.5, TS);
    } else if (t === 'C') {
      block(x, y, 28, '#4f8a3c', '#35632a');
      ctx.fillStyle = '#5b3a1e'; rr(x + 8, y - 14 + 8, 16, 16, 5); ctx.fill();
      ctx.fillStyle = '#c49a6c'; rr(x + 10, y - 14 + 10, 12, 12, 3); ctx.fill();
      ctx.fillStyle = '#000'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🐱', x + 16, y - 14 + 16.5);
    } else if (t === 'D') {
      // Zaun mit Loch
      ctx.fillStyle = '#7a5530'; ctx.fillRect(x + 4, y + 10, TS - 8, 14);
      ctx.fillStyle = '#3d2a17'; ell(x + 16, y + 20, 9, 6, '#3d2a17');
      ctx.fillStyle = '#d9b17a';
      for (let i = 0; i < 4; i++) {
        const px = x + 3 + i * 7.5;
        ctx.fillRect(px, y - 8, 5, 24);
        ctx.beginPath(); ctx.moveTo(px, y - 8); ctx.lineTo(px + 2.5, y - 12); ctx.lineTo(px + 5, y - 8); ctx.fill();
      }
      ctx.fillStyle = '#b38c58'; ctx.fillRect(x, y - 2, TS, 3); ctx.fillRect(x, y + 8, TS, 3);
      ctx.fillStyle = '#000'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🐶', x + 16, y + 20);
    } else if (isGate(t)) {
      const g = gateMap.get(key(tx, ty));
      const [c1, c2] = CHANNEL_COLORS[g.ch];
      const hgt = 28 * (1 - g.anim);
      if (hgt > 1) {
        const off = hgt * VIS;
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, y + 2, TS, TS - 4);
        ctx.fillStyle = c2; ctx.fillRect(x, y + TS - off - 4, TS, 4);
        ctx.fillStyle = c1; ctx.fillRect(x, y - off, TS, 5);
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 3 + i * 8, y - off, 4, TS - 2);
        ctx.fillStyle = c2; ctx.fillRect(x, y + TS - off - 2, TS, 3);
      }
    }
  }

  function drawCrate(c) {
    const x = c.tx * TS + c.ox, y = c.ty * TS + c.oy;
    block(x, y, H_CRATE, '#c48a4c', '#8a5a2c');
    const off = H_CRATE * VIS;
    ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y - off + 3, TS - 6, TS - 6);
    ctx.beginPath(); ctx.moveTo(x + 4, y - off + 4); ctx.lineTo(x + TS - 4, y - off + TS - 4);
    ctx.moveTo(x + TS - 4, y - off + 4); ctx.lineTo(x + 4, y - off + TS - 4); ctx.stroke();
  }

  function drawItem(it) {
    const bob = Math.sin(frameT * 3 + it.t) * 2.5;
    ell(it.x, it.y + 6, 7, 3, 'rgba(0,0,0,0.18)');
    ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(it.type === 'f' ? '🐟' : '🦴', it.x, it.y - 4 + bob);
  }

  function drawRobot(r) {
    ell(r.x, r.y + 5, 13, 6, 'rgba(0,0,0,0.25)');
    ell(r.x, r.y + 1, 12, 9, '#3a3f4a');
    ell(r.x, r.y - 2, 12, 9, '#cfd5df');
    ell(r.x, r.y - 3, 7, 5, '#9aa3b2');
    const blink = Math.sin(r.t * 8) > 0;
    circ(r.x + (r.vx ? Math.sign(r.vx) * 7 : 0), r.y - 2 + (r.vy ? Math.sign(r.vy) * 5 : 0), 2, blink ? '#ff4040' : '#701010');
    // Bürsten
    ctx.strokeStyle = '#555'; ctx.lineWidth = 1;
    const a = r.t * 12;
    for (let i = 0; i < 3; i++) {
      const aa = a + i * 2.1;
      ctx.beginPath(); ctx.moveTo(r.x - 9, r.y + 4); ctx.lineTo(r.x - 9 + Math.cos(aa) * 4, r.y + 4 + Math.sin(aa) * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r.x + 9, r.y + 4); ctx.lineTo(r.x + 9 + Math.cos(-aa) * 4, r.y + 4 + Math.sin(-aa) * 2); ctx.stroke();
    }
  }

  function drawPlayer(p) {
    let sc = 1, alpha = 1;
    if (p.dead > 0) {
      const k = p.dead / 0.9;
      if (p.deadType === 'fall') sc = Math.max(0.05, k);
      else if (p.deadType === 'splash') alpha = k;
      else alpha = Math.floor(p.dead * 20) % 2 ? 0.2 : 0.8;
    }
    const gy = p.y - p.ground * VIS;
    if (p.dead <= 0 && !p.swimming) {
      const shrink = Math.max(0.4, 1 - (p.z - p.ground) / 60);
      ell(p.x, gy + 6, 11 * shrink, 4 * shrink, 'rgba(0,0,0,0.25)');
    }
    const y = p.y - p.z * VIS + (p.dead > 0 && p.deadType === 'fall' ? (1 - sc) * 10 : 0);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, y);
    ctx.scale(sc, sc);
    if (p.kind === 'dog') drawDog(p); else drawCat(p);
    ctx.restore();
    // Kennzeichnung
    if (p.dead <= 0) {
      ctx.fillStyle = p.kind === 'dog' ? 'rgba(196,136,74,0.95)' : 'rgba(240,160,80,0.95)';
      ctx.beginPath();
      const my = y - 26;
      ctx.moveTo(p.x - 4, my); ctx.lineTo(p.x + 4, my); ctx.lineTo(p.x, my + 5); ctx.fill();
    }
  }

  function drawDog(p) {
    const f = p.facing, t = p.anim, mv = p.moving;
    ctx.scale(f, 1);
    if (p.swimming) {
      ctx.save(); ctx.beginPath(); ctx.rect(-20, -30, 40, 31); ctx.clip();
    }
    const leg = mv ? Math.sin(t) * 3 : 0;
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(-9 + leg, 1, 4, 7); ctx.fillRect(5 - leg, 1, 4, 7);
    ctx.fillStyle = '#8f5a2c';
    ctx.fillRect(-6 - leg, 1, 4, 7); ctx.fillRect(8 + leg, 1, 3.5, 7);
    // Schwanz
    ctx.strokeStyle = '#a8703c'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    const wag = Math.sin(frameT * (mv ? 18 : 9)) * 4;
    ctx.beginPath(); ctx.moveTo(-10, -4); ctx.quadraticCurveTo(-16, -8, -15 + wag * 0.3, -14 + wag * 0.4); ctx.stroke();
    // Körper
    ell(0, -2, 12.5, 8, '#c4884a');
    ell(-2, -5, 6, 3, '#d9a368');
    // Halsband
    ctx.fillStyle = '#e04848'; ctx.fillRect(6, -10, 3, 9);
    circ(8, -1, 1.8, '#ffd23f');
    // Kopf
    circ(11, -10, 7.5, '#c4884a');
    ell(16.5, -7.5, 4.5, 3.5, '#e8c08e');
    circ(20, -8.5, 1.8, '#222');
    circ(12.5, -12, 1.5, '#222');
    circ(13, -12.5, 0.5, '#fff');
    // Ohr
    ell(7.5, -9, 3, 6.5, '#7a4a22', 0.3);
    if (p.swimming) ctx.restore();
    if (p.pushing) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(22, -10, 4, 2); ctx.fillRect(22, -5, 5, 2); }
  }

  function drawCat(p) {
    const f = p.facing, t = p.anim, mv = p.moving;
    ctx.scale(f, 1);
    const leg = mv ? Math.sin(t) * 2.5 : 0;
    ctx.fillStyle = '#c06f2c';
    ctx.fillRect(-8 + leg, 0, 3, 7); ctx.fillRect(5 - leg, 0, 3, 7);
    ctx.fillStyle = '#d98238';
    ctx.fillRect(-5 - leg, 0, 3, 7); ctx.fillRect(7.5 + leg, 0, 3, 7);
    // Schwanz
    ctx.strokeStyle = '#e08a3c'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    const sw = Math.sin(frameT * 4) * 3;
    ctx.beginPath(); ctx.moveTo(-9, -3); ctx.bezierCurveTo(-17, -6, -12 + sw, -16, -16 + sw, -22); ctx.stroke();
    // Körper
    ell(0, -3, 11, 6.5, '#f0a050');
    ctx.fillStyle = '#c96f28';
    ctx.fillRect(-5, -9, 2, 5); ctx.fillRect(-1, -9.5, 2, 5); ctx.fillRect(3, -9, 2, 4);
    // Kopf
    circ(10, -11, 6.5, '#f0a050');
    ctx.fillStyle = '#f0a050';
    ctx.beginPath(); ctx.moveTo(5, -14); ctx.lineTo(6, -21); ctx.lineTo(10, -16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, -16.5); ctx.lineTo(14, -21); ctx.lineTo(15.5, -13.5); ctx.fill();
    ctx.fillStyle = '#ffc1c9';
    ctx.beginPath(); ctx.moveTo(6.5, -15.5); ctx.lineTo(7, -19); ctx.lineTo(9, -16); ctx.fill();
    ell(13, -8.5, 3.2, 2.4, '#fff1dc');
    circ(15.8, -9.5, 1.1, '#e86a8a');
    ell(12.5, -12.5, 1.3, 1.8, '#2f8f2f');
    ell(12.7, -12.5, 0.5, 1.4, '#111');
    // Schnurrhaare
    ctx.strokeStyle = 'rgba(80,60,40,0.6)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(21, -9.5); ctx.moveTo(15, -7.5); ctx.lineTo(21, -6.5); ctx.stroke();
  }

  function render() {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, TOPM * scale * dpr);
    ctx.fillStyle = '#35632a';
    ctx.fillRect(0, -TOPM, cols * TS, rows * TS + TOPM);
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) drawFloor(tx, ty);

    // Plätten-zu-Tor Hinweise: leuchtender Rand um Tore, deren Platte gedrückt ist
    // Objekte zeilenweise (für Tiefenwirkung)
    const ents = [];
    for (const it of items) if (!it.got) ents.push({ y: it.y, d: () => drawItem(it) });
    for (const r of robots) ents.push({ y: r.y, d: () => drawRobot(r) });
    for (const p of players) ents.push({ y: p.y + 0.5, d: () => drawPlayer(p) });
    ents.sort((a, b) => a.y - b.y);
    let ei = 0;
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) drawRaised(tx, ty);
      for (const c of crates) if (Math.round((c.ty * TS + c.oy) / TS) === ty) drawCrate(c);
      while (ei < ents.length && tileOf(ents[ei].y) <= ty) ents[ei++].d();
    }
    while (ei < ents.length) ents[ei++].d();

    for (const q of particles) {
      const a = Math.max(0, q.life / q.max);
      if (q.ring) {
        ctx.strokeStyle = q.color; ctx.globalAlpha = a; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r + (1 - a) * 10, (q.r + (1 - a) * 10) * 0.45, 0, 0, 7); ctx.stroke();
      } else {
        ctx.globalAlpha = a; ctx.fillStyle = q.color;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---------- Menüs ----------
  function hideOverlays() {
    for (const id of ['menu', 'won', 'paused']) $(id).classList.add('hidden');
  }

  function showMenu() {
    state = 'menu';
    hideOverlays();
    $('menu').classList.remove('hidden');
    const box = $('levels');
    box.innerHTML = '';
    window.LEVELS.forEach((L, i) => {
      const b = document.createElement('button');
      const locked = i + 1 > progress.unlocked;
      b.className = 'lvl' + (locked ? ' locked' : '') + (progress.best[i + 1] ? ' done' : '');
      b.innerHTML = `<span class="n">${i + 1}</span><span class="t">${L.name}</span>` +
        (progress.best[i + 1] ? `<span class="b">⏱ ${fmtTime(progress.best[i + 1])}</span>` : '');
      b.disabled = locked;
      b.title = locked ? 'Erst das vorige Level schaffen' : L.name;
      b.addEventListener('click', () => loadLevel(i));
      box.appendChild(b);
    });
  }

  function onKey(code, e) {
    if (code === 'KeyM') { muted = !muted; $('btn-mute').textContent = muted ? '🔇' : '🔊'; return; }
    if (state === 'play') {
      if (code === 'KeyR') loadLevel(levelIdx);
      else if (code === 'Escape' || code === 'KeyP') { state = 'paused'; $('paused').classList.remove('hidden'); }
      else if (code === 'KeyB') sfx.bark();
      else if (code === 'Slash' || code === 'Minus') sfx.meow();
    } else if (state === 'paused') {
      if (code === 'Escape' || code === 'KeyP' || code === 'Enter' || code === 'Space') { state = 'play'; hideOverlays(); }
      else if (code === 'KeyR') loadLevel(levelIdx);
      else if (code === 'KeyQ') showMenu();
    } else if (state === 'won') {
      if ((code === 'Enter' || code === 'Space') && !$('won').classList.contains('hidden')) {
        if (levelIdx < window.LEVELS.length - 1) loadLevel(levelIdx + 1); else showMenu();
      } else if (code === 'KeyR') loadLevel(levelIdx);
      else if (code === 'Escape') showMenu();
    } else if (state === 'menu') {
      if (code === 'Enter' || code === 'Space') { e && e.preventDefault(); loadLevel(Math.min(progress.unlocked, window.LEVELS.length) - 1); }
    }
  }

  $('btn-next').addEventListener('click', () => loadLevel(Math.min(levelIdx + 1, window.LEVELS.length - 1)));
  $('btn-retry').addEventListener('click', () => loadLevel(levelIdx));
  $('btn-menu').addEventListener('click', showMenu);
  $('btn-resume').addEventListener('click', () => { state = 'play'; hideOverlays(); });
  $('btn-restart').addEventListener('click', () => loadLevel(levelIdx));
  $('btn-quit').addEventListener('click', showMenu);
  $('btn-pause').addEventListener('click', () => { if (state === 'play') { state = 'paused'; $('paused').classList.remove('hidden'); } });
  $('btn-mute').addEventListener('click', () => onKey('KeyM'));
  $('btn-start').addEventListener('click', () => loadLevel(Math.min(progress.unlocked, window.LEVELS.length) - 1));

  // Zum Testen: ?level=3 startet direkt Level 3, ?all schaltet alles frei
  const qs = new URLSearchParams(location.search);
  if (qs.has('all')) { progress.unlocked = window.LEVELS.length; }
  window.pfoetchen = {
    get players() { return players; }, get state() { return state; }, get grid() { return grid; },
    get gates() { return gates; }, get crates() { return crates; }, loadLevel, keys, pressed,
  };
  if (qs.has('level')) loadLevel(Math.max(0, Math.min(window.LEVELS.length - 1, (+qs.get('level') || 1) - 1)));
  else showMenu();
  requestAnimationFrame(frame);
})();
