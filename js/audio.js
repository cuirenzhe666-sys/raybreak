/* Raybreak · 音效（WebAudio 全合成，无任何音频文件） */
(function () {
  'use strict';
  var RB = window.RB || (window.RB = {});

  function Audio2() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.noiseBuf = null;
    this.muted = false;
  }
  Audio2.prototype.init = function () {
    if (this.ctx) { this.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      var comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.18;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      // 噪声缓冲（1.2s 白噪）
      var len = Math.floor(this.ctx.sampleRate * 1.2);
      var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) { this.ctx = null; }
  };
  Audio2.prototype.resume = function () { if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { } } };
  Audio2.prototype.setVolume = function (v) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; };
  Audio2.prototype.mute = function (m) { this.muted = !!m; if (this.master) this.master.gain.value = m ? 0 : this.volume; };

  Audio2.prototype._ok = function () { return this.ctx && this.ctx.state === 'running'; };

  Audio2.prototype._noise = function (dur, opt) {
    if (!this._ok()) return;
    opt = opt || {};
    var c = this.ctx, t = c.currentTime + (opt.delay || 0);
    var src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    if (opt.rate) src.playbackRate.value = opt.rate;
    var f = c.createBiquadFilter(); f.type = opt.type || 'lowpass'; f.frequency.setValueAtTime(opt.f0 || 2000, t);
    if (opt.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, opt.f1), t + dur);
    f.Q.value = opt.q === undefined ? 0.8 : opt.q;
    var g = c.createGain();
    var v = opt.vol === undefined ? 0.5 : opt.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (opt.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  };
  Audio2.prototype._tone = function (type, f0, f1, dur, vol, opt) {
    if (!this._ok()) return;
    opt = opt || {};
    var c = this.ctx, t = c.currentTime + (opt.delay || 0);
    var o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = c.createGain();
    var v = vol === undefined ? 0.3 : vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (opt.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (opt.lp) {
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  };

  /* ---------------- 音效表 ---------------- */
  Audio2.prototype.pistol = function () {
    this._noise(0.16, { type: 'bandpass', f0: 1800, f1: 420, q: 0.7, vol: 0.75 });
    this._noise(0.05, { type: 'highpass', f0: 3200, vol: 0.4 });
    this._tone('triangle', 170, 55, 0.14, 0.6);
    this._tone('sawtooth', 900, 140, 0.05, 0.22, { lp: 2400 });
  };
  Audio2.prototype.shotgun = function () {
    this._noise(0.42, { type: 'lowpass', f0: 4200, f1: 380, q: 0.5, vol: 0.95 });
    this._noise(0.08, { type: 'highpass', f0: 2400, vol: 0.55 });
    this._tone('sine', 120, 38, 0.3, 0.85);
    this._tone('square', 70, 40, 0.2, 0.25, { lp: 300 });
    // 泵动上膛
    var self = this;
    setTimeout(function () { self._noise(0.07, { type: 'bandpass', f0: 1400, q: 2, vol: 0.3 }); }, 330);
    setTimeout(function () { self._noise(0.09, { type: 'bandpass', f0: 900, q: 2, vol: 0.34 }); self._tone('square', 200, 140, 0.05, 0.12, { lp: 900 }); }, 520);
  };
  Audio2.prototype.repeater = function () {
    this._tone('triangle', 520, 210, 0.07, 0.42, { lp: 2600 });
    this._tone('sawtooth', 1500, 500, 0.035, 0.16, { lp: 3600 });
    this._noise(0.06, { type: 'bandpass', f0: 2600, f1: 900, q: 1.6, vol: 0.34 });
  };
  Audio2.prototype.staff = function () {
    this._noise(0.34, { type: 'bandpass', f0: 2400, f1: 520, q: 1.2, vol: 0.6 });
    this._tone('sawtooth', 1240, 180, 0.28, 0.3, { lp: 3000 });
    this._tone('square', 620, 90, 0.18, 0.26, { lp: 1800, delay: 0.02 });
    this._tone('sine', 90, 38, 0.34, 0.5);
    this._noise(0.06, { type: 'highpass', f0: 4200, vol: 0.4 });
  };
  Audio2.prototype.mortar = function () {
    this._noise(0.3, { type: 'lowpass', f0: 1500, f1: 220, q: 0.6, vol: 0.85 });
    this._tone('sine', 150, 46, 0.26, 0.8);
    this._tone('square', 96, 52, 0.16, 0.28, { lp: 420 });
    this._noise(0.08, { type: 'highpass', f0: 2800, vol: 0.32 });
  };
  Audio2.prototype.empty = function () {
    this._tone('square', 1300, 900, 0.04, 0.14, { lp: 3000 });
    this._noise(0.04, { type: 'bandpass', f0: 2400, q: 3, vol: 0.2 });
  };
  Audio2.prototype.switchWeapon = function () {
    this._noise(0.08, { type: 'bandpass', f0: 1100, q: 1.5, vol: 0.3 });
    this._tone('square', 320, 210, 0.06, 0.1, { lp: 1200 });
  };
  Audio2.prototype.hit = function (head) {
    this._noise(0.07, { type: 'bandpass', f0: head ? 1500 : 800, q: 1.2, vol: 0.45 });
    this._tone('square', head ? 520 : 300, 120, 0.07, 0.2, { lp: 1400 });
  };
  Audio2.prototype.wallHit = function () {
    this._noise(0.06, { type: 'bandpass', f0: 2200, f1: 700, q: 1.4, vol: 0.22 });
  };
  Audio2.prototype.enemyDie = function (big) {
    if (big) {
      this._tone('sawtooth', 150, 34, 1.1, 0.55, { lp: 700 });
      this._tone('square', 76, 30, 1.3, 0.4, { lp: 400 });
      this._noise(1.0, { type: 'lowpass', f0: 900, f1: 120, vol: 0.6 });
      this._tone('sine', 60, 24, 1.2, 0.6, { delay: 0.25 });
    } else {
      this._tone('sawtooth', 230, 60, 0.35, 0.3, { lp: 1000 });
      this._noise(0.28, { type: 'lowpass', f0: 1500, f1: 180, vol: 0.42 });
    }
  };
  Audio2.prototype.enemyAlert = function (kind) {
    if (kind === 'boss') {
      this._tone('sawtooth', 88, 48, 0.9, 0.5, { lp: 520 });
      this._tone('sawtooth', 132, 70, 0.8, 0.28, { lp: 760 });
      this._noise(0.7, { type: 'lowpass', f0: 600, f1: 160, vol: 0.4 });
    } else if (kind === 'mage') {
      this._tone('sine', 420, 640, 0.28, 0.16);
      this._tone('sine', 640, 480, 0.25, 0.12, { delay: 0.08 });
    } else {
      this._tone('sawtooth', 180, 120, 0.22, 0.18, { lp: 900 });
      this._tone('sawtooth', 150, 96, 0.26, 0.14, { lp: 800, delay: 0.1 });
    }
  };
  Audio2.prototype.enemySwing = function () { this._noise(0.14, { type: 'bandpass', f0: 600, f1: 1400, q: 1, vol: 0.3 }); };
  Audio2.prototype.fireball = function () {
    this._noise(0.35, { type: 'bandpass', f0: 500, f1: 1600, q: 0.9, vol: 0.35 });
    this._tone('sine', 190, 330, 0.3, 0.2);
  };
  Audio2.prototype.explode = function () {
    this._noise(0.3, { type: 'lowpass', f0: 2000, f1: 200, vol: 0.5 });
    this._tone('sine', 110, 44, 0.28, 0.45);
  };
  Audio2.prototype.hurt = function () {
    this._tone('sawtooth', 190, 70, 0.22, 0.34, { lp: 700 });
    this._noise(0.12, { type: 'lowpass', f0: 900, vol: 0.35 });
  };
  Audio2.prototype.pickup = function (kind) {
    if (kind === 'health') { this._tone('sine', 520, 780, 0.12, 0.22); this._tone('sine', 780, 1040, 0.16, 0.2, { delay: 0.09 }); }
    else if (kind === 'key') { this._tone('triangle', 880, 1320, 0.14, 0.26); this._tone('triangle', 1320, 1760, 0.22, 0.22, { delay: 0.1 }); }
    else if (kind === 'shotgun') { this._tone('triangle', 330, 660, 0.12, 0.25); this._noise(0.1, { type: 'bandpass', f0: 1600, q: 2, vol: 0.25, delay: 0.1 }); }
    else if (kind === 'repeater') { this._tone('triangle', 392, 784, 0.1, 0.24); this._tone('triangle', 587, 1175, 0.14, 0.2, { delay: 0.08 }); this._noise(0.08, { type: 'highpass', f0: 3200, vol: 0.2, delay: 0.05 }); }
    else if (kind === 'staff') { this._tone('sine', 240, 720, 0.22, 0.24); this._tone('sawtooth', 480, 1440, 0.2, 0.14, { lp: 2600, delay: 0.06 }); this._noise(0.16, { type: 'bandpass', f0: 1800, f1: 3600, q: 2, vol: 0.2, delay: 0.05 }); }
    else if (kind === 'mortar') { this._tone('triangle', 262, 524, 0.12, 0.26); this._tone('square', 131, 196, 0.16, 0.14, { lp: 700, delay: 0.05 }); this._noise(0.14, { type: 'lowpass', f0: 900, vol: 0.3, delay: 0.04 }); }
    else { this._noise(0.07, { type: 'bandpass', f0: 1500, q: 2, vol: 0.3 }); this._tone('square', 260, 180, 0.06, 0.14, { lp: 1200 }); }
  };
  Audio2.prototype.doorOpen = function () {
    this._noise(0.55, { type: 'bandpass', f0: 160, f1: 70, q: 2.2, vol: 0.6 });
    this._tone('sawtooth', 64, 46, 0.5, 0.2, { lp: 260 });
    this._noise(0.12, { type: 'bandpass', f0: 700, q: 2, vol: 0.25, delay: 0.42 });
  };
  Audio2.prototype.locked = function () {
    this._noise(0.09, { type: 'bandpass', f0: 1300, q: 3, vol: 0.4 });
    this._tone('square', 150, 120, 0.12, 0.2, { lp: 600 });
    this._noise(0.07, { type: 'bandpass', f0: 900, q: 3, vol: 0.3, delay: 0.12 });
  };
  Audio2.prototype.portal = function () {
    this._tone('sine', 220, 880, 0.6, 0.25);
    this._tone('sine', 330, 1320, 0.6, 0.16, { delay: 0.05 });
    this._noise(0.6, { type: 'bandpass', f0: 600, f1: 2400, q: 2, vol: 0.22 });
  };
  Audio2.prototype.victory = function () {
    var self = this, notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (n, i) { self._tone('triangle', n, n, 0.5, 0.22, { delay: i * 0.13, attack: 0.02 }); });
    self._tone('sine', 196, 196, 1.6, 0.2, { delay: 0.1 });
  };
  Audio2.prototype.death = function () {
    this._tone('sawtooth', 220, 40, 1.2, 0.4, { lp: 600 });
    this._noise(1.1, { type: 'lowpass', f0: 1200, f1: 90, vol: 0.5 });
  };
  Audio2.prototype.step = function (alt) {
    this._noise(0.055, { type: 'lowpass', f0: alt ? 340 : 280, q: 0.7, vol: 0.16 });
  };
  Audio2.prototype.uiClick = function () { this._tone('triangle', 720, 900, 0.05, 0.15); };

  /* 环境低鸣（持续循环，进入游戏时启动） */
  Audio2.prototype.startDrone = function () {
    if (!this._ok() || this.drone) return;
    var c = this.ctx, t = c.currentTime;
    var g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.085, t + 2.5);
    var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 46;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 69.3;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; f.Q.value = 2;
    var lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    var lg = c.createGain(); lg.gain.value = 60;
    lfo.connect(lg); lg.connect(f.frequency);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(); o2.start(); lfo.start();
    this.drone = { g: g, o1: o1, o2: o2, lfo: lfo };
  };
  Audio2.prototype.stopDrone = function () {
    if (!this.drone) return;
    try { this.drone.o1.stop(); this.drone.o2.stop(); this.drone.lfo.stop(); } catch (e) { }
    this.drone = null;
  };

  RB.Audio = Audio2;
  RB.audio = new Audio2();
})();
