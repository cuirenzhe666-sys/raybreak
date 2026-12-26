/* Raybreak · 游戏核心逻辑（玩家 / 武器 / 敌人 AI / 寻路 / 道具 / 关卡） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  var STRIDE = 24;
  var PLANE_LEN = 0.68;             // 水平 FOV ≈ 68.4°
  var PITCH_MAX = 205;              // 俯仰上限（以 712 高为基准的像素偏移，约 ±16°）
  var PITCH_SENS = 1.35;            // 垂直视角：每鼠标计数 = 1.35 × sens 像素
  var CHAR_CELL = { '#': 1, 'S': 2, 'M': 3, 'I': 4, 'D': 5, 'L': 6, 'X': 7 };
  var CELL_DOOR = 5, CELL_LOCK = 6, CELL_EXIT = 7;

  var ENEMY = {
    knight: { name: '亡灵骑士', hp: 120, speed: 2.02, dmg: 16, range: 1.42, atkCd: 0.8, windup: 0.21, scale: 0.97, radius: 0.3, score: 120, sight: 13, alert: 5.5 },
    mage: { name: '秘法术士', hp: 96, speed: 1.45, dmg: 19, range: 0, atkCd: 1.75, windup: 0.36, scale: 0.98, radius: 0.28, score: 180, sight: 14, alert: 4.5, ranged: true, keep: 7.0, shotSpeed: 4.2 },
    boss: { name: '深渊领主', hp: 1250, speed: 1.55, dmg: 34, range: 1.95, atkCd: 1.0, windup: 0.3, scale: 1.62, radius: 0.46, score: 1500, sight: 20, alert: 30, ranged: true, keep: 3.1, shotSpeed: 4.35, boss: true }
  };

  /* 武器数据表：所有武器逻辑均由字段驱动；slot 对应数字键 1–5 */
  var WEAPON = {
    pistol:   { key: 'pistol',   name: '符文手枪',   slot: 1, chip: '手枪', ammoKey: 'pistolAmmo', maxKey: 'maxPistol',   own: null,          dmg: 34,  rate: 0.30, pellets: 1, spread: 0.012, range: 24, kick: 1.0,  auto: true,  noise: 8,  snd: 'pistol',   light: [1.2, 1.0, 0.72],  ammoName: '手枪弹', get: 0,  box: 10, clear: 10, empty: '手枪没子弹了' },
    shotgun:  { key: 'shotgun',  name: '双管霰弹枪', slot: 2, chip: '霰弹', ammoKey: 'shells',     maxKey: 'maxShells',   own: 'hasShotgun',  dmg: 13,  rate: 0.92, pellets: 9, spread: 0.105, range: 14, kick: 2.6,  auto: false, noise: 11, snd: 'shotgun',  light: [1.2, 1.0, 0.72],  ammoName: '霰弹', get: 8,  box: 3,  clear: 4,  empty: '霰弹用完了' },
    repeater: { key: 'repeater', name: '圣银连弩',   slot: 3, chip: '连弩', ammoKey: 'bolts',      maxKey: 'maxBolts',    own: 'hasRepeater', dmg: 36,  rate: 0.13, pellets: 1, spread: 0.022, range: 22, kick: 0.55, auto: true,  noise: 7,  snd: 'repeater', light: [0.85, 0.95, 1.3], ammoName: '弩箭', get: 24, box: 8,  clear: 8,  empty: '弩箭用完了' },
    staff:    { key: 'staff',    name: '雷戟法杖',   slot: 4, chip: '法杖', ammoKey: 'charges',    maxKey: 'maxCharges',  own: 'hasStaff',    dmg: 125, rate: 1.25, pellets: 1, spread: 0,     range: 30, kick: 1.7,  auto: false, noise: 12, snd: 'staff',    light: [0.55, 0.85, 1.65], ammoName: '充能', get: 6,  box: 1,  clear: 2,  empty: '法杖蓄能已耗尽', pierce: 0.24 },
    mortar:   { key: 'mortar',   name: '龙息榴弹铳', slot: 5, chip: '榴弹', ammoKey: 'grenades',   maxKey: 'maxGrenades', own: 'hasMortar',   dmg: 150, rate: 0.95, pellets: 1, spread: 0,     range: 30, kick: 2.2,  auto: false, noise: 12, snd: 'mortar',   light: [1.55, 0.72, 0.3],  ammoName: '榴弹', get: 4,  box: 1,  clear: 1,  empty: '榴弹用完了', splash: 2.3, splashMin: 0.35, shellSpeed: 10.5 }
  };
  var WEAPON_ORDER = ['pistol', 'shotgun', 'repeater', 'staff', 'mortar'];
  function ownsWeapon(p, key) { var w = WEAPON[key]; return !!w && (!w.own || !!p[w.own]); }
  function hasAmmoFor(p, key) { return ownsWeapon(p, key) && p[WEAPON[key].ammoKey] > 0; }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd() { return Math.random(); }

  function free(cells, x, y, r) {
    var x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) {
      if (cx < 0 || cy < 0 || cx >= STRIDE) return false;
      var c = cells[cy * STRIDE + cx];
      if (c === undefined || c > 0) return false;
    }
    return true;
  }
  function moveEnt(e, dx, dy, r, cells) {
    if (dx !== 0 && free(cells, e.x + dx, e.y, r)) e.x += dx;
    if (dy !== 0 && free(cells, e.x, e.y + dy, r)) e.y += dy;
  }
  /* 单条光线到墙的距离（DDA） */
  function rayWall(cells, px, py, dx, dy, maxD) {
    var mapX = Math.floor(px), mapY = Math.floor(py);
    var dX = dx === 0 ? 1e30 : Math.abs(1 / dx), dY = dy === 0 ? 1e30 : Math.abs(1 / dy);
    var stX, sdX, stY, sdY;
    if (dx < 0) { stX = -1; sdX = (px - mapX) * dX; } else { stX = 1; sdX = (mapX + 1 - px) * dX; }
    if (dy < 0) { stY = -1; sdY = (py - mapY) * dY; } else { stY = 1; sdY = (mapY + 1 - py) * dY; }
    var side = 0, g = 0, c = 1, t = maxD;
    while (g++ < 160) {
      if (sdX < sdY) { sdX += dX; mapX += stX; side = 0; } else { sdY += dY; mapY += stY; side = 1; }
      c = cells[mapY * STRIDE + mapX];
      if (c === undefined) c = 1;
      if (c > 0) break;
    }
    t = side === 0 ? sdX - dX : sdY - dY;
    return t < maxD ? t : maxD;
  }

  /* =============================== Game =============================== */
  function Game(tex, renderer, audio) {
    this.tex = tex;
    this.renderer = renderer;
    this.audio = audio;
    this.state = 'title';          // title | playing | paused | dead | levelclear | victory
    this.levelIdx = 0;
    this.time = 0;                 // 全局动画时间
    this.msg = [];                 // {text, t, kind}
    this.run = null;               // 一局统计
    this.titleLevel = null;
    this.best = null;
    this.onStateChange = null;     // 回调（main.js 用于显示 DOM 界面）
    this.models = (RB.Models && RB.Models.build) ? RB.Models.build() : null;
    this.parseLevel(RB.Levels[0], true);
  }

  /* ---------- 关卡解析 ---------- */
  Game.prototype.parseLevel = function (def, asTitle) {
    var rows = def.map, h = rows.length;
    var cells = new Uint8Array(STRIDE * h);
    var enemies = [], pickups = [], torches = [], exits = [];
    var spawn = { x: 1.5, y: 1.5, yaw: 0 }, self = this;
    for (var y = 0; y < h; y++) {
      var row = rows[y];
      for (var x = 0; x < STRIDE; x++) {
        var ch = row[x] || '#';
        var cc = CHAR_CELL[ch];
        if (cc) { cells[y * STRIDE + x] = cc; if (cc === CELL_EXIT) exits.push({ x: x + 0.5, y: y + 0.5 }); continue; }
        var cx = x + 0.5, cy = y + 0.5, id = enemies.length + 1;
        if (ch === 'P') { spawn = { x: cx, y: cy }; }
        else if (ch === 'g') enemies.push(self.makeEnemy('knight', cx, cy, id));
        else if (ch === 'm') enemies.push(self.makeEnemy('mage', cx, cy, id));
        else if (ch === 'b') enemies.push(self.makeEnemy('boss', cx, cy, id));
        else if (ch === 'h') pickups.push({ kind: 'health', x: cx, y: cy, tex: 'health', scale: 0.36, alive: true });
        else if (ch === 'a') pickups.push({ kind: 'ammo', x: cx, y: cy, tex: 'ammo', scale: 0.38, alive: true });
        else if (ch === 's') pickups.push({ kind: 'shotgun', x: cx, y: cy, tex: 'shotgun', scale: 0.42, alive: true });
        else if (ch === 'r') pickups.push({ kind: 'repeater', x: cx, y: cy, tex: 'repeater', scale: 0.44, alive: true });
        else if (ch === 'w') pickups.push({ kind: 'staff', x: cx, y: cy, tex: 'staff', scale: 0.5, alive: true });
        else if (ch === 'c') pickups.push({ kind: 'mortar', x: cx, y: cy, tex: 'mortar', scale: 0.46, alive: true });
        else if (ch === 'k') pickups.push({ kind: 'key', x: cx, y: cy, tex: 'key', scale: 0.44, alive: true, lift: 0.06 });
        else if (ch === 't') torches.push({ x: cx, y: cy, seed: x * 3.7 + y * 1.3 });
      }
    }
    var lvl = {
      def: def, name: def.name, hint: def.hint || '', rows: rows, h: h, cells: cells,
      enemies: enemies, pickups: pickups, torches: torches, exits: exits, spawn: spawn,
      floorTex: def.floor === 'cobbleDark' ? 'floorDark' : 'floor',
      flow: new Int16Array(STRIDE * h), flowT: -1, ambient: 1
    };
    if (asTitle) { this.titleLevel = lvl; return; }
    this.lvl = lvl;
    return lvl;
  };

  Game.prototype.makeEnemy = function (kind, x, y, id) {
    var d = ENEMY[kind];
    return {
      kind: kind, def: d, x: x, y: y, hp: d.hp, maxHp: d.hp, id: id, alerted: false, state: 'idle',
      atkCd: 0.6 + rnd() * 0.6, windup: -1, hurt: 0, frameT: rnd() * 3, moving: false, dead: false,
      swing: 0, swingT: 0,
      strafe: id % 2 ? 1 : -1, strafeT: 1 + rnd() * 2, volley: 0, atkType: 'volley'
    };
  };

  /* ---------- 开局 / 换关 ---------- */
  Game.prototype.newGame = function () {
    this.run = {
      time: 0, kills: 0, totalKills: 0, shots: 0, hits: 0, score: 0, deaths: 0, levelStart: 0,
      levelKills: 0, levelTime: 0, levelShots: 0, levelHits: 0
    };
    this.player = {
      x: 1.5, y: 1.5, yaw: 0, pitch: 0, hp: 100, maxHp: 100,
      pistolAmmo: 32, maxPistol: 90, shells: 0, maxShells: 30,
      bolts: 0, maxBolts: 72, charges: 0, maxCharges: 18, grenades: 0, maxGrenades: 12,
      hasShotgun: false, hasRepeater: false, hasStaff: false, hasMortar: false, hasKey: false, weapon: 'pistol',
      cooldown: 0, flash: 0, recoil: 0, switchT: 0, pendingWeapon: null,
      hurtFlash: 0, hurtDir: 0, healFlash: 0, bob: 0, bobAmt: 0, kickPitch: 0, stepT: 0
    };
    this.levelIdx = 0;
    this.startLevel(0);
  };

  Game.prototype.startLevel = function (idx) {
    var def = RB.Levels[idx];
    this.levelIdx = idx;
    var lvl = this.parseLevel(def, false);
    var p = this.player;
    p.x = lvl.spawn.x; p.y = lvl.spawn.y; p.yaw = 0; p.pitch = 0; p.hasKey = false;
    p.cooldown = 0; p.flash = 0; p.recoil = 0; p.switchT = 0; p.pendingWeapon = null;
    p.hurtFlash = 0; p.kickPitch = 0;
    this.projectiles = []; this.particles = []; this.msg = []; this.blasts = [];
    this.bossDead = false;
    this.flowT = -1;
    this.prompt = '';
    // 关卡补给
    var run = this.run;
    run.levelStart = run.time; run.levelKills = 0; run.levelTime = 0; run.levelShots = 0; run.levelHits = 0;
    this.totalEnemies = lvl.enemies.length;
    this.titleT = 0;
    this.state = 'playing';
    if (this.onStateChange) this.onStateChange('playing');
  };

  Game.prototype.levelClear = function () {
    this.state = 'levelclear';
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
    if (this.audio) { this.audio.portal(); }
    if (this.onStateChange) this.onStateChange('levelclear');
  };
  Game.prototype.nextLevel = function () {
    if (this.levelIdx + 1 < RB.Levels.length) {
      // 过关补给
      var p = this.player;
      p.pistolAmmo = Math.min(p.maxPistol, p.pistolAmmo + WEAPON.pistol.clear);
      if (p.hasShotgun) p.shells = Math.min(p.maxShells, p.shells + WEAPON.shotgun.clear);
      if (p.hasRepeater) p.bolts = Math.min(p.maxBolts, p.bolts + WEAPON.repeater.clear);
      if (p.hasStaff) p.charges = Math.min(p.maxCharges, p.charges + WEAPON.staff.clear);
      if (p.hasMortar) p.grenades = Math.min(p.maxGrenades, p.grenades + WEAPON.mortar.clear);
      this.startLevel(this.levelIdx + 1);
    } else {
      this.state = 'victory';
      if (this.audio) { this.audio.victory(); this.audio.stopDrone(); }
      if (this.onStateChange) this.onStateChange('victory');
    }
  };
  Game.prototype.pause = function () {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    if (this.onStateChange) this.onStateChange('paused');
  };
  Game.prototype.resume = function () {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    if (this.onStateChange) this.onStateChange('playing');
  };
  Game.prototype.retry = function () {
    if (!this.run) { this.newGame(); return; }
    this.run.deaths++;
    this.player.hp = this.player.maxHp;
    this.startLevel(this.levelIdx);
  };

  /* ---------- 消息 ---------- */
  Game.prototype.say = function (text, kind) {
    this.msg.push({ text: text, t: this.time, kind: kind || 'info' });
    if (this.msg.length > 5) this.msg.shift();
  };

  /* ---------- 寻路：BFS 流场（从玩家位置扩散） ---------- */
  Game.prototype.computeFlow = function () {
    var lvl = this.lvl, cells = lvl.cells, h = lvl.h, flow = lvl.flow;
    flow.fill(-1);
    var p = this.player, sx = Math.floor(p.x), sy = Math.floor(p.y);
    if (sx < 0 || sy < 0 || sx >= STRIDE || sy >= h) return;
    var q = new Int16Array(STRIDE * h), qh = 0, qt = 0;
    var s = sy * STRIDE + sx; flow[s] = 0; q[qt++] = s;
    while (qh < qt) {
      var cur = q[qh++], cx = cur % STRIDE, cy = (cur / STRIDE) | 0, d = flow[cur] + 1;
      if (cx > 0) { var n = cur - 1; if (flow[n] < 0 && cells[n] === 0) { flow[n] = d; q[qt++] = n; } }
      if (cx < STRIDE - 1) { var n2 = cur + 1; if (flow[n2] < 0 && cells[n2] === 0) { flow[n2] = d; q[qt++] = n2; } }
      if (cy > 0) { var n3 = cur - STRIDE; if (flow[n3] < 0 && cells[n3] === 0) { flow[n3] = d; q[qt++] = n3; } }
      if (cy < h - 1) { var n4 = cur + STRIDE; if (flow[n4] < 0 && cells[n4] === 0) { flow[n4] = d; q[qt++] = n4; } }
    }
    lvl.flowT = this.time;
  };
  /* 沿流场取下一步方向 */
  Game.prototype.flowDir = function (x, y) {
    var lvl = this.lvl, flow = lvl.flow, cells = lvl.cells, h = lvl.h;
    var cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 1 || cy < 1 || cx >= STRIDE - 1 || cy >= h - 1) return null;
    var cur = cy * STRIDE + cx, best = flow[cur], bx = -1, by = -1;
    if (cx > 0 && cells[cur - 1] === 0 && flow[cur - 1] >= 0 && flow[cur - 1] < best) { best = flow[cur - 1]; bx = cx - 1; by = cy; }
    if (cx < STRIDE - 1 && cells[cur + 1] === 0 && flow[cur + 1] >= 0 && flow[cur + 1] < best) { best = flow[cur + 1]; bx = cx + 1; by = cy; }
    if (cy > 0 && cells[cur - STRIDE] === 0 && flow[cur - STRIDE] >= 0 && flow[cur - STRIDE] < best) { best = flow[cur - STRIDE]; bx = cx; by = cy - 1; }
    if (cy < h - 1 && cells[cur + STRIDE] === 0 && flow[cur + STRIDE] >= 0 && flow[cur + STRIDE] < best) { best = flow[cur + STRIDE]; bx = cx; by = cy + 1; }
    if (bx < 0) return null;
    var tx = bx + 0.5 - x, ty = by + 0.5 - y, l = Math.sqrt(tx * tx + ty * ty) || 1;
    return { x: tx / l, y: ty / l };
  };

  /* ---------- 主更新 ---------- */
  /* 滚轮循环：在已拥有的武器间切换（可带弹药或空枪都可以切过去） */
  Game.prototype.cycleWeapon = function (dir) {
    var p = this.player;
    if (!p || this.state !== 'playing') return;
    var n = WEAPON_ORDER.length, from = p.pendingWeapon || p.weapon, cur = WEAPON_ORDER.indexOf(from);
    if (cur < 0) cur = 0;
    /* 优先切到还有弹药的已拥有武器；全部打空时退而在已拥有武器间循环 */
    for (var pass = 0; pass < 2; pass++) {
      for (var k = 1; k < n; k++) {
        var key = WEAPON_ORDER[(cur + (dir > 0 ? k : -k) + n * 2) % n];
        if (key === from || !ownsWeapon(p, key)) continue;
        if (pass === 0 && p[WEAPON[key].ammoKey] <= 0) continue;
        p.pendingWeapon = key; p.switchT = 0.28;
        if (this.audio) this.audio.switchWeapon();
        return;
      }
    }
  };

  Game.prototype.update = function (dt, inp) {
    this.time += dt;
    if (this.state !== 'playing') return;
    var p = this.player, lvl = this.lvl, cells = lvl.cells, run = this.run;
    run.time += dt; run.levelTime += dt;
    dt = Math.min(dt, 0.05);

    /* --- 转向 / 俯仰 --- */
    var sens = inp.sens || 1;
    p.yaw += inp.turnX * 0.0024 * sens + inp.turnKey * 2.3 * dt;
    var dp = (inp.turnY || 0) * PITCH_SENS * sens + (inp.turnKeyY || 0) * 150 * dt;
    if (dp !== 0) p.pitch = clamp(p.pitch - dp, -PITCH_MAX, PITCH_MAX);

    /* --- 移动 --- */
    var mvF = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
    var mvS = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var speed = (inp.sprint ? 4.5 : 3.15) * (p.switchT > 0 ? 0.85 : 1);
    var dirX = Math.cos(p.yaw), dirY = Math.sin(p.yaw);
    var mvX = dirX * mvF - dirY * mvS, mvY = dirY * mvF + dirX * mvS;
    var ml = Math.sqrt(mvX * mvX + mvY * mvY);
    if (ml > 1) { mvX /= ml; mvY /= ml; ml = 1; }
    if (ml > 0) {
      moveEnt(p, mvX * speed * dt, mvY * speed * dt, 0.24, cells);
      p.bob += dt * (inp.sprint ? 11.5 : 8.6) * ml;
      p.stepT -= dt;
      if (p.stepT <= 0) { p.stepT = inp.sprint ? 0.3 : 0.42; if (this.audio) this.audio.step((p.stepT * 10 | 0) % 2); }
    }
    p.bobAmt += ((ml > 0 ? 1 : 0) - p.bobAmt) * Math.min(1, dt * 10);

    /* --- 武器计时 --- */
    if (p.cooldown > 0) p.cooldown -= dt;
    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 9);
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 5.5);
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.2);
    if (p.healFlash > 0) p.healFlash = Math.max(0, p.healFlash - dt * 2.2);
    if (p.kickPitch > 0) p.kickPitch = Math.max(0, p.kickPitch - dt * 14);
    if (p.switchT > 0) {
      p.switchT -= dt;
      if (p.switchT <= 0 && p.pendingWeapon) {
        p.weapon = p.pendingWeapon; p.pendingWeapon = null;
        if (this.audio) this.audio.switchWeapon();
      }
    }

    /* --- 切枪 --- */
    if (inp.switchTo && inp.switchTo !== p.weapon && p.switchT <= 0) {
      var swDef = WEAPON[inp.switchTo];
      if (swDef && !ownsWeapon(p, inp.switchTo)) { this.say('还没有' + swDef.name + '——在关卡里找找看', 'warn'); }
      else if (swDef) { p.pendingWeapon = inp.switchTo; p.switchT = 0.28; if (this.audio) this.audio.switchWeapon(); }
    }

    /* --- 开火 --- */
    var curWk = WEAPON[p.weapon];
    if (inp.firePressed || (inp.fireHeld && curWk && curWk.auto)) this.fire(p);

    /* --- 交互 --- */
    this.prompt = this.getPrompt();
    if (inp.interactPressed) this.interact();

    /* --- 流场 --- */
    if (this.time - lvl.flowT > 0.3) this.computeFlow();

    /* --- 敌人 --- */
    this.updateEnemies(dt);
    /* --- 投射物 --- */
    this.updateProjectiles(dt);
    /* --- 粒子 --- */
    this.updateParticles(dt);
    /* --- 拾取 --- */
    this.updatePickups();
  };

  /* ---------- 武器 ---------- */
  Game.prototype.fire = function (p) {
    if (p.cooldown > 0 || p.switchT > 0) return;
    var wk = WEAPON[p.weapon], S = this.tex.sprites;
    if (!wk) return;
    var ammoKey = wk.ammoKey;
    if (p[ammoKey] <= 0) {
      if (this.audio) this.audio.empty();
      p.cooldown = 0.25;
      this.say(wk.empty, 'warn');
      // 自动切换到武器栏顺序里下一把有弹药的已拥有武器
      var ci = WEAPON_ORDER.indexOf(p.weapon);
      for (var sk = 1; sk < WEAPON_ORDER.length; sk++) {
        var nk = WEAPON_ORDER[(ci + sk) % WEAPON_ORDER.length];
        if (nk !== p.weapon && hasAmmoFor(p, nk)) { p.pendingWeapon = nk; p.switchT = 0.28; break; }
      }
      return;
    }
    p[ammoKey]--;
    p.cooldown = wk.rate;
    p.flash = 1; p.recoil = Math.min(1.4, p.recoil + wk.kick);
    p.kickPitch = wk.kick * 1.6;
    this.run.shots++; this.run.levelShots++;
    if (this.audio && this.audio[wk.snd]) this.audio[wk.snd]();
    var lvl = this.lvl, cells = lvl.cells, p2 = this;
    var anyHit = false, killedNow = false;
    var ml = wk.light || [1.2, 1.0, 0.72];
    /* 枪口粒子 */
    for (var m = 0; m < 3; m++) this.spawnParticle(p.x + Math.cos(p.yaw) * 1.25, p.y + Math.sin(p.yaw) * 1.25, 0.45 + (rnd() - 0.5) * 0.08, S.spark, 0.055, 0.08, 0.7, [ml[0] * 1.2, ml[1] * 1.15, ml[2] * 1.1], true);
    /* --- 龙息榴弹铳：发射实体榴弹，由 updateProjectiles 处理碰撞与爆炸 --- */
    if (wk.splash) {
      var gdx = Math.cos(p.yaw), gdy = Math.sin(p.yaw), gsp = wk.shellSpeed || 10.5;
      var gx = p.x + gdx * 0.5, gy = p.y + gdy * 0.5;
      var gcx = Math.floor(gx), gcy = Math.floor(gy);
      if (gcx < 0 || gcy < 0 || gcx >= STRIDE || gcy >= lvl.h || cells[gcy * STRIDE + gcx] > 0) { gx = p.x + gdx * 0.22; gy = p.y + gdy * 0.22; }
      this.projectiles.push({ kind: 'grenade', friendly: true, x: gx, y: gy, vx: gdx * gsp, vy: gdy * gsp, dmg: wk.dmg, splash: wk.splash, splashMin: wk.splashMin, life: wk.range / gsp, r: 0.18 });
      var noiseR = wk.noise || 8, firstAlert = false;
      this.alertNoise(noiseR);
      return;
    }
    /* --- 雷戟法杖：沿射线穿透，命中所有路径上的敌人直到墙体 --- */
    if (wk.pierce) {
      var sdx = Math.cos(p.yaw), sdy = Math.sin(p.yaw);
      var sWall = rayWall(cells, p.x, p.y, sdx, sdy, wk.range);
      var hits = [];
      for (var si = 0; si < lvl.enemies.length; si++) {
        var se = lvl.enemies[si];
        if (se.dead) continue;
        var srx = se.x - p.x, sry = se.y - p.y, st = srx * sdx + sry * sdy;
        if (st <= 0.2 || st >= sWall) continue;
        var sperp = Math.abs(-srx * sdy + sry * sdx);
        if (sperp <= se.def.radius + wk.pierce) hits.push({ e: se, t: st });
      }
      hits.sort(function (a, b) { return a.t - b.t; });
      for (var hi = 0; hi < hits.length; hi++) {
        var he = hits[hi].e, ht = hits[hi].t;
        this.damageEnemy(he, wk.dmg, sdx, sdy, ht);
        anyHit = true;
        if (he.hp <= 0) killedNow = true;
        for (var lp = 0; lp < 5; lp++) this.spawnParticle(p.x + sdx * ht + (rnd() - 0.5) * 0.3, p.y + sdy * ht + (rnd() - 0.5) * 0.3, 0.32 + rnd() * 0.34, S.bolt, 0.085 + rnd() * 0.05, 0.2, 1.6, [0.72, 0.9, 1.5], true);
      }
      /* 沿射线飞散的蓝色电火花 */
      var steps = Math.max(4, Math.min(26, Math.floor(sWall * 2.2)));
      for (var ls = 1; ls <= steps; ls++) {
        var lt = sWall * ls / (steps + 0.6);
        this.particles.push({ x: p.x + sdx * lt + (rnd() - 0.5) * 0.05, y: p.y + sdy * lt + (rnd() - 0.5) * 0.05, z: 0.42 + (rnd() - 0.5) * 0.1, vx: (rnd() - 0.5) * 0.5, vy: (rnd() - 0.5) * 0.5, vz: (rnd() - 0.3) * 0.5, life: 0.14 + rnd() * 0.1, maxLife: 0.24, tex: S.bolt, scale: 0.06 + rnd() * 0.05, tint: [0.62, 0.86, 1.6], grav: 0 });
      }
      if (this.particles.length > 120) this.particles.splice(0, this.particles.length - 120);
      if (sWall < wk.range - 0.01) {
        var shx = p.x + sdx * sWall, shy = p.y + sdy * sWall;
        for (var hs = 0; hs < 4; hs++) this.spawnParticle(shx - sdx * 0.05, shy - sdy * 0.05, 0.42 + (rnd() - 0.5) * 0.3, S.bolt, 0.085, 0.16, 1.4, [0.7, 0.9, 1.55], true);
        if (this.audio) this.audio.wallHit();
      }
      if (anyHit) {
        this.run.hits++; this.run.levelHits++;
        this.hitT = this.time;
        if (!killedNow && this.audio) this.audio.hit(false);
      }
      this.alertNoise(wk.noise || 8);
      return;
    }
    for (var pe = 0; pe < wk.pellets; pe++) {
      var a = p.yaw + (rnd() - 0.5) * 2 * wk.spread;
      var dx = Math.cos(a), dy = Math.sin(a);
      var wallD = rayWall(cells, p.x, p.y, dx, dy, wk.range);
      var bestT = wallD, bestE = null;
      for (var i = 0; i < lvl.enemies.length; i++) {
        var e = lvl.enemies[i];
        if (e.dead) continue;
        var rx = e.x - p.x, ry = e.y - p.y;
        var t = rx * dx + ry * dy;
        if (t <= 0.2 || t >= bestT) continue;
        var perp = Math.abs(-rx * dy + ry * dx);
        var hr = e.def.radius * 1.05;
        if (perp <= hr) { bestT = t; bestE = e; }
      }
      if (bestE) {
        var dmg = wk.dmg;
        if (wk.pellets > 1) dmg *= clamp(1.15 - bestT / wk.range * 0.75, 0.35, 1);
        this.damageEnemy(bestE, dmg, dx, dy, bestT);
        anyHit = true;
        if (bestE.hp <= 0) killedNow = true;
      } else if (wallD < wk.range - 0.01) {
        var hx = p.x + dx * wallD, hy = p.y + dy * wallD;
        this.spawnParticle(hx - dx * 0.05, hy - dy * 0.05, 0.5 + (rnd() - 0.5) * 0.25 + ((this.tex && 0) || 0), S.spark, 0.085, 0.14, 1.2, [1.35, 1.2, 0.95]);
        if (pe === 0 && this.audio) this.audio.wallHit();
      }
    }
    if (anyHit) {
      this.run.hits++; this.run.levelHits++;
      this.hitT = this.time;
      if (!killedNow && this.audio) this.audio.hit(false);
    }
    /* 枪声会惊动附近的敌人，不能再站在门口逐个点杀 */
    this.alertNoise(wk.noise || 8);
  };

  /* 惊动半径内的敌人；只触发一次警示音 */
  Game.prototype.alertNoise = function (noiseR) {
    var p = this.player, lvl = this.lvl, firstAlert = false;
    for (var ni = 0; ni < lvl.enemies.length; ni++) {
      var ne = lvl.enemies[ni];
      if (ne.dead || ne.alerted) continue;
      var ndx = ne.x - p.x, ndy = ne.y - p.y;
      if (ndx * ndx + ndy * ndy <= noiseR * noiseR) {
        ne.alerted = true; ne.state = 'chase';
        if (!firstAlert) { firstAlert = true; if (this.audio) this.audio.enemyAlert(ne.kind); }
      }
    }
  };

  Game.prototype.damageEnemy = function (e, dmg, dx, dy, dist) {
    e.hp -= dmg; e.hurt = 0.14; e.alerted = true; e.state = e.state === 'idle' ? 'chase' : e.state;
    if (e.hp > 0) {
      // 轻微击退
      moveEnt(e, (dx || 0) * dmg * 0.004, (dy || 0) * dmg * 0.004, e.def.radius, this.lvl.cells);
      return;
    }
    e.dead = true;
    var run = this.run;
    run.kills++; run.levelKills++; run.score += e.def.score;
    if (this.audio) this.audio.enemyDie(!!e.def.boss);
    // 死亡粒子
    var S = this.tex.sprites;
    for (var i = 0; i < (e.def.boss ? 14 : 6); i++) this.spawnParticle(e.x, e.y, 0.3 + rnd() * 0.5, S.spark, 0.10 + rnd() * 0.07, 0.3, 1.1, e.def.boss ? [1.6, 0.62, 0.3] : [1.2, 0.5, 0.42]);
    this.say('击败 ' + e.def.name + '  +' + e.def.score, 'good');
    if (e.def.boss) {
      this.bossDead = true;
      this.say('深渊领主倒下了！王座后的传送门已经开启', 'good');
    }
  };

  /* ---------- 交互 ---------- */
  Game.prototype.interactTarget = function () {
    var p = this.player, lvl = this.lvl, cells = lvl.cells;
    var dirX = Math.cos(p.yaw), dirY = Math.sin(p.yaw);
    var probes = [0.45, 0.8, 1.15, 1.45];
    for (var i = 0; i < probes.length; i++) {
      var cx = Math.floor(p.x + dirX * probes[i]), cy = Math.floor(p.y + dirY * probes[i]);
      if (cx < 0 || cy < 0 || cx >= STRIDE || cy >= lvl.h) continue;
      var c = cells[cy * STRIDE + cx];
      if (c === CELL_DOOR || c === CELL_LOCK || c === CELL_EXIT) return { x: cx, y: cy, cell: c };
    }
    return null;
  };
  Game.prototype.getPrompt = function () {
    var t = this.interactTarget();
    if (!t) return '';
    if (t.cell === CELL_DOOR) return '按 E 打开木门';
    if (t.cell === CELL_LOCK) return this.player.hasKey ? '按 E 用黄铜钥匙开锁' : '锁住了——需要黄铜钥匙';
    if (t.cell === CELL_EXIT) {
      if (this.levelIdx === RB.Levels.length - 1 && !this.bossDead) return '深渊领主还活着——传送门被封印';
      return this.levelIdx === RB.Levels.length - 1 ? '按 E 穿过传送门，离开深渊' : '按 E 进入传送门（下一层）';
    }
    return '';
  };
  Game.prototype.interact = function () {
    var t = this.interactTarget();
    if (!t) return;
    var cells = this.lvl.cells, p = this.player;
    if (t.cell === CELL_DOOR) {
      cells[t.y * STRIDE + t.x] = 0;
      if (this.audio) this.audio.doorOpen();
      this.say('木门打开了', 'info');
      this.lvl.flowT = -1;
      this.spawnDoorDust(t.x + 0.5, t.y + 0.5);
    } else if (t.cell === CELL_LOCK) {
      if (p.hasKey) {
        cells[t.y * STRIDE + t.x] = 0;
        if (this.audio) { this.audio.locked(); this.audio.doorOpen(); }
        this.say('钥匙转动，锁门打开了', 'good');
        this.lvl.flowT = -1;
        this.spawnDoorDust(t.x + 0.5, t.y + 0.5);
      } else {
        if (this.audio) this.audio.locked();
        this.say('门被锁住了——钥匙在右侧大厅深处', 'warn');
      }
    } else if (t.cell === CELL_EXIT) {
      if (this.levelIdx === RB.Levels.length - 1 && !this.bossDead) {
        if (this.audio) this.audio.locked();
        this.say('深渊领主还活着——击败它才能解除封印', 'warn');
        return;
      }
      this.levelClear();
    }
  };
  Game.prototype.spawnDoorDust = function (x, y) {
    var S = this.tex.sprites;
    for (var i = 0; i < 8; i++) this.spawnParticle(x + (rnd() - 0.5) * 0.5, y + (rnd() - 0.5) * 0.3, 0.15 + rnd() * 0.7, S.spark, 0.07 + rnd() * 0.05, 0.2, 0.9, [0.9, 0.78, 0.55]);
  };

  /* ---------- 敌人 AI ---------- */
  Game.prototype.updateEnemies = function (dt) {
    var lvl = this.lvl, cells = lvl.cells, p = this.player, list = lvl.enemies;
    var pdx = Math.cos(p.yaw), pdy = Math.sin(p.yaw);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.dead) continue;
      var d = e.def;
      if (e.hurt > 0) e.hurt -= dt;
      if (e.swing > 0) e.swing -= dt;
      if (e.atkCd > 0) e.atkCd -= dt;
      var rx = p.x - e.x, ry = p.y - e.y;
      var dist = Math.sqrt(rx * rx + ry * ry) || 0.0001;
      var nx = rx / dist, ny = ry / dist;
      var los = dist < 22 && rayWall(cells, e.x, e.y, nx, ny, dist + 0.1) >= dist - 0.08;

      /* 警觉判定 */
      if (!e.alerted) {
        if ((los && dist < d.sight) || dist < d.alert) {
          e.alerted = true; e.state = 'chase';
          if (this.audio && (i < 3 || d.boss)) this.audio.enemyAlert(e.kind);
        } else continue;
      }

      var enr = !!d.boss && e.hp < e.maxHp * 0.45;   //  Boss 血量低于 45% 进入狂暴

      /* 攻击前摇 */
      if (e.windup >= 0) {
        e.windup -= dt;
        e.moving = false;
        if (e.windup <= 0) {
          e.windup = -1;
          var meleeBoss = e.kind === 'boss' && e.atkType === 'melee';
          if (d.ranged && !meleeBoss) {
            // 发射火球
            if (e.kind === 'boss') {
              var n = enr ? 7 : 5, spreadB = enr ? 0.72 : 0.5;
              for (var b = 0; b < n; b++) {
                var ang = Math.atan2(ny, nx) + (b - (n - 1) / 2) * (spreadB / (n - 1));
                this.spawnFireball(e.x + Math.cos(ang) * 0.55, e.y + Math.sin(ang) * 0.55, ang, d.shotSpeed, 20);
              }
            } else {
              var ang2 = Math.atan2(ny, nx);
              this.spawnFireball(e.x + Math.cos(ang2) * 0.4, e.y + Math.sin(ang2) * 0.4, ang2, d.shotSpeed, d.dmg);
            }
            if (this.audio) this.audio.fireball();
          } else {
            // 近战命中判定（含 Boss 巨爪）
            if (this.audio) this.audio.enemySwing();
            if (dist < d.range + 0.55 && los) this.hurtPlayer(d.dmg, e);
          }
          e.swingT = d.boss ? (meleeBoss ? 0.4 : 0.46) : (e.kind === 'mage' ? 0.3 : 0.26);
          e.swing = e.swingT;
          e.atkCd = d.atkCd * (enr ? 0.72 : 1) * (0.85 + rnd() * 0.3);
        }
        continue;
      }

      /* 攻击触发 */
      if (d.boss) {
        if (los && dist < d.range && e.atkCd <= 0) { e.atkType = 'melee'; e.windup = d.windup * 0.8; e.frameT = 0; continue; }
        if (los && dist < 15 && dist >= 1.6 && e.atkCd <= 0) { e.atkType = 'volley'; e.windup = d.windup; e.frameT = 0; continue; }
      } else if (d.ranged) {
        var wantShoot = los && dist < 12.5 && e.atkCd <= 0;
        if (wantShoot && dist > 1.6) { e.atkType = 'volley'; e.windup = d.windup; e.frameT = 0; continue; }
      } else {
        if (los && dist < d.range && e.atkCd <= 0) { e.atkType = 'melee'; e.windup = d.windup; e.frameT = 0; continue; }
      }

      /* 移动 */
      var mvx = 0, mvy = 0;
      e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = 1.2 + rnd() * 2.2; e.strafe = -e.strafe; }
      if (d.ranged) {
        if (los) {
          if (dist < d.keep * 0.82) { mvx = -nx; mvy = -ny; }
          else if (dist > d.keep * 1.25) { mvx = nx; mvy = ny; }
          else { mvx = -ny * e.strafe * 0.8; mvy = nx * e.strafe * 0.8; }
        } else {
          var fd0 = this.flowDir(e.x, e.y);
          if (fd0) { mvx = fd0.x; mvy = fd0.y; }
          else if (dist > 1.5) { mvx = nx; mvy = ny; }
        }
      } else {
        if (los && dist < 7) { mvx = nx; mvy = ny; }
        else {
          var fd = this.flowDir(e.x, e.y);
          if (fd) { mvx = fd.x; mvy = fd.y; }
          else if (dist > 1.1) { mvx = nx; mvy = ny; }
        }
        // 太近就不再挤玩家
        if (dist < 0.85) { mvx *= 0.2; mvy *= 0.2; }
      }
      /* 与其他敌人分离 */
      for (var j = 0; j < list.length; j++) {
        if (j === i || list[j].dead) continue;
        var o = list[j];
        var ox = e.x - o.x, oy = e.y - o.y, od = Math.sqrt(ox * ox + oy * oy) || 0.001;
        var minD = d.radius + o.def.radius + 0.1;
        if (od < minD) { mvx += (ox / od) * (minD - od) * 3.5; mvy += (oy / od) * (minD - od) * 3.5; }
      }
      var ml = Math.sqrt(mvx * mvx + mvy * mvy);
      if (ml > 0.01) {
        if (ml > 1) { mvx /= ml; mvy /= ml; }
        var sp = d.speed * (enr ? 1.15 : 1) * dt * (e.atkCd > 0 && !d.ranged ? 0.75 : 1);
        var oldX = e.x, oldY = e.y;
        // 不要走进玩家身体
        var ddx = p.x - e.x, ddy = p.y - e.y, dd = Math.sqrt(ddx * ddx + ddy * ddy) || 0.001;
        if (dd < d.radius + 0.35 && (mvx * ddx + mvy * ddy) > 0) { mvx = 0; mvy = 0; }
        moveEnt(e, mvx * sp, mvy * sp, d.radius, cells);
        var movedD = Math.abs(e.x - oldX) + Math.abs(e.y - oldY);
        e.moving = movedD > sp * 0.25;
        if (e.moving) e.frameT += dt;
      } else e.moving = false;
    }
  };
  /* ---------- 敌人姿态：把关节模型摆成奔走 / 前摇 / 挥砍 姿态，输出世界网格列表 ---------- */
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  Game.prototype.poseEnemy = function (e, time, out) {
    var MM = this.models; if (!MM) return;
    var p = this.player, d = e.def;
    var yaw = RB.Models.yawTo(p.x - e.x, p.y - e.y);
    var cyw = Math.cos(yaw), syw = Math.sin(yaw);
    var tint = e.hurt > 0.02 ? [1.55, 0.72, 0.62] : null;
    var mv = e.moving ? 1 : 0;
    var ph = e.frameT * 9.4 + e.id * 1.7;
    var idle = Math.sin(time * 1.6 + e.id * 1.3);
    /* 攻击动作：前摇抬升 → 挥出 → 收势 */
    var wu = e.windup >= 0 ? easeOut(1 - Math.max(0, e.windup) / d.windup) : 0;
    var swT = e.swingT || 0.28, sw = e.swing > 0 ? 1 - Math.max(0, e.swing) / swT : 0;
    var hasSwing = e.swing > 0;
    function armPitch(idleP, upP, hitP) {
      if (wu > 0) return idleP + (upP - idleP) * wu;
      if (hasSwing) {
        if (sw < 0.32) return upP + (hitP - upP) * easeOut(sw / 0.32);
        return hitP + (idleP - hitP) * ((sw - 0.32) / 0.68);
      }
      return idleP;
    }

    if (e.kind === 'knight') {
      var S = 1.0, K = MM.knight;
      var ls = Math.sin(ph) * 0.5 * mv;
      out.push({ model: K.body, x: e.x, y: e.y, z: mv * Math.abs(Math.sin(ph)) * 0.02, yaw: yaw, scale: S, tint: tint });
      out.push({ model: K.leg, x: e.x + 0.085 * cyw, y: e.y + 0.085 * syw, z: 0.47, yaw: yaw, pitch: ls, scale: S, tint: tint });
      out.push({ model: K.leg, x: e.x - 0.085 * cyw, y: e.y - 0.085 * syw, z: 0.47, yaw: yaw, pitch: -ls, scale: S, tint: tint });
      var ap = armPitch(0.16 + idle * 0.05 - Math.sin(ph) * 0.14 * mv, 1.12, -0.42);
      out.push({ model: K.armSword, x: e.x + 0.215 * S * cyw, y: e.y + 0.215 * S * syw, z: 0.755 * S, yaw: yaw, pitch: ap, scale: S, tint: tint });
      out.push({ model: K.armShield, x: e.x - 0.215 * S * cyw, y: e.y - 0.215 * S * syw, z: 0.755 * S, yaw: yaw, pitch: 0.46 + idle * 0.03 + Math.sin(ph) * 0.06 * mv, scale: S, tint: tint });
    } else if (e.kind === 'mage') {
      var M = MM.mage, SM = 1.0, shX = 0.175 * SM, shZ = 0.72 * SM;
      var ms = Math.sin(ph) * 0.36 * mv;
      var bobM = mv * Math.abs(Math.sin(ph)) * 0.026 + Math.sin(time * 2.1 + e.id) * 0.008;
      out.push({ model: M.body, x: e.x, y: e.y, z: bobM, yaw: yaw, scale: SM, tint: tint });
      out.push({ model: M.leg, x: e.x + 0.075 * cyw, y: e.y + 0.075 * syw, z: 0.34 + bobM, yaw: yaw, pitch: ms, scale: SM, tint: tint });
      out.push({ model: M.leg, x: e.x - 0.075 * cyw, y: e.y - 0.075 * syw, z: 0.34 + bobM, yaw: yaw, pitch: -ms, scale: SM, tint: tint });
      var asp = armPitch(0.1 + idle * 0.04 - Math.sin(ph) * 0.05 * mv, 0.8, -0.72);
      out.push({ model: M.armStaff, x: e.x + shX * cyw, y: e.y + shX * syw, z: shZ + bobM, yaw: yaw, pitch: asp, scale: SM, tint: tint });
      out.push({ model: M.armIdle, x: e.x - shX * cyw, y: e.y - shX * syw, z: shZ + bobM, yaw: yaw, pitch: 0.12 + idle * 0.04 + Math.sin(ph) * 0.22 * mv, scale: SM, tint: tint });
    } else {
      var B = MM.boss, SB = 0.84, bx = 0.5 * SB, bz = 1.18 * SB;
      var bobB = mv * Math.abs(Math.sin(ph * 0.5)) * 0.03 + Math.sin(time * 1.3) * 0.012;
      out.push({ model: B.body, x: e.x, y: e.y, z: bobB, yaw: yaw, scale: SB, tint: tint });
      var asp2 = armPitch(0.25 + idle * 0.06 + Math.sin(time * 0.9) * 0.05, 1.08, -0.32);
      out.push({ model: B.armSword, x: e.x + bx * cyw, y: e.y + bx * syw, z: bz + bobB, yaw: yaw, pitch: asp2, scale: SB, tint: tint });
      /* 巨爪：平时前探，前摇时收拢蓄力，出手时向前扑抓 */
      var cl = armPitch(0.5 + idle * 0.05, 0.05, 1.2);
      out.push({ model: B.armClaw, x: e.x - bx * cyw, y: e.y - bx * syw, z: bz + bobB, yaw: yaw, pitch: cl, scale: SB, tint: tint });
    }
  };

  Game.prototype.spawnFireball = function (x, y, ang, speed, dmg) {
    this.projectiles.push({ x: x, y: y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, dmg: dmg, life: 5.5, r: 0.2 });
  };
  /* 范围爆炸：对半径内所有敌人按距离线性衰减伤害（最多 1×，边缘 splashMin×），无自伤 */
  Game.prototype.explode = function (x, y, radius, dmg, minMul) {
    var lvl = this.lvl, S = this.tex.sprites, anyHit = false, killedNow = false;
    for (var i = 0; i < lvl.enemies.length; i++) {
      var e = lvl.enemies[i];
      if (e.dead) continue;
      var dx = e.x - x, dy = e.y - y, d = Math.sqrt(dx * dx + dy * dy);
      var reach = radius + e.def.radius;
      if (d > reach) continue;
      var f = clamp(1 - (1 - minMul) * (d / reach), minMul, 1);
      this.damageEnemy(e, dmg * f, d > 0.001 ? dx / d : 0, d > 0.001 ? dy / d : 0, d);
      anyHit = true;
      if (e.hp <= 0) killedNow = true;
    }
    /* 火光与烟尘粒子 */
    for (var j = 0; j < 18; j++) {
      var a = rnd() * Math.PI * 2, sp = 0.5 + rnd() * 2.6;
      this.particles.push({ x: x + Math.cos(a) * rnd() * 0.3, y: y + Math.sin(a) * rnd() * 0.3, z: 0.18 + rnd() * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 0.3 + rnd() * 1.7, life: 0.26 + rnd() * 0.28, maxLife: 0.54, tex: j % 2 ? S.fireball : S.spark, scale: 0.075 + rnd() * 0.08, tint: j % 3 === 0 ? [1.6, 1.25, 0.62] : [1.6, 0.72, 0.3], grav: 2.0 });
    }
    if (this.particles.length > 140) this.particles.splice(0, this.particles.length - 140);
    this.blasts.push({ x: x, y: y, life: 0.3, max: 0.3, radius: radius });
    if (this.audio) this.audio.explode();
    if (anyHit) {
      this.run.hits++; this.run.levelHits++; this.hitT = this.time;
      if (!killedNow && this.audio) this.audio.hit(false);
    }
    return anyHit;
  };
  Game.prototype.updateProjectiles = function (dt) {
    var ps = this.projectiles, p = this.player, cells = this.lvl.cells;
    if (this.blasts) {
      for (var bi = this.blasts.length - 1; bi >= 0; bi--) {
        this.blasts[bi].life -= dt;
        if (this.blasts[bi].life <= 0) this.blasts.splice(bi, 1);
      }
    }
    for (var i = ps.length - 1; i >= 0; i--) {
      var f = ps[i];
      f.life -= dt;
      var nx = f.x + f.vx * dt, ny = f.y + f.vy * dt;
      var cx = Math.floor(nx), cy = Math.floor(ny);
      var hitWall = cx < 0 || cy < 0 || cx >= STRIDE || cy >= this.lvl.h || cells[cy * STRIDE + cx] > 0;
      /* --- 己方榴弹：撞墙 / 贴近敌人 / 到达射程即爆炸 --- */
      if (f.friendly) {
        var hitE = false;
        for (var ei = 0; ei < this.lvl.enemies.length; ei++) {
          var en = this.lvl.enemies[ei];
          if (en.dead) continue;
          var sgx = nx - f.x, sgy = ny - f.y, sl2 = sgx * sgx + sgy * sgy;
          var tt = sl2 > 0 ? clamp(((en.x - f.x) * sgx + (en.y - f.y) * sgy) / sl2, 0, 1) : 0;
          var qx = f.x + sgx * tt - en.x, qy = f.y + sgy * tt - en.y;
          if (Math.sqrt(qx * qx + qy * qy) <= en.def.radius + 0.32) { hitE = true; break; }
        }
        if (hitWall || hitE || f.life <= 0) {
          var bx = nx, by = ny;
          if (hitWall) {
            var lo = 0, hi = 1;
            for (var bi2 = 0; bi2 < 5; bi2++) {
              var mid = (lo + hi) * 0.5, mx = f.x + (nx - f.x) * mid, my = f.y + (ny - f.y) * mid;
              var mcx = Math.floor(mx), mcy = Math.floor(my);
              if (mcx < 0 || mcy < 0 || mcx >= STRIDE || mcy >= this.lvl.h || cells[mcy * STRIDE + mcx] > 0) hi = mid; else lo = mid;
            }
            bx = f.x + (nx - f.x) * lo; by = f.y + (ny - f.y) * lo;
          }
          this.explode(bx, by, f.splash || 2.3, f.dmg, f.splashMin || 0.35);
          ps.splice(i, 1);
          continue;
        }
        f.x = nx; f.y = ny;
        if (rnd() < dt * 46) this.spawnParticle(f.x, f.y, 0.32, this.tex.sprites.fireball, 0.06, 0.22, 0.35, [1.35, 0.6, 0.26], true);
        continue;
      }
      var hitPlayer = false;
      if (!hitWall) {
        var dx = nx - p.x, dy = ny - p.y;
        if (dx * dx + dy * dy < 0.42 * 0.42) hitPlayer = true;
      }
      if (hitWall || hitPlayer || f.life <= 0) {
        this.spawnFireBurst(hitWall ? f.x : nx, hitWall ? f.y : ny);
        if (this.audio) this.audio.explode();
        if (hitPlayer) this.hurtPlayer(f.dmg, f);
        ps.splice(i, 1);
        continue;
      }
      f.x = nx; f.y = ny;
      if (rnd() < dt * 30) this.spawnParticle(f.x, f.y, 0.34, this.tex.sprites.fireball, 0.075, 0.22, 0.5, [1, 0.58, 0.28], true);
    }
  };
  Game.prototype.spawnFireBurst = function (x, y) {
    var S = this.tex.sprites;
    for (var i = 0; i < 6; i++) this.spawnParticle(x, y, 0.3 + rnd() * 0.2, S.spark, 0.10 + rnd() * 0.06, 0.24, 0.8, [1.5, 0.72, 0.3]);
  };

  /* ---------- 粒子 ---------- */
  Game.prototype.spawnParticle = function (x, y, z, tex, scale, life, speed, tint, noGrav) {
    var a = rnd() * Math.PI * 2;
    this.particles.push({
      x: x, y: y, z: z, vx: Math.cos(a) * speed * rnd(), vy: Math.sin(a) * speed * rnd(), vz: (rnd() * 0.9 + 0.2) * speed * (noGrav ? 0.2 : 1.2),
      life: life, maxLife: life, tex: tex, scale: scale, tint: tint || null, grav: noGrav ? 0 : 4.5
    });
    if (this.particles.length > 90) this.particles.shift();
  };
  Game.prototype.updateParticles = function (dt) {
    var ps = this.particles;
    for (var i = ps.length - 1; i >= 0; i--) {
      var q = ps[i];
      q.life -= dt;
      if (q.life <= 0) { ps.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vz -= q.grav * dt;
      if (q.z < 0.04) { q.z = 0.04; q.vz = 0; q.vx *= 0.6; q.vy *= 0.6; }
    }
  };

  /* ---------- 拾取物 ---------- */
  Game.prototype.updatePickups = function () {
    var p = this.player, list = this.lvl.pickups;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it.alive) continue;
      var dx = it.x - p.x, dy = it.y - p.y;
      if (dx * dx + dy * dy > 0.55 * 0.55) continue;
      if (it.kind === 'health') {
        if (p.hp >= p.maxHp) continue;
        p.hp = Math.min(p.maxHp, p.hp + 20); p.healFlash = 1;
        this.say('治疗药水  +20 生命', 'good');
      } else if (it.kind === 'ammo') {
        var canTake = false, ai, aw;
        for (ai = 0; ai < WEAPON_ORDER.length; ai++) {
          aw = WEAPON[WEAPON_ORDER[ai]];
          if (aw.box > 0 && ownsWeapon(p, aw.key) && p[aw.ammoKey] < p[aw.maxKey]) { canTake = true; break; }
        }
        if (!canTake) continue;
        var parts = [];
        for (ai = 0; ai < WEAPON_ORDER.length; ai++) {
          aw = WEAPON[WEAPON_ORDER[ai]];
          if (!(aw.box > 0 && ownsWeapon(p, aw.key))) continue;
          p[aw.ammoKey] = Math.min(p[aw.maxKey], p[aw.ammoKey] + aw.box);
          parts.push('+' + aw.box + ' ' + aw.ammoName);
        }
        this.say('弹药箱  ' + parts.join('  '), 'good');
      } else if (it.kind === 'shotgun') {
        p.hasShotgun = true; p.shells = Math.min(p.maxShells, p.shells + WEAPON.shotgun.get);
        this.say('获得 双管霰弹枪（按 2 切换，也可滚轮切换）', 'good');
      } else if (it.kind === 'repeater') {
        p.hasRepeater = true; p.bolts = Math.min(p.maxBolts, p.bolts + WEAPON.repeater.get);
        this.say('获得 圣银连弩（按 3 切换，也可滚轮切换）', 'good');
      } else if (it.kind === 'staff') {
        p.hasStaff = true; p.charges = Math.min(p.maxCharges, p.charges + WEAPON.staff.get);
        this.say('获得 雷戟法杖（按 4 切换，也可滚轮切换）', 'good');
      } else if (it.kind === 'mortar') {
        p.hasMortar = true; p.grenades = Math.min(p.maxGrenades, p.grenades + WEAPON.mortar.get);
        this.say('获得 龙息榴弹铳（按 5 切换，也可滚轮切换）', 'good');
      } else if (it.kind === 'key') {
        p.hasKey = true;
        this.say('获得 黄铜钥匙——去打开锁门', 'good');
      }
      it.alive = false;
      if (this.audio) this.audio.pickup(it.kind);
    }
  };

  /* ---------- 玩家受伤 / 死亡 ---------- */
  Game.prototype.hurtPlayer = function (dmg, src) {
    var p = this.player;
    if (this.state !== 'playing') return;
    p.hp -= dmg; p.hurtFlash = Math.min(1.6, p.hurtFlash + 0.9);
    if (src) {
      var ang = Math.atan2(src.y - p.y, src.x - p.x) - p.yaw;
      p.hurtDir = Math.atan2(Math.sin(ang), Math.cos(ang));
    }
    if (this.audio) this.audio.hurt();
    if (p.hp <= 0) {
      p.hp = 0;
      this.state = 'dead';
      if (this.audio) { this.audio.death(); this.audio.stopDrone(); }
      if (this.run.score > (this.best ? this.best.score : 0)) { /* 记录由 main 处理 */ }
      if (this.onStateChange) this.onStateChange('dead');
    }
  };

  /* ---------- 构建渲染视图 ---------- */
  Game.prototype.buildView = function (lvl, cam) {
    var T = this.tex, S = T.sprites, p = this.player;
    var dirX = Math.cos(cam.yaw), dirY = Math.sin(cam.yaw);
    var planeX = -dirY * PLANE_LEN, planeY = dirX * PLANE_LEN;
    var time = this.time;
    var lights = [], sprites = [], meshes = [];
    var MM = this.models;

    /* 火把 */
    var maxL = 8;
    for (var i = 0; i < lvl.torches.length; i++) {
      var t = lvl.torches[i];
      var fl = 0.78 + 0.3 * Math.sin(time * 11 + t.seed * 2.1) * 0.5 + 0.22 * Math.sin(time * 23.3 + t.seed) * 0.5 + 0.12 * Math.sin(time * 5.1 + t.seed * 0.7);
      lights.push({ x: t.x, y: t.y, z: 0.64, r: 1.55, g: 0.86, b: 0.46, i: 1.75 * fl, k: 0.52, d2: (t.x - cam.x) * (t.x - cam.x) + (t.y - cam.y) * (t.y - cam.y) });
      if (sprites.length < 60) sprites.push({ x: t.x, y: t.y, tex: S.torch, scale: 0.56, lift: 0.42, glow: 1.3 * fl, flicker: true });
    }
    /* 传送门冷光 */
    for (var ex = 0; ex < lvl.exits.length; ex++) {
      var q = lvl.exits[ex];
      var sealed = (this.levelIdx === RB.Levels.length - 1 && !this.bossDead && !cam.title);
      if (sealed) continue;
      lights.push({ x: q.x, y: q.y, z: 0.5, r: 0.4, g: 0.85, b: 1.65, i: 1.35 + 0.22 * Math.sin(time * 4.3 + ex), k: 0.75, d2: (q.x - cam.x) * (q.x - cam.x) + (q.y - cam.y) * (q.y - cam.y) });
    }
    if (!cam.title) {
      /* 枪口闪光 */
      if (p.flash > 0.02) {
        var fxp = cam.x + dirX * 0.55, fyp = cam.y + dirY * 0.55;
        var wlight = (WEAPON[p.pendingWeapon || p.weapon] || WEAPON.pistol).light;
        lights.push({ x: fxp, y: fyp, z: 0.5, r: wlight[0], g: wlight[1], b: wlight[2], i: p.flash * 2.0, k: 0.7, d2: -1 });
      }
      /* 火球 / 榴弹 */
      for (var fi = 0; fi < this.projectiles.length; fi++) {
        var fb = this.projectiles[fi];
        if (fb.friendly) {
          lights.push({ x: fb.x, y: fb.y, z: 0.34, r: 1.9, g: 0.82, b: 0.36, i: 2.0, k: 1.0, d2: (fb.x - cam.x) * (fb.x - cam.x) + (fb.y - cam.y) * (fb.y - cam.y) });
          sprites.push({ x: fb.x, y: fb.y, tex: S.fireball, scale: 0.52, lift: 0.3, glow: 1.9, tint: [1.0, 0.72, 0.42] });
        } else {
          lights.push({ x: fb.x, y: fb.y, z: 0.3, r: 1.7, g: 0.75, b: 0.3, i: 1.7, k: 1.0, d2: (fb.x - cam.x) * (fb.x - cam.x) + (fb.y - cam.y) * (fb.y - cam.y) });
          sprites.push({ x: fb.x, y: fb.y, tex: S.fireball, scale: 0.6, lift: 0.28, glow: 1.7 });
        }
      }
      /* 榴弹爆炸的瞬时火光球 */
      if (this.blasts) {
        for (var bl = 0; bl < this.blasts.length; bl++) {
          var ba = this.blasts[bl], bk = clamp(ba.life / ba.max, 0, 1), bg = 1 - bk;
          lights.push({ x: ba.x, y: ba.y, z: 0.36, r: 2.0, g: 1.0, b: 0.5, i: bk * 3.2, k: 1.0, d2: (ba.x - cam.x) * (ba.x - cam.x) + (ba.y - cam.y) * (ba.y - cam.y) });
          sprites.push({ x: ba.x, y: ba.y, tex: S.fireball, scale: 0.8 + bg * 0.85, lift: 0.04 + bg * 0.5, glow: 2.4 * bk + 0.3, tint: [1.6, 0.9, 0.45], fog: false });
        }
      }
    }
    lights.sort(function (a, b) { return a.d2 - b.d2; });
    if (lights.length > maxL) lights.length = maxL;

    if (!cam.title) {
      /* 敌人：三维关节模型 */
      if (MM) {
        for (var ei = 0; ei < lvl.enemies.length; ei++) {
          var e = lvl.enemies[ei];
          if (e.dead) continue;
          this.poseEnemy(e, time, meshes);
        }
        /* 拾取物：真正的三维道具，缓慢旋转并悬浮 */
        for (var pi = 0; pi < lvl.pickups.length; pi++) {
          var it = lvl.pickups[pi];
          if (!it.alive) continue;
          var ph = pi * 1.9;
          var by = 0.028 + 0.026 * Math.sin(time * 2.3 + ph);
          if (it.kind === 'health') meshes.push({ model: MM.potion, x: it.x, y: it.y, z: by, yaw: time * 1.1 + ph, scale: 1.0, glow: 1.1 });
          else if (it.kind === 'ammo') meshes.push({ model: MM.ammo, x: it.x, y: it.y, z: by, yaw: time * 0.8 + ph, scale: 1.0 });
          else if (it.kind === 'shotgun') meshes.push({ model: MM.shotgun, x: it.x, y: it.y, z: 0.19 + by, yaw: time * 0.55 + 0.7, scale: 1.06, glow: 1.05 });
          else if (it.kind === 'repeater') meshes.push({ model: MM.repeater, x: it.x, y: it.y, z: 0.19 + by, yaw: time * 0.55 + 0.7, scale: 1.06, glow: 1.05 });
          else if (it.kind === 'mortar') meshes.push({ model: MM.mortar, x: it.x, y: it.y, z: 0.19 + by, yaw: time * 0.55 + 0.7, scale: 1.08, glow: 1.05 });
          else if (it.kind === 'staff') meshes.push({ model: MM.staff, x: it.x, y: it.y, z: 0.03 + by * 0.5, yaw: time * 0.8 + ph, scale: 1.0, glow: 1.16 });
          else if (it.kind === 'key') meshes.push({ model: MM.key, x: it.x, y: it.y, z: 0.225 + by, yaw: time * 1.5 + ph, pitch: -1.02, scale: 1.05, glow: 1.22 });
        }
      }
      /* 粒子 */
      for (var qi = 0; qi < this.particles.length; qi++) {
        var pt = this.particles[qi];
        var k = pt.life / pt.maxLife;
        sprites.push({ x: pt.x, y: pt.y, tex: pt.tex, scale: pt.scale * (0.5 + 0.6 * k), lift: pt.z, tint: pt.tint, glow: 1.4, fog: false });
      }
    }
    return {
      px: cam.x, py: cam.y, dirX: dirX, dirY: dirY, planeX: planeX, planeY: planeY,
      cells: lvl.cells, stride: STRIDE, wallTex: T.walls,
      floorTex: T[lvl.floorTex], ceilTex: T.ceil,
      ambient: (lvl.ambient || 1) * (0.98 + 0.03 * Math.sin(time * 2.7)),
      flash: cam.title ? 0 : p.flash * 0.85,
      time: time, pitch: cam.pitch || 0, lights: lights, sprites: sprites, meshes: meshes, eyeH: 0.5
    };
  };

  Game.prototype.render = function () {
    var p = this.player;
    var hs = this.renderer.h / 712;
    var pitch = ((p.pitch || 0) + p.kickPitch + Math.sin(p.bob * 2) * 1.3 * p.bobAmt) * hs;
    var v = this.buildView(this.lvl, { x: p.x, y: p.y, yaw: p.yaw, pitch: pitch });
    this.renderer.render(v);
  };

  /* 标题界面：在第一层里缓慢环视 */
  Game.prototype.renderTitle = function () {
    var lvl = this.titleLevel;
    if (!lvl) return;
    var sp = lvl.spawn;
    var yaw = 0.42 * Math.sin(this.time * 0.16) + 0.1;
    var v = this.buildView(lvl, { x: sp.x, y: sp.y, yaw: yaw, pitch: 0, title: true });
    this.renderer.render(v);
  };

  RB.Game = Game;
  RB.ENEMY = ENEMY;
  RB.WEAPON = WEAPON;
  RB.WEAPON_ORDER = WEAPON_ORDER;
  RB.ownsWeapon = ownsWeapon;
  RB.hasAmmoFor = hasAmmoFor;
})();
