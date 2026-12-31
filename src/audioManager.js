// ARERAJ RUNNER — Audio manager
// Owner-supplied references:
//   BGM     : https://youtu.be/PJpA7YoGBlc  (PJpA7YoGBlc)
//   Mahadev : https://youtu.be/QACrHYlxB3A  (QACrHYlxB3A — a 5s "Har Har Mahadev" clip)
//
// Priority per track (no downloading / no ripping of YouTube audio):
//   1. Owner-supplied local file  audio/bgm.mp3  /  audio/mahadev.mp3  (if present)
//   2. Official YouTube IFrame embed of the exact supplied video IDs
//      (streaming playback only — respects the uploader's embed settings)
//   3. Clearly-labelled synthesized placeholder (WebAudio) so the game is never silent.
//
// Volumes are independent, saved in the Guest profile, and applied live.

const YT_BGM = 'PJpA7YoGBlc';
const YT_MAHADEV = 'QACrHYlxB3A';

function probeFile(url, timeoutMs = 1500) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    const t = setTimeout(() => finish(false), timeoutMs);
    fetch(url, { method: 'HEAD' })
      .then(r => { clearTimeout(t); finish(r.ok); })
      .catch(() => { clearTimeout(t); finish(false); });
  });
}

export class AudioManager {
  constructor(profile, onStatus) {
    this.profile = profile;
    this.onStatus = onStatus || (() => {});
    this.backend = { bgm: 'pending', mahadev: 'pending' }; // local | youtube | synth
    this.local = { bgm: false, mahadev: false };
    this._yt = { bgm: null, mahadev: null, ready: false, apiLoaded: false };
    this._localEl = { bgm: null, mahadev: null, school: null };
    this._schoolPlaying = false;
    this._ducked = false;
    this._bgmPlaying = false;
    this._mahadevPlaying = false;
    this._previewTimer = null;
    this._unlockCalled = false;
    this._lazyStarted = false; // probes + YouTube players deferred to first gesture (unlock)
    // synth state
    this._ctx = null; this._bgmGain = null; this._mahGain = null;
    this._synthTimer = null; this._synthStep = 0; this._mahNodes = [];
    this._windGain = null; this._windLevel = 0; // speed-wind bed (created lazily on the shared ctx)
  }

  get bgmVolume() { return this.profile.settings.bgmMuted ? 0 : this.profile.settings.bgmVolume; }
  get mahadevVolume() { return this.profile.settings.mahadevMuted ? 0 : this.profile.settings.mahadevVolume; }

  sourceLabel() {
    const b = this.backend.bgm, m = this.backend.mahadev;
    if (b === 'local' || m === 'local') return 'Owner-supplied local file (audio/*.mp3)';
    if (b === 'youtube' || m === 'youtube') return 'YouTube reference embed — BGM PJpA7YoGBlc · Mahadev QACrHYlxB3A';
    if (b === 'synth' || m === 'synth') return 'PLACEHOLDER synth (add authorized audio/bgm.mp3 + audio/mahadev.mp3 — see README)';
    return 'Audio starting…';
  }
  _emitStatus() { try { this.onStatus(this.sourceLabel()); } catch (e) {} }

  async init() {
    // Intentionally lazy (Android repair): probing local files and creating
    // YouTube players are network/iframe work that bought nothing before the
    // first tap (autoplay is blocked anyway) and stalled weak phones at load.
    // Everything starts on first unlock(); synth covers until then.
    this._emitStatus();
  }
  async _lazyInit() {
    // Probe owner-supplied local files first (fast, times out to embed/synth).
    try {
      const [b, m, sc] = await Promise.all([probeFile('audio/bgm.mp3'), probeFile('audio/mahadev.mp3'), probeFile('audio/school.mp3')]);
      this.local.bgm = !!b; this.local.mahadev = !!m; this.local.school = !!sc;
    } catch (e) {}
    if (this.local.bgm) { this._makeLocalEl('bgm', 'audio/bgm.mp3'); this.backend.bgm = 'local'; }
    if (this.local.mahadev) { this._makeLocalEl('mahadev', 'audio/mahadev.mp3'); this.backend.mahadev = 'local'; }
    if (this.local.school) this._makeLocalEl('school', 'audio/school.mp3', false); // one-shot sting, never loops
    this._applyVolumes();
    this._emitStatus();
    if (this.local.bgm && this._bgmPlaying) { // synth was covering: hand over to the file (no doubles)
      this._stopSynthBgm();
      if (this._localEl.bgm) this._localEl.bgm.play().catch(() => {});
    }
    if (this.backend.bgm !== 'local' || this.backend.mahadev !== 'local') {
      this._initYouTube(); // falls back to synth on any failure
    }
  }

  _makeLocalEl(track, src, loop = true) {
    const a = new Audio();
    a.src = src; a.loop = loop; a.preload = 'auto';
    a.onerror = () => { // file vanished/undecodable → try YouTube, then synth
      this.backend[track] = (this._yt.ready ? 'youtube' : 'synth');
      this._emitStatus();
    };
    this._localEl[track] = a;
  }

  // ---- School appearance sting --------------------------------------------
  // Plays the OWNER-SUPPLIED audio/school.mp3 exactly once at school spawn.
  // There is deliberately NO substitute sound: if the file is missing this is
  // a silent no-op (returns false) rather than faking the referenced clip.
  playSchoolSting() {
    const el = this._localEl.school;
    if (!el || !this.local.school || this._schoolPlaying) return false;
    try {
      el.volume = this.bgmVolume / 100;
      el.currentTime = 0;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
      this._schoolPlaying = true;
      const done = () => { this._schoolPlaying = false; el.removeEventListener('ended', done); };
      el.addEventListener('ended', done);
      return true;
    } catch (e) { return false; }
  }

  // ---- YouTube embed -------------------------------------------------------
  _initYouTube() {
    const needBgm = this.backend.bgm !== 'local';
    const needMah = this.backend.mahadev !== 'local';
    if (!needBgm && !needMah) return;
    const failToSynth = () => {
      if (needBgm && this.backend.bgm !== 'youtube') this.backend.bgm = 'synth';
      if (needMah && this.backend.mahadev !== 'youtube') this.backend.mahadev = 'synth';
      this._emitStatus();
    };
    try {
      if (window.YT && window.YT.Player) { this._createYTPlayers(); return; }
      window.onYouTubeIframeAPIReady = () => this._createYTPlayers();
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = failToSynth;
      document.head.appendChild(tag);
      // If the API never answers (blocked/offline), synth after 4s.
      setTimeout(() => { if (!this._yt.ready) failToSynth(); }, 4000);
    } catch (e) { failToSynth(); }
  }

  _createYTPlayers() {
    if (this._yt.ready) return;
    try {
      const mk = (track, videoId) => {
        if (this.backend[track] === 'local') return null;
        const holder = document.createElement('div');
        holder.style.cssText = 'position:fixed;left:-4px;top:-4px;width:4px;height:4px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
        document.body.appendChild(holder);
        const inner = document.createElement('div');
        holder.appendChild(inner);
        return new window.YT.Player(inner, {
          width: '4', height: '4', videoId,
          playerVars: { autoplay: 0, controls: 0, loop: 1, playlist: videoId, playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: () => {
              this._yt.ready = true;
              if (this.backend[track] !== 'local') this.backend[track] = 'youtube';
              this._applyVolumes(); this._emitStatus();
              // YouTube is now the live backend for this track — stop any synth
              // placeholder that was covering for the slow embed load (no doubles).
              if (track === 'bgm') {
                this._stopSynthBgm();
                if (this._bgmPlaying && this._yt.bgm) { try { this._yt.bgm.playVideo(); } catch (e) {} }
              }
              if (track === 'mahadev' && this._mahadevPlaying && this._yt.mahadev) {
                this._stopSynthMahadev();
                try { this._yt.mahadev.seekTo(0, true); this._yt.mahadev.playVideo(); } catch (e) {}
              }
            },
            onError: () => {
              if (this.backend[track] !== 'local') this.backend[track] = 'synth';
              if (track === 'bgm' && this._bgmPlaying) this._startSynthBgm();
              this._emitStatus();
            },
          },
        });
      };
      this._yt.bgm = mk('bgm', YT_BGM);
      this._yt.mahadev = mk('mahadev', YT_MAHADEV);
    } catch (e) {
      if (this.backend.bgm !== 'local') this.backend.bgm = 'synth';
      if (this.backend.mahadev !== 'local') this.backend.mahadev = 'synth';
      this._emitStatus();
    }
  }

  // ---- User-gesture unlock (browser autoplay policy) -----------------------
  unlock() {
    if (this._unlockCalled) return;
    this._unlockCalled = true;
    this._ensureSynthCtx();
    this._applyVolumes();
    if (!this._lazyStarted) { this._lazyStarted = true; this._lazyInit().catch(() => {}); }
  }
  _ensureSynthCtx() {
    if (this._ctx) { if (this._ctx.state === 'suspended') this._ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._ctx = new AC();
      this._bgmGain = this._ctx.createGain(); this._bgmGain.connect(this._ctx.destination);
      this._mahGain = this._ctx.createGain(); this._mahGain.connect(this._ctx.destination);
      this._applyVolumes();
    } catch (e) {}
  }

  // ---- Volumes -------------------------------------------------------------
  _applyVolumes() {
    const bv = this.bgmVolume, mv = this.mahadevVolume;
    const duckedBv = this._ducked ? bv * 0.15 : bv;
    // local
    if (this._localEl.bgm) this._localEl.bgm.volume = duckedBv / 100;
    if (this._localEl.mahadev) this._localEl.mahadev.volume = mv / 100;
    // youtube (0-100 int)
    try { if (this._yt.bgm && this._yt.bgm.setVolume) this._yt.bgm.setVolume(Math.round(duckedBv)); } catch (e) {}
    try { if (this._yt.mahadev && this._yt.mahadev.setVolume) this._yt.mahadev.setVolume(Math.round(mv)); } catch (e) {}
    // synth
    if (this._bgmGain) this._bgmGain.gain.value = (duckedBv / 100) * 0.35;
    if (this._mahGain) this._mahGain.gain.value = (mv / 100) * 0.5;
    this._applyWind();
  }
  // ---- speed wind (air of the place): looped noise through a bandpass,
  // loudness follows running speed; tied to the BGM volume/mute, silent when paused.
  _ensureWind() {
    if (!this._ctx || this._windGain) return;
    try {
      const len = 2 * this._ctx.sampleRate;
      const buf = this._ctx.createBuffer(1, len, this._ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = (last * 3.2 + w * 0.25) * 0.7; } // pinkish noise
      const src = this._ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = this._ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.45;
      const g = this._ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(this._ctx.destination);
      src.start();
      this._windGain = g;
    } catch (e) {}
  }
  _applyWind() {
    try {
      if (this._windGain && this._ctx) {
        const t = this._bgmPlaying ? this._windLevel * 0.13 * (this.bgmVolume / 100) : 0;
        this._windGain.gain.setTargetAtTime(t, this._ctx.currentTime, 0.3);
      }
    } catch (e) {}
  }
  setWind(level) {
    this._windLevel = Math.max(0, Math.min(1, level || 0));
    this._ensureWind();
    this._applyWind();
  }
  setBgmVolume(v, muted) {
    this.profile.setSetting('bgmVolume', Math.max(0, Math.min(100, Math.round(v))));
    if (muted !== undefined) this.profile.setSetting('bgmMuted', !!muted);
    this._applyVolumes();
  }
  setMahadevVolume(v, muted) {
    this.profile.setSetting('mahadevVolume', Math.max(0, Math.min(100, Math.round(v))));
    if (muted !== undefined) this.profile.setSetting('mahadevMuted', !!muted);
    this._applyVolumes();
  }

  // ---- BGM transport -------------------------------------------------------
  startBGM() {
    this._bgmPlaying = true;
    this.unlock();
    if (this.backend.bgm === 'local' && this._localEl.bgm) { this._localEl.bgm.play().catch(() => {}); return; }
    if (this.backend.bgm === 'youtube' && this._yt.bgm) { try { this._yt.bgm.playVideo(); } catch (e) {} return; }
    if (this.backend.bgm === 'synth' || this.backend.bgm === 'pending') this._startSynthBgm();
  }
  pauseBGM() {
    if (this.backend.bgm === 'local' && this._localEl.bgm) this._localEl.bgm.pause();
    else if (this.backend.bgm === 'youtube' && this._yt.bgm) { try { this._yt.bgm.pauseVideo(); } catch (e) {} }
    this._stopSynthBgm();
  }
  resumeBGM() { if (this._bgmPlaying) this.startBGM(); }
  /** Pause AND mark not-wanted (home/game-over screens stay silent even if a
      player finishes loading late). Next startBGM() re-arms it. */
  stopBGM() {
    this._bgmPlaying = false;
    if (this.backend.bgm === 'local' && this._localEl.bgm) this._localEl.bgm.pause();
    else if (this.backend.bgm === 'youtube' && this._yt.bgm) { try { this._yt.bgm.pauseVideo(); } catch (e) {} }
    this._stopSynthBgm();
  }

  // ---- Mahadev special -----------------------------------------------------
  playMahadev() {
    if (this._mahadevPlaying) return; // never overlap-duplicate
    this._mahadevPlaying = true;
    this._ducked = true; this._applyVolumes();
    this.unlock();
    if (this.backend.mahadev === 'local' && this._localEl.mahadev) {
      const a = this._localEl.mahadev; a.currentTime = 0; a.play().catch(() => {}); return;
    }
    if (this.backend.mahadev === 'youtube' && this._yt.mahadev) {
      try { this._yt.mahadev.seekTo(0, true); this._yt.mahadev.playVideo(); } catch (e) {} return;
    }
    this._startSynthMahadev();
  }
  stopMahadev() {
    this._mahadevPlaying = false;
    if (this._previewTimer) { clearTimeout(this._previewTimer); this._previewTimer = null; }
    this._ducked = false; this._applyVolumes();
    if (this._localEl.mahadev) { this._localEl.mahadev.pause(); }
    if (this._yt.mahadev) { try { this._yt.mahadev.pauseVideo(); } catch (e) {} }
    this._stopSynthMahadev();
  }
  previewMahadev(seconds = 6) {
    if (this._mahadevPlaying) return;
    this.playMahadev();
    if (this._previewTimer) clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => this.stopMahadev(), seconds * 1000);
  }

  // ---- Synthesized placeholder --------------------------------------------
  _startSynthBgm() {
    this._ensureSynthCtx();
    if (!this._ctx || this._synthTimer) return;
    const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25]; // D major pentatonic-ish
    const PATTERN = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 1];
    const beat = () => {
      if (!this._bgmPlaying || !this._ctx) return;
      const t = this._ctx.currentTime;
      const i = this._synthStep % PATTERN.length;
      // pluck melody
      const o = this._ctx.createOscillator(), g = this._ctx.createGain();
      o.type = 'triangle'; o.frequency.value = SCALE[PATTERN[i]];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g); g.connect(this._bgmGain); o.start(t); o.stop(t + 0.42);
      // bass drone every 8 steps
      if (i % 8 === 0) {
        const b = this._ctx.createOscillator(), bg = this._ctx.createGain();
        b.type = 'sine'; b.frequency.value = 146.83;
        bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.35, t + 0.05);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        b.connect(bg); bg.connect(this._bgmGain); b.start(t); b.stop(t + 1.7);
      }
      this._synthStep++;
    };
    beat();
    this._synthTimer = setInterval(beat, 420);
  }
  _stopSynthBgm() { if (this._synthTimer) { clearInterval(this._synthTimer); this._synthTimer = null; } }

  _startSynthMahadev() {
    this._ensureSynthCtx();
    if (!this._ctx) return;
    this._stopSynthMahadev();
    const ctx = this._ctx, t = ctx.currentTime;
    // Om drone: Sa + Pa low sines
    [146.83, 220.0].forEach(f => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.4);
      o.connect(g); g.connect(this._mahGain); o.start(t);
      this._mahNodes.push({ o, g });
    });
    // Temple bells
    const bell = () => {
      if (!this._mahadevPlaying || !this._ctx) return;
      const bt = this._ctx.currentTime;
      [880, 1318, 1760].forEach((f, idx) => {
        const o = this._ctx.createOscillator(), g = this._ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, bt); g.gain.exponentialRampToValueAtTime(0.22 / (idx + 1), bt + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, bt + 2.2);
        o.connect(g); g.connect(this._mahGain); o.start(bt); o.stop(bt + 2.3);
      });
    };
    bell();
    const iv = setInterval(() => { if (this._mahadevPlaying) bell(); else clearInterval(iv); }, 1600);
    this._mahNodes.push({ interval: iv });
  }
  _stopSynthMahadev() {
    this._mahNodes.forEach(n => {
      if (n.interval) clearInterval(n.interval);
      if (n.o) { try { n.o.stop(); } catch (e) {} }
    });
    this._mahNodes = [];
  }
}
