'use strict';
(() => {
  // ---------- sabitler ----------
  const W = 540, H = 960;
  const PLAY_TOP = 130, PLAY_BOTTOM = 805;
  const NW = 3;                         // silah sayısı: −, +, ÷
  const CARD_Y = 832, CARD_H = 108, CARD_W = 150, CARD_GAP = 14;
  const CARD_X0 = (W - (NW * CARD_W + (NW - 1) * CARD_GAP)) / 2;
  const PX = 455, PY = 560;             // açılış animasyonundaki çöp adamın yeri
  const INK = '#1f1d1b', NEG_INK = '#1d3d7a', RED = '#d43a2f', PAPER = '#f3efe6';
  const NUM_FONT = '"Permanent Marker", "Comic Sans MS", cursive';
  const UI_FONT = '"Gochi Hand", "Comic Sans MS", cursive';
  const SHOT_SPEED = 980;
  const FIRE_CD = 0.16;
  const MINUS = '−';
  const MOVE_SPEED = 230;
  const PLAYER_MAX_HP = 100;
  const HP_PER_LEVEL = 3;               // kalıcı seviye başına +3 en fazla can
  const HIT_IFRAMES = 0.9;
  const MAX_WLV = 30;
  const AMMO_CAP = 5, AMMO_REGEN = 20;  // ÷: kapasite ve kaç saniyede 1 mermi
  const P_MAX_Y = PLAY_BOTTOM - 55;   // başlangıçta oyuncunun yeri için
  const IS_TOUCH = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = id => document.getElementById(id);

  const fmt = v => (v < 0 ? MINUS + (-v) : String(v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const noise = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
  const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * t; };
  const radiusFor = v => 18 + fmt(v).length * 10;

  // ---------- silahlar ----------
  // 0: −, 1: +, 2: ÷. Seviye 1'de −1, +1, ÷2; her geliştirme 1 artırır (en fazla 30 seviye).
  const WEAPONS = [
    { sym: MINUS, name: 'Çıkarma', limited: false },
    { sym: '+', name: 'Toplama', limited: false },
    { sym: '÷', name: 'Bölme', limited: true },
  ];
  // Silah gücü: seviye + kalemin nadirlik bonusu, uçlu kalemlerde ölçek (0.5 az, 0.7 çok)
  const wPow = (i, lv) => {
    const g = S && S.gm, base = (i < 2 ? lv : lv + 1) + (g ? g.pow[i] : 0);
    return Math.max(i < 2 ? 1 : 2, Math.round(base * (g ? g.scale : 1) * (g && i < 2 ? g.pm || 1 : 1)));
  };
  const wLabel = (i, lv) => WEAPONS[i].sym + wPow(i, lv);
  const WEAPON_DESC = [
    'Pozitif sayıyı sıfıra yaklaştırır',
    'Negatif sayıyı sıfıra yaklaştırır',
    'Sayıyı böler (kalan atılır)',
  ];

  // ---------- XP ----------
  const xpNeed = lv => Math.round(8 + lv * 6 + lv * lv * 0.6);
  const xpFor = v0 => 2 + Math.round(Math.sqrt(Math.abs(v0)) * 1.5);

  const WAVE_HINTS = {
    1: IS_TOUCH ? 'Sol yarı: yürü · Sağ yarı: ateş' : 'Yön tuşları / WASD ile yürü',
    2: 'Pozitife −, negatife + vur',
    3: '÷ ile büyük sayıları parçala',
  };

  // ---------- bölümler ----------
  // 10 dünya × 10 bölüm = 100 bölüm. Her bölümde 10 dalga; 5. ve 10. dalga boss.
  const WORLD_N = 10, PER_WORLD = 10, STAGES = WORLD_N * PER_WORLD, WAVES = 10;
  // sonsuz modda her 10. dalga boss
  const isBossWave = w => (S && S.endless ? w % 10 === 0 : w === 5 || w === 10);
  const worldOf = s => Math.ceil(s / PER_WORLD);
  const inWorld = s => ((s - 1) % PER_WORLD) + 1;
  // Her dünyanın kâğıdı, rengi ve öne çıkan düşman/nesneleri farklı.
  // feat: düşman türünün ağırlığı (öbürleri 1). objR/objS/objC: ekstra cetvel, zımba ve pergel yoğunluğu. zeros: ekstra sıfır tuzağı.
  const WORLDS = [
    { name: 'Çizgili Sayfa', paper: 'lined', tint: null, feat: {} },
    { name: 'Kareli Sayfa', paper: 'grid', tint: 'rgba(170,215,255,0.14)', feat: { coffee: 3, flip: 2 } },
    { name: 'Mutlak Vadi', paper: 'dotted', tint: 'rgba(255,225,190,0.22)', feat: { abs: 5 } },
    { name: 'Üs Ormanı', paper: 'legal', tint: null, feat: { pow: 5, fact: 4 } },
    { name: 'Şifacı Kampı', paper: 'plain', tint: 'rgba(190,240,200,0.2)', feat: { heal: 4 } },
    { name: 'Değişken Çarşısı', paper: 'grid', tint: 'rgba(255,190,225,0.16)', feat: { flip: 5, grow: 4, frac: 4 } },
    { name: 'Tuzak Bahçesi', paper: 'dotted', tint: 'rgba(200,190,255,0.2)', feat: { coffee: 2 }, zeros: 3 },
    { name: 'Cetvel Çölü', paper: 'legal', tint: 'rgba(255,200,140,0.18)', feat: { grow: 2 }, objR: 2 },
    { name: 'Zımba Fabrikası', paper: 'plain', tint: 'rgba(190,200,215,0.28)', feat: { heal: 2, abs: 2 }, objS: 0.3, objC: 0.25 },
    { name: 'Silgi Kalesi', paper: 'lined', tint: 'rgba(255,170,190,0.18)', feat: { coffee: 2, abs: 2, pow: 2, heal: 2, flip: 2, grow: 2, frac: 2, fact: 2 }, zeros: 1, objR: 1, objS: 0.15 },
  ];
  // Dünyanın içindeki 10 bölümün her birinin kendi çarpanı var: 100 bölümün hepsi ayrı bir karışım.
  const STAGE_MODS = [
    { name: 'Isınma' },
    { name: 'Kalabalık', count: 1.2 },
    { name: 'Hızlı sayılar', spd: 1.12 },
    { name: 'Dev sayılar', mult: 1.2 },
    { name: 'Dar süre', wtime: 0.85 },
    { name: 'Cetvel yağmuru', objR: 1 },
    { name: 'Özel ordu', special: 0.15 },
    { name: 'Sert çarpışma', dmg: 1.15 },
    { name: 'Sık doğuş', gap: 0.8 },
    { name: 'Dünya finali', count: 1.1, finale: true },
  ];
  const stageInfo = s => { const w = WORLDS[worldOf(s) - 1], m = STAGE_MODS[inWorld(s) - 1]; return { world: w, mod: m, title: `${w.name} ${inWorld(s)}`, sub: m.name }; };
  const BOSS_MULT_FINALE = 1.4;
  // Zorluk eğrisi: ilk 20 bölüm eski eğriyle aynı, sonra 100. bölüme kadar yarı hızla yükselir.
  const effStage = s => (s <= 20 ? s : 20 + (s - 20) * 0.5);
  const DIFF = 1.2;
  const ENEMY_COUNT_MUL = 1.5;          // dalgadaki düşman sayısı 1,5 katı
  const KNOCKBACK = 90 * 0.65 * 0.75;   // vurulan sayının geri itilmesi (önce %35, sonra %25 azaltıldı)
  function stageCfg(s) {
    const e = effStage(s), hard = Math.max(0, e - 16);
    const hardMul = 1 + hard * 0.04;
    const info = stageInfo(s), m = info.mod;
    return {
      mult: (1 + (e - 1) * 0.12) * (m.mult || 1) * DIFF,              // sayıların büyüklüğü
      spd: (1 + (e - 1) * 0.015 + hard * 0.01) * (m.spd || 1) * DIFF,  // düşman hızı
      extra: Math.floor(e / 5) + Math.floor(hard / 3),                // dalgaya eklenen düşman
      dmg: (1 + (e - 1) * 0.02 + hard * 0.01) * (m.dmg || 1) * DIFF,  // temas hasarı çarpanı
      gap: Math.max(0.4, 1.9 - e * 0.03) * (m.gap || 1) / DIFF,       // doğma aralığı
      count: m.count || 1, wtime: m.wtime || 1, special: m.special || 0,
      objR: (info.world.objR || 0) + (m.objR || 0), objS: info.world.objS || 0, objC: info.world.objC || 0,
      zeros: info.world.zeros || 0,
      finale: !!m.finale,
      hardMul, e, world: info.world, mod: m,
    };
  }
  const stageMoney = s => 25 + s * 5;
  const quizTime = s => Math.max(5, 11 - s * 0.08);

  // ---------- silgi bossları ----------
  // body/sleeve: silginin pembe gövdesi ve kağıt kılıfı
  const BOSS_TYPES = {
    sisko:    { name: 'Şişko Silgi', spd: 16, size: 1.35, wide: 1.3, hp: 1.6, dmg: 1.8, body: '#f2a7b5', sleeve: '#3a6fd1', stomp: 5.5,
                quote: 'Üstünüze oturacağım!', trait: 'Yeri sarsar' },
    sapkali:  { name: 'Şapkalı Silgi', spd: 22, size: 1.15, hp: 1.0, dmg: 1.2, body: '#f2a7b5', sleeve: '#2f9a6a', summon: 5.5,
                quote: 'Şapkamdan neler çıkacak!', trait: 'Şapkasından sayı çıkarır' },
    kosucu:   { name: 'Koşucu Silgi', spd: 40, size: 1.05, hp: 0.8, dmg: 1.3, body: '#f5b98d', sleeve: '#d64b3b', dash: 3.4, trail: true, dashDur: 0.8, dashSpd: 400,
                quote: 'Yakalayabilirsen yakala!', trait: 'Kayar, arkasında ateş bırakır' },
    ogretmen: { name: 'Öğretmen Silgi', spd: 18, size: 1.2, hp: 1.0, dmg: 1.2, body: '#f2a7b5', sleeve: '#6c4bb5', quiz: 12,
                quote: 'Sınav zamanı!', trait: 'Hesap makinesiyle soru sorar' },
    zombi:    { name: 'Zombi Silgi', spd: 15, size: 1.2, hp: 1.1, dmg: 1.4, body: '#a9c79a', sleeve: '#5b6b4a', regen: 0.035, summon: 9,
                quote: 'Beyin... yani rakam!', trait: 'Kendini onarır, sayı doğurur' },
    ninja:    { name: 'Ninja Silgi', spd: 30, size: 1.05, hp: 0.9, dmg: 1.2, body: '#6b6b72', sleeve: '#1f1d1b', blink: 4.2, throw: 2.4,
                quote: 'Gölgelerden gelirim.', trait: 'Işınlanır, kırıntı fırlatır' },
    hayalet:  { name: 'Hayalet Silgi', spd: 26, size: 1.15, hp: 0.9, dmg: 1.2, body: '#f4f1ec', sleeve: '#9aa7b8', ghost: true, fire: 3.6, fireN: 2, fireColor: '#6bb3ff',
                quote: 'Buuu!', trait: 'Görünmez olur, mavi ateş atar' },
    ikiz:     { name: 'İkiz Silgiler', spd: 26, size: 1.0, hp: 0.6, dmg: 1.1, body: '#f2a7b5', sleeve: '#e0407a', twins: true,
                quote: 'İki kat zorluk!', trait: 'Biri ateş atar, biri boynuzlar' },
    kral:     { name: 'Kral Silgi', spd: 20, size: 1.3, hp: 1.3, dmg: 1.5, body: '#f2c46d', sleeve: '#7a2e8f', summon: 6.5, dash: 5, stomp: 8,
                quote: 'Önümde diz çökün!', trait: 'Sayı çağırır, atılır, yeri sarsar' },
    boga:     { name: 'Boğa Silgi', spd: 22, size: 1.3, wide: 1.15, hp: 1.3, dmg: 1.7, body: '#d9a07a', sleeve: '#8a1f1f', dash: 3.8, horn: true, dashDur: 0.75, dashSpd: 520,
                quote: 'Boynuzlarım hazır!', trait: 'Boynuzlarıyla hücum eder' },
    alev:     { name: 'Alev Silgi', spd: 24, size: 1.15, hp: 1.0, dmg: 1.4, body: '#f08a4b', sleeve: '#c0392b', dash: 4.5, trail: true, dashDur: 0.95, dashSpd: 360, fire: 3.4, fireN: 2,
                quote: 'Yanın bakalım!', trait: 'Kayar, ateş bırakır ve ateş eder' },
    ejder:    { name: 'Ejder Silgi', spd: 20, size: 1.25, hp: 1.1, dmg: 1.4, body: '#7fc47a', sleeve: '#2f6f4a', fire: 2.3, fireN: 3,
                quote: 'Ateş!', trait: 'Ateş topları yağdırır' },
    dev:      { final: true, name: 'Dev Silgi', spd: 16, size: 1.7, hp: 2.4, dmg: 2.0, body: '#e98b9c', sleeve: '#1f1d1b', summon: 7, dash: 6, trail: true, dashDur: 0.7, quiz: 16, throw: 3.2, fire: 4, fireN: 3, stomp: 9,
                quote: 'Hepinizi sileceğim!', trait: 'Hepsini yapar' },
  };
  // 5. ve 10. dalga bossları bu listeden, her bölümde farklı ikili çıkacak şekilde seçilir
  const BOSS_ROTATION = ['sisko', 'sapkali', 'kosucu', 'ogretmen', 'zombi', 'ninja', 'hayalet', 'ikiz', 'kral', 'boga', 'alev', 'ejder'];
  // Her dünyanın finali (10. bölümün 10. dalgası) kendi bossuyla biter; 100. bölümde Dev Silgi.
  const WORLD_BOSSES = ['sisko', 'alev', 'kosucu', 'boga', 'zombi', 'ninja', 'ejder', 'ikiz', 'kral', 'dev'];
  function bossFor(s, w) {
    if (w === WAVES && s % PER_WORLD === 0) return WORLD_BOSSES[s / PER_WORLD - 1];
    let i = (7 * (s - 1) + (w === WAVES ? 5 : 0)) % BOSS_ROTATION.length;
    // dünya finalinde 5. dalga bossu, finalin bossuyla aynı olmasın
    if (s % PER_WORLD === 0 && BOSS_ROTATION[i] === WORLD_BOSSES[s / PER_WORLD - 1]) i = (i + 1) % BOSS_ROTATION.length;
    return BOSS_ROTATION[i];
  }

  // ---------- kayıt ----------
  const SAVE_KEY = 'sm_save_v1';
  // level / xp / wlv / pending: oyuncu seviyesi, silah geliştirmeleri ve henüz seçilmemiş yükseltmeler bölümler arası kalıcıdır
  // skills: { id: kademe }, resets: kaç kez sıfırlandı, stats: başarım sayaçları, ach: { id: true },
  // endlessBest/endlessWave: sonsuz mod rekoru, daily: { day, done, best }
  const defaultSave = () => ({
    unlocked: 1, cleared: [], sp: 0, money: 0, level: 1, xp: 0, wlv: [1, 1, 1], pending: 0,
    skills: {}, resets: 0, stats: {}, ach: {}, endlessBest: 0, endlessWave: 0, daily: null,
  });
  function loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && s.unlocked) return Object.assign(defaultSave(), s);
    } catch (e) { /* bozuk kayıt: sıfırdan başla */ }
    return defaultSave();
  }
  let save = loadSave();
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* depolama kapalı */ } }

  // ---------- ses ----------
  const Snd = {
    ac: null, noiseBuf: null,
    muted: localStorage.getItem('sm_muted') === '1',
    init() {
      if (!this.ac) {
        try {
          this.ac = new (window.AudioContext || window.webkitAudioContext)();
          const len = this.ac.sampleRate * 0.3;
          this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
          const d = this.noiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { this.ac = null; }
      }
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    },
    tone(freq, dur, type = 'triangle', vol = 0.06, slide = 0, delay = 0) {
      if (this.muted || !this.ac) return;
      const t = this.ac.currentTime + delay;
      const o = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.ac.destination);
      o.start(t); o.stop(t + dur + 0.03);
    },
    noise(dur, vol = 0.05, freq = 1200) {
      if (this.muted || !this.ac) return;
      const t = this.ac.currentTime;
      const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
      s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(this.ac.destination);
      s.start(t); s.stop(t + dur + 0.02);
    },
    shoot() { this.tone(820 + Math.random() * 120, 0.06, 'triangle', 0.035, -380); this.noise(0.04, 0.02, 3000); },
    hit(v) { this.tone(clamp(260 + Math.abs(v) * 6, 260, 700), 0.07, 'square', 0.03, 60); this.noise(0.05, 0.035, 900); },
    kill() { this.tone(520, 0.09, 'triangle', 0.07, 300); this.tone(780, 0.12, 'triangle', 0.05, 400, 0.05); this.noise(0.12, 0.05, 2200); },
    mark() { this.tone(440, 0.08, 'sine', 0.05, 220); },
    xp() { this.tone(900 + Math.random() * 200, 0.04, 'sine', 0.025); },
    levelUp() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.06, 0, i * 0.07)); },
    ammo() { this.tone(700, 0.06, 'sine', 0.04, 200); },
    hurt() { this.tone(140, 0.3, 'sawtooth', 0.08, -80); this.noise(0.25, 0.08, 400); },
    empty() { this.tone(140, 0.07, 'square', 0.035); },
    select() { this.tone(660, 0.04, 'sine', 0.03); },
    wave() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.05, 0, i * 0.08)); },
    boss() { [196, 185, 175, 147].forEach((f, i) => this.tone(f, 0.22, 'sawtooth', 0.06, 0, i * 0.16)); },
    bossKill() { [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.07, 0, i * 0.08)); this.noise(0.4, 0.08, 1500); },
    quiz() { this.tone(880, 0.08, 'square', 0.05); this.tone(1175, 0.12, 'square', 0.05, 0, 0.09); },
    right() { [659, 880, 1175].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.06, 0, i * 0.06)); },
    wrong() { this.tone(220, 0.35, 'sawtooth', 0.07, -100); },
    dash() { this.noise(0.25, 0.06, 600); this.tone(300, 0.2, 'sawtooth', 0.04, 300); },
    poof() { this.noise(0.2, 0.05, 2500); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.07, 0, i * 0.11)); },
  };

  // ---------- durum ----------
  let S;
  function newState() {
    return {
      mode: 'menu',
      enemies: [], shots: [], parts: [], popups: [], orbs: [],
      rp: 0, rpShown: 0, rpPop: 0,
      hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP, hpShown: PLAYER_MAX_HP, iframes: 0,
      xp: 0, xpShown: 0, level: 1, pendingLevels: 0,
      wlv: [1, 1, 1],
      ammo: [Infinity, Infinity, AMMO_CAP], ammoCap: AMMO_CAP, ammoT: [0, 0, 0],
      stage: 1, cfg: stageCfg(1), bullets: [], quiz: null,
      wave: 0, waveTotal: 0, resolved: 0,
      spawnQueue: [], spawnT: 0, waveActive: false, nextWaveT: 0, bossPending: null,
      banner: null,
      sel: 0, cardShake: [0, 0, 0],
      rulers: [], compasses: [], staplers: [], chains: [], chunks: {}, items: [], seen: {},
      cam: { x: 0, y: 0 },
      waveTime: 0, waveLeft: 0,
      combo: { par: -1, n: 0, fade: 0 },
      gm: null, inks: [], scuffs: [], putty: 0, shotN: 0, scuffD: 0,
      time: 0, endless: false, daily: null,
      calcs: [], calcCD: 0, calcHold: null, dashT: 0, dashCD: 0, redN: 0, revived: false,
      fires: [], burnT: 0, burnTick: 0,   // tek/çift kombosu: par 0 = çift, 1 = tek
      prime: 0,                            // üst üste öldürülen pozitif asal sayı sayısı
      buffs: { rapid: 0, shield: 0 },
      px: W / 2, py: P_MAX_Y - 60, pvx: 0, pvy: 0, walk: 0,
      aim: -Math.PI / 2, recoil: 0, hurt: 0, shake: 0,
      pointer: { x: W / 2, y: 400, down: false, mouse: !IS_TOUCH, inPlay: false },
      keys: {}, keyFire: false,
      stick: null,     // telefon: sol yarı joystick {id, ox, oy, x, y}
      aimTouch: null,  // telefon: sağ yarı nişan {id, ox, oy, x, y}
      fireCD: 0, nextId: 1,
    };
  }
  S = newState();
  let clock = 0;
  const shoulder = () => ({ x: S.px - 2, y: S.py - 36 });

  // ---------- boyutlandırma ----------
  let dpr = 1;
  let paper = 'lined', tint = null;     // kâğıt türü: lined, grid, dotted, legal, plain; tint: dünyanın rengi
  const bg = document.createElement('canvas');
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const scale = Math.max(0.1, Math.min(window.innerWidth / W, window.innerHeight / H));
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    wrap.style.width = cw + 'px';
    wrap.style.height = ch + 'px';
    wrap.style.setProperty('--s', scale);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    renderBackground();
  }

  function renderBackground() {
    bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d');
    b.setTransform(bg.width / W, 0, 0, bg.height / H, 0, 0);
    b.fillStyle = PAPER; b.fillRect(0, 0, W, H);
    b.fillStyle = '#e4dccb'; b.fillRect(0, PLAY_BOTTOM + 10, W, H - PLAY_BOTTOM - 10);
    b.strokeStyle = 'rgba(0,0,0,0.15)'; b.lineWidth = 2;
    b.beginPath(); b.moveTo(0, PLAY_BOTTOM + 10); b.lineTo(W, PLAY_BOTTOM + 10); b.stroke();
  }

  // Defter çizgileri dünya koordinatında çizilir: kamera kaydıkça sayfa da kayar.
  function drawPaper() {
    const c = S.cam, x0 = c.x, y0 = c.y, x1 = c.x + W, y1 = c.y + PLAY_BOTTOM + 10;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, W, PLAY_BOTTOM + 10); ctx.clip();
    // kağıt lekeleri (dünyaya sabit)
    const T = 180;
    for (let gx = Math.floor(x0 / T); gx * T < x1; gx++) for (let gy = Math.floor(y0 / T); gy * T < y1; gy++) {
      for (let k = 0; k < 3; k++) {
        const n = gx * 73 + gy * 131 + k * 17;
        ctx.fillStyle = `rgba(120,100,70,${0.03 + Math.abs(noise(n)) * 0.04})`;
        ctx.fillRect(gx * T + (noise(n + 1) + 1) * T / 2, gy * T + (noise(n + 2) + 1) * T / 2, 2, 2);
      }
    }
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(x0, y0, W, PLAY_BOTTOM + 10); }
    if (paper === 'plain') {
      // düz kâğıt: çizgi yok, hafif lifli doku
      ctx.strokeStyle = 'rgba(120,100,70,0.07)'; ctx.lineWidth = 1;
      for (let gx = Math.floor(x0 / 60); gx * 60 < x1; gx++) for (let gy = Math.floor(y0 / 60); gy * 60 < y1; gy++) {
        const n = gx * 31 + gy * 57; ctx.beginPath(); ctx.moveTo(gx * 60 + (noise(n) + 1) * 30, gy * 60 + (noise(n + 1) + 1) * 30); ctx.lineTo(gx * 60 + (noise(n + 2) + 1) * 30 + 14, gy * 60 + (noise(n + 3) + 1) * 30 + 6); ctx.stroke();
      }
    } else if (paper === 'dotted') {
      // noktalı defter
      const G = 24; ctx.fillStyle = 'rgba(110,130,170,0.42)';
      for (let x = Math.floor(x0 / G) * G; x < x1; x += G) for (let y = Math.floor(y0 / G) * G; y < y1; y += G) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
    } else if (paper === 'legal') {
      // sarı bloknot: çift kırmızı kenar çizgisi
      ctx.fillStyle = 'rgba(250,225,110,0.3)'; ctx.fillRect(x0, y0, W, PLAY_BOTTOM + 10);
      ctx.strokeStyle = 'rgba(80,130,190,0.4)'; ctx.lineWidth = 1.2;
      for (let y = Math.floor(y0 / 30) * 30 + 8; y < y1; y += 30) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
      for (let px = Math.floor(x0 / W) * W; px < x1; px += W) {
        ctx.strokeStyle = 'rgba(220,70,70,0.5)'; ctx.lineWidth = 1.5;
        for (const o of [54, 60]) { ctx.beginPath(); ctx.moveTo(px + o, y0); ctx.lineTo(px + o, y1); ctx.stroke(); }
      }
    } else if (paper === 'grid') {
      const G = 24;
      for (let x = Math.floor(x0 / G) * G; x < x1; x += G) {
        const major = Math.round(x / G) % 5 === 0;
        ctx.strokeStyle = major ? 'rgba(110,150,205,0.4)' : 'rgba(110,150,205,0.22)'; ctx.lineWidth = major ? 1.3 : 1;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      }
      for (let y = Math.floor(y0 / G) * G; y < y1; y += G) {
        const major = Math.round(y / G) % 5 === 0;
        ctx.strokeStyle = major ? 'rgba(110,150,205,0.4)' : 'rgba(110,150,205,0.22)'; ctx.lineWidth = major ? 1.3 : 1;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      }
    } else {
      // çizgili defter: her W genişlikte bir sayfa kenarı ve delikler
      ctx.strokeStyle = 'rgba(110,150,205,0.35)'; ctx.lineWidth = 1.2;
      for (let y = Math.floor(y0 / 34) * 34 + 14; y < y1; y += 34) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
      for (let px = Math.floor(x0 / W) * W; px < x1; px += W) {
        ctx.strokeStyle = 'rgba(220,90,90,0.45)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(px + 58, y0); ctx.lineTo(px + 58, y1); ctx.stroke();
        for (let y = Math.floor(y0 / 250) * 250 - 10; y < y1; y += 250) {
          ctx.fillStyle = '#d8d1c3'; ctx.beginPath(); ctx.arc(px + 26, y, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.beginPath(); ctx.arc(px + 27, y + 2, 9, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // ---------- dalgalar ----------
  // Dalga listesi: { v, kind }. kind: n normal, coffee kahve lekeli, abs mutlak değer,
  // pow üslü sayı, heal +1 auralı şifacı, zero sıfır tuzağı (dalga sayısına girmez).
  function genWave(w) {
    const c = S.cfg, s = S.stage;
    const n = Math.min(Math.round((4 + w + c.extra) * ENEMY_COUNT_MUL * c.count), 40);
    const maxV = Math.max(4, Math.round((4 + w * 2.5) * c.mult));
    const out = [];
    const special = Math.min(0.5, 0.1 + Math.min(s, 20) * 0.015 + w * 0.012 + c.special);
    let healers = 0;
    for (let i = 0; i < n; i++) {
      const sg = Math.random() < 0.6 ? 1 : -1;
      const big = Math.random() < 0.25;
      const lo = big ? Math.ceil(maxV / 2) : 1, hi = big ? maxV : Math.max(3, Math.ceil(maxV / 2));
      let kind = 'n';
      if (i > 0 && Math.random() < special) {
        const pool = [];
        // türler ilk bölümlerde tek tek açılır; dünyanın öne çıkardığı tür havuzda çok kez bulunur
        const add = (k, ok) => { if (ok) for (let q = c.world.feat[k] || 1; q > 0; q--) pool.push(k); };
        add('coffee', s >= 2 || w >= 6);
        add('flip', s >= 2);
        add('grow', s >= 3 || (s === 2 && w >= 6));
        add('abs', s >= 3 || (s === 2 && w >= 6));
        add('pow', s >= 4 || (s === 3 && w >= 6));
        add('frac', s >= 12);
        add('fact', s >= 14);
        add('heal', (s >= 5 || (s === 4 && w >= 6)) && healers < 1 + Math.floor(s / 20) + (c.world.feat.heal ? 2 : 0));
        if (S.daily && S.daily.rule === 'kesir') for (let q = 0; q < 8; q++) pool.push('frac');   // günlük kural: kesir günü
        if (pool.length) kind = pool[randi(0, pool.length - 1)];
        if (kind === 'heal') healers++;
      }
      out.push({ v: sg * randi(lo, hi), kind });
    }
    // sıfır tuzakları kalabalığın arasına doğar
    if (s >= 2 || w >= 4) {
      const z = randi(1, 1 + Math.min(3, Math.floor(s / 4)) + c.zeros);
      for (let k = 0; k < z; k++) out.splice(randi(Math.min(3, out.length), out.length), 0, { v: 0, kind: 'zero' });
    }
    return out;
  }

  // Sonsuz mod: dalga ilerledikçe bölüm zorluğu yükselir; 60. dalgadan sonra kalabalık ve hız ayrıca artar
  function endlessCfg(w) {
    const s = Math.min(STAGES, 1 + Math.floor((w - 1) * 1.2));
    const c = stageCfg(s), over = Math.max(0, w - 60);
    c.count *= 1 + over * 0.02; c.spd *= 1 + over * 0.008; c.mult *= 1 + over * 0.01;
    return { s, c };
  }
  const ENDLESS_BOSS = w => (w % 50 === 0 ? 'dev' : BOSS_ROTATION[(w / 10 - 1) % BOSS_ROTATION.length]);
  function startWave(hurried) {
    S.wave++;
    if (S.endless) {
      const { s, c } = endlessCfg(S.wave);
      S.stage = s; S.cfg = c;
      if (c.world.paper !== paper || c.world.tint !== tint) { paper = c.world.paper; tint = c.world.tint; }
      if (S.wave > save.endlessWave) { save.endlessWave = S.wave; achCheck(); }
    }
    S.resolved = 0;
    S.waveActive = true;
    S.waveTime = S.waveLeft = isBossWave(S.wave) ? 0 : waveDuration(S.stage, S.endless ? 5 : S.wave);
    if (isBossWave(S.wave)) {
      const type = S.endless ? ENDLESS_BOSS(S.wave) : bossFor(S.stage, S.wave);
      S.spawnQueue = [];
      S.bossPending = type;
      S.waveTotal = BOSS_TYPES[type].twins ? 2 : 1;
      S.spawnT = 2.2;
      S.banner = { text: 'BOSS!', sub: hurried ? `${BOSS_TYPES[type].name} · eskiler 2× hızlı` : BOSS_TYPES[type].name, t: 0, life: 2.4, boss: true };
      Snd.boss();
    } else {
      S.spawnQueue = genWave(S.wave);
      S.waveTotal = S.spawnQueue.filter(q => q.kind !== 'zero').length;
      S.spawnT = 1.5;
      const hint = S.endless ? (S.wave === 1 ? 'Sonsuz mod: ne kadar dayanırsın?' : '') : S.daily && S.wave === 1 ? `Günün kuralı: ${S.daily.name}` : S.stage === 1 ? WAVE_HINTS[S.wave] : (S.wave === 1 ? `${S.cfg.world.name} · ${S.cfg.mod.name}` : '');
      S.banner = { text: S.endless ? `Dalga ${S.wave}` : `Dalga ${S.wave}/${WAVES}`, sub: hurried ? 'Süre doldu! Eskiler 2× hızlı' : (hint || `${S.waveTime} saniye`), t: 0, life: 2.0 };
      Snd.wave();
    }
  }

  // Kamera: dünya koordinatından ekrana (sx = x - cam.x). Harita sonsuzdur.
  const VIEW_CY = (PLAY_TOP + PLAY_BOTTOM) / 2;
  function onScreen(o, pad = 0) {
    const c = S.cam;
    return o.x > c.x - pad && o.x < c.x + W + pad && o.y > c.y + PLAY_TOP - pad && o.y < c.y + PLAY_BOTTOM + pad;
  }
  function updateCamera(dt, snap) {
    const tx = S.px - W / 2, ty = S.py - 17 - VIEW_CY, k = snap ? 1 : Math.min(1, dt * 8);
    S.cam.x += (tx - S.cam.x) * k; S.cam.y += (ty - S.cam.y) * k;
  }

  function spawnPos(minDist) {
    let x = 0, y = 0;
    const c = S.cam;
    for (let tries = 0; tries < 30; tries++) {
      // çoğu ekranda, bir kısmı ekranın hemen dışında doğar
      if (Math.random() < 0.7) { x = c.x + rand(50, W - 50); y = c.y + rand(PLAY_TOP + 50, PLAY_BOTTOM - 50); }
      else { const a = rand(0, Math.PI * 2), d = rand(420, 560); x = S.px + Math.cos(a) * d; y = S.py + Math.sin(a) * d; }
      if (Math.hypot(x - S.px, y - S.py) > minDist && S.enemies.every(e => Math.hypot(e.x - x, e.y - y) > 80)) break;
    }
    return { x, y };
  }

  function spawnEnemy(v, at, extra) {
    const { x, y } = at || spawnPos(260);
    const spd = Math.min(70 * DIFF, (22 + S.wave * 2 + rand(0, 10)) * S.cfg.spd);
    const e = {
      id: S.nextId++, value: v, prev: v, v0: v, x, y, vx: 0, vy: 0, r: radiusFor(v),
      pop: 0, change: 0, flash: 0, write: 0, spd, wob: Math.random() * 6.28, dead: false, wave: S.wave,
    };
    S.enemies.push(Object.assign(e, extra));
    e.r = enemyRadius(e);
    for (let i = 0; i < 6; i++) addPart('line', x + rand(-20, 20), y + rand(-20, 20), rand(-60, 60), rand(-60, 60), 0.35, INK, 2);
    return e;
  }

  const GROW_START = 1.4, GROW_MIN = 0.5;   // büyüyen sayı: büyüme aralığı zamanla kısalır
  const FLIP_TIME = 2;                  // ± değişken sayı: 2 sn artı, 2 sn eksi
  const POW_FORMS = [[2, 2], [2, 3], [3, 2]];
  const POW_FORMS_HARD = [[2, 4], [3, 3], [4, 2], [5, 2]];
  const KIND_HINTS = {
    zero: ['Sıfır tuzağı', '+ ya da − değerse uyanır!'],
    abs: ['Mutlak değer', 'Önce | | zırhını kır'],
    pow: ['Üslü sayı', 'Vurunca parçalara ayrılır'],
    heal: ['Şifacı +1', '3 sn\'de bir yanındakileri büyütür'],
    coffee: ['Kahve lekesi', 'Leke kuruyunca sayı görünür'],
    flip: ['± Değişken sayı', '2 sn artı, 2 sn eksi'],
    grow: ['Büyüyen sayı', 'Bekledikçe sıfırdan uzaklaşır'],
    frac: ['Kesirli sayı', '± payı, ÷ paydayı vurur. Payda 0: TANIMSIZ!'],
    fact: ['Faktöriyel', 'Vurunca açılır: 3! = 6'],
  };

  // Kalabalığın ortası: rastgele bir düşmanın yanı
  function crowdPos() {
    const pool = S.enemies.filter(e => !e.dead && !e.boss && !e.trap);
    if (!pool.length) return spawnPos(220);
    const o = pool[randi(0, pool.length - 1)], a = rand(0, Math.PI * 2), d = o.r + rand(40, 70);
    return { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d };
  }

  function spawnSpec(q) {
    let e;
    const sg = Math.sign(q.v) || 1;
    if (q.kind === 'zero') e = spawnEnemy(0, crowdPos(), { trap: true, minion: true });
    else if (q.kind === 'abs') {
      // içerideki sayı çoğunlukla negatiftir: |−6| kırılınca 6 olur
      const inner = (Math.random() < 0.75 ? -1 : 1) * Math.abs(q.v);
      const arm = Math.min(8, 2 + Math.floor(S.stage / 12) * 2);
      e = spawnEnemy(inner, null, { armor: arm, armorMax: arm });
    } else if (q.kind === 'pow') {
      const forms = S.stage >= 12 ? POW_FORMS.concat(POW_FORMS_HARD) : POW_FORMS;
      const [b, x] = forms[randi(0, forms.length - 1)];
      e = spawnEnemy(sg * b ** x, null, { base: b, exp: x });
    } else if (q.kind === 'heal') e = spawnEnemy(q.v, null, { heal: true, healT: 3, healPulse: 0, spd: 0 });
    else if (q.kind === 'coffee') e = spawnEnemy(q.v, null, { coffee: 10 });
    else if (q.kind === 'grow') e = spawnEnemy(q.v, null, { grow: true, growT: GROW_START, growAge: 0, growPulse: 0 });
    else if (q.kind === 'flip') e = spawnEnemy(Math.abs(q.v), null, { flip: true, flipT: FLIP_TIME, flipAnim: 0 });
    else if (q.kind === 'frac') {
      // pay: dalganın sayısı kadar; payda 2..9
      const den = randi(2, Math.min(9, 4 + Math.floor(S.stage / 15)));
      e = spawnEnemy(sg * Math.max(1, Math.abs(q.v)), null, { den, den0: den });
      e.xpVal = xpFor(e.value * den);
    } else if (q.kind === 'fact') {
      const n = randi(2, S.stage >= 20 ? 4 : 3);
      e = spawnEnemy(sg * n, null, { fact: n });
    }
    else e = spawnEnemy(q.v);
    if (e.heal) e.spd = Math.min(45, (16 + S.wave) * S.cfg.spd);
    if (e.trap) e.spd = 14;
    if (q.wave) e.wave = q.wave;
    if (q.rage && !e.trap) { e.rage = true; e.spd *= 2; }
    if (S.daily && S.daily.rule === 'kahve' && !e.trap && !e.coffee) e.coffee = 10;   // günlük kural: kahve günü
    if (q.kind !== 'n' && !S.seen[q.kind]) {
      S.seen[q.kind] = true;
      const [t, sub] = KIND_HINTS[q.kind];
      popup(e.x, e.y - 70, [{ text: t, color: '#0f7f8f', size: 28, font: NUM_FONT }, { text: sub, color: INK, size: 20, font: UI_FONT }], 2.2);
    }
    return e;
  }

  // Düşmanın ekranda yazan metni ve yarıçapı
  const absText = e => fmt(e.value);
  const powBase = e => (e.value < 0 ? MINUS : '') + e.base;
  function enemyRadius(e) {
    if (e.boss) return e.r;
    if (e.den != null) return 26 + Math.max(fmt(e.value).length, String(e.den).length) * 9;
    if (e.fact) return radiusFor(e.value) + 8;
    if (e.base && e.exp) return 22 + powBase(e).length * 10 + 8;
    if (e.armor > 0) return 30 + absText(e).length * 10;
    return radiusFor(e.value);
  }

  function bossHp(s, w, B) {
    const c = stageCfg(s), e = c.e;
    const base = w === WAVES ? 80 + e * 25 : 40 + e * 12;
    const fin = w === WAVES && c.finale && !B.final ? BOSS_MULT_FINALE : 1;
    return Math.max(10, Math.round(base * c.hardMul * B.hp * DIFF * fin));
  }

  function spawnBoss(type) {
    const B = BOSS_TYPES[type];
    const n = B.twins ? 2 : 1;
    const sign0 = Math.random() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const hp = bossHp(S.stage, S.wave, B);
      const v = (B.twins ? (k === 0 ? 1 : -1) : sign0) * hp;
      const at = spawnPos(300);
      // yetenekler boss türünden gelir; ikizlerde biri ateş atar, biri boynuzla saldırır
      const A = Object.assign({}, B);
      if (B.twins) Object.assign(A, k === 0 ? { fire: 3.2, fireN: 2 } : { dash: 4.2, horn: true, dashDur: 0.7, dashSpd: 500 });
      const e = spawnEnemy(v, at, {
        boss: type, A, size: B.size, r: 46 * B.size * (B.wide || 1),
        spd: B.spd * S.cfg.spd, t: rand(0, 1), lastHit: 0, regenAcc: 0,
        dashState: 0, dashT: A.dash ? A.dash * 0.6 : 0, dashDir: 0, trailD: 0, daze: 0,
        sumT: A.summon ? 2.5 : 0, thrT: A.throw ? 1.5 : 0, blkT: A.blink ? 3 : 0, qT: A.quiz ? 4.5 : 0,
        fireT: A.fire ? 2.2 : 0, stompT: A.stomp ? A.stomp * 0.7 : 0, stompState: 0, enraged: false,
        ghostA: 1,
      });
      burst(e.x, e.y, 24, '#e0407a');
      // karakter: tanıtım sözü ve özelliği
      if (k === 0) popup(S.cam.x + W / 2, S.cam.y + 330, [
        { text: `“${B.quote}”`, color: '#e0407a', size: 26, font: NUM_FONT },
        { text: B.trait, color: INK, size: 19, font: UI_FONT },
      ], 2.8);
    }
    S.shake = 12;
  }

  // ---------- efekt yardımcıları ----------
  function addPart(type, x, y, vx, vy, life, color, size, extra) {
    if (S.parts.length > 450) S.parts.shift();
    S.parts.push(Object.assign({ type, x, y, vx, vy, life, max: life, color, size, rot: Math.random() * 6.28 }, extra));
  }
  function splat(x, y, dir, n, color = INK) {
    for (let i = 0; i < n; i++) {
      const a = dir + Math.PI + rand(-1.1, 1.1), sp = rand(80, 260);
      addPart('dot', x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.25, 0.5), color, rand(1.5, 3.5));
    }
  }
  function burst(x, y, n, color = INK) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(90, 340);
      addPart(i % 3 ? 'line' : 'dot', x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.35, 0.7), color, rand(2, 4));
    }
    for (let i = 0; i < n / 2; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(60, 200);
      addPart('crumb', x, y, Math.cos(a) * sp, Math.sin(a) * sp - 120, rand(0.5, 0.9), '#e8a7b5', rand(3, 6));
    }
    addPart('ring', x, y, 0, 0, 0.4, color, 10);
  }
  function addLabel(x, y, text, color, size) {
    addPart('label', x, y, rand(-20, 20), -70, 0.6, color, size, { text });
  }
  function popup(x, y, lines, life = 1.5) {
    const c = S.cam;
    x = clamp(x, c.x + 120, c.x + W - 120);
    y = clamp(y, c.y + PLAY_TOP + 100, c.y + PLAY_BOTTOM - 40);
    for (const p of S.popups) if (Math.abs(p.y - y) < 70 && Math.abs(p.x - x) < 200 && p.t < 0.5) y = Math.max(c.y + PLAY_TOP + 100, y - 80);
    S.popups.push({ x, y, lines, t: 0, life });
  }

  // ---------- oyun olayları ----------
  function killEnemy(e) {
    e.dead = true;
    stat('kills');
    if (e.boss) stat('bossKills');
    if (!e.minion && e.wave === S.wave) S.resolved++;
    burst(e.x, e.y, e.boss ? 50 : 18, e.boss ? '#e0407a' : INK);
    addPart('ghost', e.x, e.y, 0, 0, e.boss ? 0.9 : 0.45, INK, e.boss ? 110 : 46, { text: '0' });
    S.shake = Math.max(S.shake, e.boss ? 18 : 5);
    S.rp += Math.abs(e.v0); S.rpPop = 1;
    if (e.boss) {
      Snd.bossKill();
      popup(e.x, e.y - 60, [{ text: `${BOSS_TYPES[e.boss].name} silindi!`, color: '#e0407a', size: 32, font: NUM_FONT }], 1.8);
      // boss kesin bir eşya düşürür (ikizlerde sonuncusu ölünce bir tane)
      if (!S.enemies.some(o => o.boss && !o.dead)) dropPerma(e.x, e.y);
    }
    // XP mürekkep damlaları: önce saçılır, sonra oyuncuya uçar
    const total = e.xpVal != null ? e.xpVal : xpFor(e.v0) * (e.boss ? 3 : 1) * (e.minion ? 0.5 : 1), n = Math.min(e.boss ? 14 : 6, Math.ceil(total / 3));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(80, 200);
      S.orbs.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, val: total / n, age: 0 });
    }
    if (!e.boss && !e.shard) {
      comboKill(e);
      primeKill(e);
      if (Math.random() < dropRate()) dropItem(e.x, e.y);   // standart eşya düşürme
    }
    Snd.kill();
  }

  // Tek/çift kombosu: aynı türden 10 öldürme = kesin eşya. Yazı 3. öldürmede çıkar.
  const COMBO_GOAL = 10, COMBO_SHOW = 3;
  // Asal sayı kombosu: 2 pozitif asal üst üste = kombo; sonraki her asal kesin eşya düşürür.
  const PRIME_START_N = 2;
  const primeStart = () => (S.daily && S.daily.rule === 'asal' ? 1 : PRIME_START_N);   // günlük kural: asal günü
  const isPrime = n => { if (n < 2 || n % 1) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
  function primeKill(e) {
    if (!isPrime(e.v0)) {
      if (S.prime >= primeStart()) addLabel(S.px, S.py - 136, 'Asal kombo bozuldu', '#8a8580', 20);
      S.prime = 0;
      return;
    }
    S.prime++;
    statMax('primeMax', S.prime - primeStart());
    if (S.prime === primeStart()) { addLabel(S.px, S.py - 136, 'Asal sayı kombosu!', '#d69a00', 24); Snd.select(); }
    else if (S.prime > primeStart()) {
      dropPerma(e.x, e.y);
      addLabel(e.x, e.y - 40, `${e.v0} asal!`, '#d69a00', 24);
    }
  }

  function comboKill(e) {
    const par = Math.abs(e.v0) % 2, C = S.combo;
    if (C.par === par) C.n++;
    else {
      if (C.n >= COMBO_SHOW) addLabel(S.px, S.py - 110, 'Kombo bozuldu', '#8a8580', 20);
      C.par = par; C.n = 1;
    }
    if (C.n === COMBO_SHOW) Snd.select();
    if (C.n >= COMBO_GOAL - (S.gm ? S.gm.combo : 0)) {
      dropPerma(e.x, e.y);
      popup(e.x, e.y - 50, [{ text: `${C.n} ${par ? 'tek' : 'çift'}!`, color: '#d69a00', size: 34, font: NUM_FONT }, { text: 'Kalıcı eşya düştü', color: INK, size: 20, font: UI_FONT }], 1.4);
      C.par = -1; C.n = 0;
      stat('combos');
    }
  }

  // Üslü sayı açılır: değeri kadar küçük sayıya bölünür (en fazla 9 parça, toplam korunur)
  function openPower(e, dir) {
    const total = Math.abs(e.value), sg = Math.sign(e.value) || 1;
    const n = Math.min(total, 9), xp = xpFor(e.value) / n;
    e.dead = true;
    if (e.wave === S.wave) S.resolved++;
    S.rp += total; S.rpPop = 1;
    burst(e.x, e.y, 16, '#0f7f8f');
    addPart('ghost', e.x, e.y, 0, 0, 0.5, '#0f7f8f', 40, { text: `${powBase(e)}^${e.exp}` });
    addLabel(e.x, e.y - 30, `= ${fmt(e.value)}`, '#0f7f8f', 26);
    for (let k = 0; k < n; k++) {
      const part = Math.floor(total / n) + (k < total % n ? 1 : 0);
      const a = dir + Math.PI + (k / n) * Math.PI * 2;
      const at = { x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 30 };
      const sh = spawnEnemy(sg * part, at, { minion: true, shard: true, xpVal: xp, spd: Math.min(80, e.spd * 1.15) });
      sh.vx = Math.cos(a) * 260; sh.vy = Math.sin(a) * 260; sh.write = 0.6;
    }
    S.shake = Math.max(S.shake, 7);
    Snd.kill();
  }

  // Değeri sıfıra doğru `amt` kadar götürür (pergel çemberi). Zırhı ve üssü önce bozar.
  function nudge(e, amt) {
    if (e.dead || e.trap || e.undef || e.write < 1) return;
    if (e.paint) amt *= 2;
    if (e.armor > 0) { breakArmor(e); return; }
    if (e.base && e.exp) { openPower(e, 0); return; }
    if (e.fact) { openFact(e); return; }
    if (e.undef) return;
    const v = e.value, nv = Math.abs(v) <= amt ? 0 : v - Math.sign(v) * amt;
    e.prev = v; e.value = nv; e.change = 1; e.pop = e.boss ? 0.4 : 0.8; e.flash = 1;
    e.r = enemyRadius(e);
    addLabel(e.x, e.y - 30, `${fmt(v)}→${fmt(nv)}`, '#0f7f8f', 20);
    if (nv === 0) killEnemy(e);
  }

  // Faktöriyel açılır: n! değerine dönüşür (o vuruş hasar vermez)
  const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));
  function openFact(e) {
    const n = e.fact, sg = Math.sign(e.value) || 1, f = sg * factorial(n);
    e.fact = null; e.prev = e.value; e.value = f; e.v0 = f; e.change = 1; e.pop = 1; e.flash = 0.6;
    e.r = enemyRadius(e);
    addLabel(e.x, e.y - e.r - 10, `${n}! = ${factorial(n)}`, '#0f7f8f', 26);
    burst(e.x, e.y, 8, '#0f7f8f');
    Snd.mark();
    stat('factOpen');
  }

  // Kesirli sayı: − ve + payı sıfıra yaklaştırır (pay 0 = ölür), ÷ paydayı böler (payda 0 = TANIMSIZ!)
  function fracHit(e, i, p, mul, s) {
    const v = e.value;
    if (i < 2) {
      const step = p * mul;
      let nv = i === 0 ? v - step : v + step;
      if ((v > 0 && nv < 0) || (v < 0 && nv > 0)) nv = 0;
      e.prev = v; e.value = nv; e.change = 1; e.pop = 1; e.flash = 1; e.r = enemyRadius(e);
      addLabel(s.x, s.y - 14, `pay ${(i === 0 ? MINUS : '+') + step}`, RED, 22);
      Snd.hit(nv);
      if (nv === 0) { addLabel(e.x, e.y - 40, `0/${e.den} = 0`, '#0f7f8f', 24); stat('fracKills'); killEnemy(e); }
      return;
    }
    const d = e.den, nd = mul > 1 ? Math.trunc(Math.trunc(d / p) / p) : Math.trunc(d / p);
    e.den = nd; e.pop = 1; e.flash = 1; e.r = enemyRadius(e);
    addLabel(s.x, s.y - 14, `payda ÷${p}`, RED, 22);
    Snd.hit(nd);
    if (nd === 0) undefine(e);
    else if (nd === 1) {
      // n/1 = n: düz sayıya dönüşür
      e.den = null; e.change = 1; e.prev = v; e.r = enemyRadius(e);
      addLabel(e.x, e.y - 40, `${fmt(v)}/1 = ${fmt(v)}`, '#0f7f8f', 24);
    }
  }
  // Payda sıfır: sayı tanımsız olur, oyuncuya koşar, durur, 2 sn sonra patlar
  const UNDEF_RUN = 2.5, UNDEF_ARM = 2, UNDEF_R = 130;
  function undefine(e) {
    e.undef = { phase: 'run', t: 0 }; e.den = 0;
    e.chain = null; e.slowT = 0;
    popup(e.x, e.y - 70, [{ text: 'TANIMSIZ!', color: '#8e44d8', size: 36, font: NUM_FONT }, { text: `${fmt(e.value)}/0 · kaç!`, color: INK, size: 20, font: UI_FONT }], 1.4);
    burst(e.x, e.y, 14, '#8e44d8');
    S.shake = Math.max(S.shake, 8);
    Snd.wrong();
    stat('undef');
  }
  function updateUndef(e, dt) {
    const U = e.undef, cx = S.px, cy = S.py - 20, dx = cx - e.x, dy = cy - e.y, d = Math.hypot(dx, dy) || 1;
    U.t += dt;
    if (U.phase === 'run') {
      const sp = Math.max(150, e.spd * 2.4);
      e.vx += (dx / d * sp - e.vx) * Math.min(1, dt * 5); e.vy += (dy / d * sp - e.vy) * Math.min(1, dt * 5);
      if (Math.random() < dt * 20) addPart('dot', e.x + rand(-12, 12), e.y + rand(-12, 12), rand(-40, 40), rand(-40, 40), 0.3, '#8e44d8', 3);
      if (U.t >= UNDEF_RUN || d < 90) { U.phase = 'arm'; U.t = 0; }
    } else {
      e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
      const beat = Math.floor(U.t * (4 + U.t * 6));
      if (beat !== U.beat) { U.beat = beat; Snd.tone(900 + U.t * 300, 0.04, 'square', 0.035); }
      if (U.t >= UNDEF_ARM) undefBoom(e);
    }
  }
  function undefBoom(e) {
    S.shake = Math.max(S.shake, 18);
    Snd.noise(0.45, 0.12, 500); Snd.tone(90, 0.35, 'sawtooth', 0.08, -40);
    addPart('ring', e.x, e.y, 0, 0, 0.5, '#8e44d8', 10, { grow: UNDEF_R });
    for (let k = 0; k < 6; k++) { const a = rand(0, Math.PI * 2); addPart('label', e.x, e.y, Math.cos(a) * 170, Math.sin(a) * 170, 0.6, '#8e44d8', 22, { text: ['∞', '?', '/0', '#'][k % 4] }); }
    if (Math.hypot(S.px - e.x, S.py - 20 - e.y) < UNDEF_R + 20) { S.iframes = 0; damagePlayer(Math.round(18 * S.cfg.dmg)); }
    const amt = 8 + Math.round(S.stage * 0.2);
    for (const n of S.enemies.slice()) if (n !== e && !n.dead && Math.hypot(n.x - e.x, n.y - e.y) < UNDEF_R + n.r * 0.4) nudge(n, amt);
    e.undef = null;
    if (!e.dead) killEnemy(e);
  }

  function breakArmor(e) {
    e.armor--; e.pop = 0.7; e.flash = 0.6;
    burst(e.x + (e.armor % 2 ? -1 : 1) * e.r * 0.7, e.y, 6, '#5b6b8a');
    if (e.armor <= 0) {
      const v = e.value;
      e.prev = v; e.value = Math.abs(v); e.change = 1; e.pop = 1;
      e.r = enemyRadius(e);
      addLabel(e.x, e.y - 34, `|${fmt(v)}| = ${e.value}`, '#5b6b8a', 26);
      Snd.mark();
    } else {
      addLabel(e.x, e.y - 30, 'zırh', '#5b6b8a', 20);
      Snd.empty();
    }
  }

  function hitEnemy(e, s) {
    const i = s.op, p = s.pow, g = S.gm;
    const dir = Math.atan2(s.vy, s.vx);
    e.vx += Math.cos(dir) * KNOCKBACK * g.kb; e.vy += Math.sin(dir) * KNOCKBACK * g.kb;
    splat(s.x, s.y, dir, 7, s.color || INK);
    // kalem etkileri
    if (g.slow) { e.slowT = g.slow; }
    if (g.ink) addInk(e.x, e.y, i < 2 ? p : wPow(0, S.wlv[0]));
    // sıfır tuzağı: + ya da − değerse uyanır ve düşmana dönüşür
    if (e.trap) {
      if (i === 2) { addLabel(s.x, s.y - 14, '0 ÷ ' + p + ' = 0', '#8a8580', 20); Snd.empty(); return; }
      const nv = i === 0 ? -p : p;
      e.trap = false; e.prev = 0; e.value = nv; e.v0 = nv; e.change = 1; e.pop = 1; e.flash = 1;
      e.spd = Math.min(75, (26 + S.wave * 2) * S.cfg.spd);
      e.r = enemyRadius(e);
      addLabel(s.x, s.y - 14, (i === 0 ? MINUS : '+') + p, RED, 22);
      addLabel(e.x, e.y - 40, 'Uyandı!', RED, 24);
      burst(e.x, e.y, 10, RED);
      Snd.hurt();
      return;
    }
    if (e.armor > 0) { addLabel(s.x, s.y - 14, wLabel(i, S.wlv[i]), '#8a8580', 20); breakArmor(e); return; }
    if (e.base && e.exp) { openPower(e, dir); return; }
    if (e.fact) { openFact(e); return; }
    if (e.den != null) { fracHit(e, i, p, e.paint ? 2 : 1, s); if (g.paint && s.color) e.paint = s.color; return; }
    const v = e.value;
    // boyalı sayı 2× hasar alır
    let mul = e.paint ? 2 : 1;
    if (g.paint && s.color) { e.paint = s.color; }
    let nv, label;
    if (i < 2) {
      let step = p * mul;
      if (e.boss && g.bossDmg) step = Math.round(step * (1 + g.bossDmg / 100));   // boss notu
      nv = i === 0 ? v - step : v + step;
      // doğru yöne vuruş sıfırı geçmez: sıfırda durur
      if ((v > 0 && nv < 0) || (v < 0 && nv > 0)) nv = 0;
      label = (i === 0 ? MINUS : '+') + step;
    } else {
      nv = Math.trunc(v / p);
      if (mul > 1) nv = Math.trunc(nv / p);   // 2× hasar: iki kez böl
      label = '÷' + p + (mul > 1 ? ' ×2' : '');
      // bossların ÷ zırhı: tek vuruşta başlangıç değerinin en fazla %12'si gider
      if (e.boss) {
        const cap = Math.max(1, Math.round(Math.abs(e.v0) * g.bossCap));
        if (Math.abs(v - nv) > cap) { nv = v - Math.sign(v) * cap; label = `÷${p} (zırh)`; }
      }
    }
    nv = clamp(nv, -99999, 99999);
    if (e.boss) { e.lastHit = e.t; e.prev = v; e.value = nv; e.change = 1; e.pop = 0.6; e.flash = 1; }
    else { e.prev = v; e.value = nv; e.change = 1; e.pop = 1; e.flash = 1; e.r = enemyRadius(e); }
    addLabel(s.x, s.y - 14, label, RED, 22);
    Snd.hit(nv);
    const col = s.color;
    if (nv === 0) killEnemy(e);
    if (g.splash && !e.boss) paintSplash(e, i, p, g.splash / 100, col);
  }

  // Zırhsız, üssüz sayıya düz vuruşun sonucu (sıfırı geçmez)
  function plainResult(v, i, p) {
    if (i < 2) {
      const nv = i === 0 ? v - p : v + p;
      return ((v > 0 && nv < 0) || (v < 0 && nv > 0)) ? 0 : nv;
    }
    return Math.trunc(v / p);
  }
  // Fırça kalem: boya vurulan sayının etrafına sıçrar, yakındaki sayılar hasarın `frac` kadarını alır
  const SPLASH_R = 95;
  function paintSplash(src, i, p, frac, color) {
    const col = color || '#e0407a';
    addPart('ring', src.x, src.y, 0, 0, 0.4, col, 10, { grow: SPLASH_R - 10 });
    for (let k = 0; k < 16; k++) { const a = rand(0, Math.PI * 2), sp = rand(120, 300); addPart('dot', src.x, src.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.6), col, rand(2.5, 5)); }
    for (const n of S.enemies.slice()) {
      if (n === src || n.dead || n.boss || n.trap || n.armor > 0 || (n.base && n.exp) || n.den != null || n.fact || n.undef || n.write < 1) continue;
      if (Math.hypot(n.x - src.x, n.y - src.y) > SPLASH_R + n.r * 0.5) continue;
      const v = n.value, full = plainResult(v, i, p), delta = v - full;
      if (!delta) continue;
      const half = Math.sign(delta) * Math.max(1, Math.floor(Math.abs(delta) * frac));
      const nv = v - half;
      n.prev = v; n.value = nv; n.change = 1; n.pop = 0.8; n.flash = 1; n.r = enemyRadius(n);
      addLabel(n.x, n.y - n.r - 8, `${fmt(v)}→${fmt(nv)}`, col, 20);
      for (let k = 0; k < 5; k++) { const a = rand(0, Math.PI * 2); addPart('dot', n.x, n.y, Math.cos(a) * 140, Math.sin(a) * 140, 0.35, col, 3); }
      if (nv === 0) killEnemy(n);
    }
  }

  function contactDamage(e) {
    if (e.boss) return Math.round((10 + S.stage * 0.8) * BOSS_TYPES[e.boss].dmg * S.cfg.dmg);
    return Math.round(clamp(6 + Math.abs(e.value) * 0.15, 6, 20) * S.cfg.dmg);
  }

  function hurtPlayer(e) {
    if (S.iframes > 0 || e.trap || e.undef) return;
    const cx = S.px, cy = S.py - 20;
    const a = Math.atan2(e.y - cy, e.x - cx);
    const horn = e.boss && e.dashState === 2 && e.A.horn;   // boynuz darbesi: daha sert vurur, daha uzağa fırlatır
    if (e.boss) { if (e.dashState === 2) endDash(e); }
    else { e.vx = Math.cos(a) * 280; e.vy = Math.sin(a) * 280; }
    S.pvx -= Math.cos(a) * (horn ? 900 : 300); S.pvy -= Math.sin(a) * (horn ? 900 : 300);
    damagePlayer(Math.round(contactDamage(e) * (horn ? 1.3 : 1)));
  }

  function damagePlayer(dmg) {
    if (S.iframes > 0 || S.mode !== 'play') return;
    const cx = S.px, cy = S.py - 20;
    if (S.buffs.shield > 0) { S.iframes = 0.5; addLabel(cx, cy - 60, 'kalkan!', '#2f6fd1', 22); Snd.mark(); return; }
    if (S.gm) {
      // hamur silgi her darbede şişer (×0.5 → ×1.5), 5. darbeden sonra eski boyuna döner
      let ar = S.gm.armor;
      if (S.gm.putty) { ar += S.gm.putty * (0.5 + 0.25 * S.putty); S.putty = (S.putty + 1) % 5; S.puttyPop = 1; }
      ar = Math.min(60, ar);
      if (ar) dmg = Math.max(1, Math.round(dmg * (1 - ar / 100)));
    }
    S.hp = Math.max(0, S.hp - dmg);
    S.iframes = HIT_IFRAMES;
    S.hurt = 1; S.shake = 14;
    burst(cx, cy, 12, RED);
    addLabel(cx, cy - 60, MINUS + dmg, RED, 28);
    Snd.hurt();
    if (S.hp <= 0) playerDown();
  }

  function gainXP(n) {
    S.xp += n;
    while (S.xp >= xpNeed(S.level)) {
      S.xp -= xpNeed(S.level);
      S.level++;
      S.pendingLevels++;
    }
    if (S.pendingLevels > 0 && S.mode === 'play') openLevelUp();
  }

  // Nişan: fare/klavyede imleç; telefonda sağ yarıdaki sürükleme yönü ya da en yakın düşman.
  function aimInfo() {
    const sh = shoulder();
    if (S.aimTouch) {
      const dx = S.aimTouch.x - S.aimTouch.ox, dy = S.aimTouch.y - S.aimTouch.oy, l = Math.hypot(dx, dy);
      if (l > 14) {
        const dir = Math.atan2(dy, dx);
        const t = coneTarget(sh, dir, 0.45);
        return t ? { x: t.x, y: t.y, target: t } : { x: sh.x + Math.cos(dir) * 400, y: sh.y + Math.sin(dir) * 400, target: null };
      }
      const t = nearestEnemy(sh);
      return t ? { x: t.x, y: t.y, target: t } : { x: sh.x, y: sh.y - 300, target: null };
    }
    const p = { x: S.pointer.x + S.cam.x, y: S.pointer.y + S.cam.y };
    const t = findTarget(p.x, p.y);
    return t ? { x: t.x, y: t.y, target: t } : { x: p.x, y: p.y, target: null };
  }

  function fire() {
    const i = S.sel;
    if (WEAPONS[i].limited && S.ammo[i] <= 0) { S.cardShake[i] = 1; Snd.empty(); S.fireCD = 0.25; return; }
    if (WEAPONS[i].limited) S.ammo[i]--;
    const sh = shoulder(), aim = aimInfo();
    const ang = Math.atan2(aim.y - sh.y, aim.x - sh.x);
    S.aim = ang;
    const hx = sh.x + Math.cos(ang) * 50, hy = sh.y + Math.sin(ang) * 50;
    const g = S.gm;
    S.shots.push({
      x: hx, y: hy, vx: Math.cos(ang) * SHOT_SPEED, vy: Math.sin(ang) * SHOT_SPEED,
      op: i, pow: wPow(i, S.wlv[i]), label: wLabel(i, S.wlv[i]),
      target: aim.target, age: 0, trail: [], spin: rand(-0.6, 0.6), dead: false,
      style: g.pen, color: g.paint ? NEON[S.shotN++ % NEON.length] : (g.ink ? '#1d3d7a' : (g.pen === 'firca' ? ART[randi(0, ART.length - 1)] : null)),
    });
    S.recoil = 1;
    for (let k = 0; k < 4; k++) {
      const a = ang + rand(-0.5, 0.5), sp = rand(60, 160);
      addPart('dot', hx, hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.2, RED, rand(1.5, 2.5));
    }
    Snd.shoot();
    S.fireCD = FIRE_CD * fireMul();
    S.redN = (S.redN || 0) + 1;
    if (g.red && S.redN % 10 === 0) redPen();
  }

  // ---------- hesap makinesi bombası ----------
  // Kısa basınca yakına (110 px), basılı tuttukça uzağa (1 sn'de 380 px) atılır. Yere düşünce ekranı yanıp söner ve patlar.
  const CALC_MIN = 110, CALC_MAX = 380, CALC_HOLD = 1, CALC_FLY = 0.55, CALC_FUSE = 0.6;
  function startCalcHold(id) {
    if (S.mode !== 'play' || !S.gm || !S.gm.calc || S.calcHold) return;
    if (S.calcCD > 0) { Snd.empty(); addLabel(S.px, S.py - 90, `${Math.ceil(S.calcCD)} sn`, '#8a8580', 20); return; }
    S.calcHold = { id, t: 0 };
  }
  function calcAim() {
    const sh = shoulder();
    if (S.pointer.mouse && S.pointer.inPlay && !S.aimTouch) return Math.atan2(S.pointer.y + S.cam.y - sh.y, S.pointer.x + S.cam.x - sh.x);
    if (S.aimTouch) { const a = aimInfo(); return Math.atan2(a.y - sh.y, a.x - sh.x); }
    const t = nearestEnemy(sh);
    return t ? Math.atan2(t.y - sh.y, t.x - sh.x) : S.aim;
  }
  function calcTarget() {
    const k = clamp(S.calcHold.t / CALC_HOLD, 0, 1), d = lerp(CALC_MIN, CALC_MAX, k), a = calcAim();
    return { x: S.px + Math.cos(a) * d, y: S.py + 10 + Math.sin(a) * d };
  }
  function releaseCalc(id) {
    if (!S.calcHold || (id !== undefined && S.calcHold.id !== id)) return;
    const to = calcTarget(), C = S.gm.calc;
    S.calcHold = null;
    if (S.mode !== 'play') return;
    S.calcs.push({ x0: S.px, y0: S.py - 30, x: S.px, y: S.py - 30, x1: to.x, y1: to.y, t: 0, spin: rand(-8, 8), C });
    S.calcCD = C.cd;
    stat('calcs');
    Snd.tone(500, 0.12, 'triangle', 0.05, 300);
  }
  function updateCalcs(dt) {
    if (S.calcCD > 0) S.calcCD = Math.max(0, S.calcCD - dt);
    if (S.calcHold) S.calcHold.t += dt;
    for (const b of S.calcs) {
      b.t += dt;
      const k = clamp(b.t / CALC_FLY, 0, 1);
      b.x = lerp(b.x0, b.x1, k); b.y = lerp(b.y0, b.y1, k);
      b.h = Math.sin(k * Math.PI) * 90;
      if (k >= 1 && !b.landed) { b.landed = true; Snd.tone(300, 0.05, 'square', 0.04); addPart('ring', b.x, b.y, 0, 0, 0.3, '#8a8580', 6, { grow: 30 }); }
      if (b.landed) {
        const f = b.t - CALC_FLY, beat = Math.floor(f * 8);
        if (beat !== b.beat) { b.beat = beat; Snd.tone(beat % 2 ? 1500 : 1200, 0.04, 'square', 0.03); }
        if (f >= CALC_FUSE) { b.dead = true; calcBoom(b); }
      }
    }
    S.calcs = S.calcs.filter(b => !b.dead);
  }
  function calcBoom(b) {
    const C = b.C;
    S.shake = Math.max(S.shake, 16);
    Snd.noise(0.4, 0.12, 700); Snd.tone(120, 0.3, 'sawtooth', 0.08, -60);
    addPart('ring', b.x, b.y, 0, 0, 0.5, '#2c2f36', 10, { grow: C.r });
    addPart('ring', b.x, b.y, 0, 0, 0.35, '#ffe066', 10, { grow: C.r * 0.7 });
    for (let k = 0; k < 18; k++) { const a = rand(0, Math.PI * 2), sp = rand(120, 360); addPart(k % 2 ? 'line' : 'dot', b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.6), k % 3 ? '#2c2f36' : '#b9c9a3', rand(2, 4)); }
    // tuş parçaları
    for (let k = 0; k < 6; k++) { const a = rand(0, Math.PI * 2); addPart('label', b.x, b.y, Math.cos(a) * 160, Math.sin(a) * 160 - 60, 0.6, '#5f5e5a', 18, { text: '0123456789+−×÷='[randi(0, 14)] }); }
    addPart('label', b.x, b.y - 50, 0, -60, 0.8, INK, 40, { text: C.half ? `÷2 −${C.pow}` : `−${C.pow}` });
    let n = 0;
    for (const e of S.enemies.slice()) {
      if (e.dead || e.trap || e.undef || e.write < 1) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) > C.r + e.r * 0.4) continue;
      // bilimsel: önce ÷2 (düz sayılarda), sonra sıfıra yaklaştır
      if (C.half && !e.boss && !(e.armor > 0) && !(e.base && e.exp) && e.den == null && !e.fact && Math.abs(e.value) >= 2) {
        const v = e.value; e.prev = v; e.value = Math.trunc(v / 2); e.r = enemyRadius(e);
      }
      nudge(e, C.pow);
      if (e.dead) n++;
    }
    if (n) stat('calcKills', n);
  }
  function drawCalcs() {
    // basılı tutarken: hedef ve yay
    if (S.calcHold && S.mode === 'play') {
      const to = calcTarget(), r = S.gm.calc.r;
      ctx.save();
      ctx.strokeStyle = 'rgba(44,47,54,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([7, 7]); ctx.lineDashOffset = -clock * 30;
      ctx.beginPath(); ctx.arc(to.x, to.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,51,0.12)'; ctx.fill();
      ctx.setLineDash([3, 8]); ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const k = i / 20, x = lerp(S.px, to.x, k), y = lerp(S.py - 30, to.y, k) - Math.sin(k * Math.PI) * 90; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    for (const b of S.calcs) {
      ctx.save();
      // gölge
      ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(b.x, b.y + 16, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
      if (b.landed) {
        const f = (b.t - CALC_FLY) / CALC_FUSE;
        ctx.strokeStyle = `rgba(212,58,47,${0.25 + f * 0.5})`; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(b.x, b.y, b.C.r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = `rgba(212,58,47,${0.05 + f * 0.1})`; ctx.fill();
      }
      ctx.translate(b.x, b.y - (b.h || 0));
      ctx.rotate(b.landed ? 0 : b.t * b.spin);
      const blink = b.landed && Math.floor((b.t - CALC_FLY) * 8) % 2 === 0;
      drawGearArt(ctx, b.C.type, 1.1);
      if (blink) { ctx.fillStyle = 'rgba(255,60,40,0.55)'; ctx.fillRect(-12, -19, 24, 10); }
      ctx.restore();
    }
  }

  // Kırmızı kalem (imza yetenek): ekrandaki en büyük düz sayıyı yarıya böler
  function redPen() {
    let t = null;
    for (const e of S.enemies) {
      if (e.dead || e.boss || e.trap || e.write < 1 || e.armor > 0 || (e.base && e.exp) || e.den != null || e.fact || !onScreen(e)) continue;
      if (Math.abs(e.value) >= 2 && (!t || Math.abs(e.value) > Math.abs(t.value))) t = e;
    }
    if (!t) return;
    const sh = shoulder(), v = t.value, nv = Math.trunc(v / 2);
    for (let k = 0; k <= 10; k++) addPart('dot', lerp(sh.x, t.x, k / 10), lerp(sh.y, t.y, k / 10), rand(-20, 20), rand(-20, 20), 0.35, RED, 3);
    t.prev = v; t.value = nv; t.change = 1; t.pop = 1; t.flash = 1; t.r = enemyRadius(t);
    addLabel(t.x, t.y - t.r - 16, `✎ ${fmt(v)}÷2`, RED, 24);
    Snd.tone(1200, 0.08, 'square', 0.04, -500);
    stat('reds');
    if (nv === 0) killEnemy(t);
  }

  const NEON = ['#f5e400', '#ff3fa4', '#38e04a', '#ff8a00', '#21c7ff'];
  const ART = ['#e0407a', '#2f6fd1', '#f2c230', '#2f9a6a', '#8e44d8'];

  // Dolma kalemin mürekkep lekesi: içindeki sayılar her saniye kalemin hasarı kadar sıfıra yaklaşır
  const INK_R = 44, INK_LIFE = 5;
  function addInk(x, y, dmg) {
    if (S.inks.length > 14) S.inks.shift();
    S.inks.push({ x, y, dmg, t: 0, tick: 0, seed: Math.random() * 100 });
  }
  function updateInks(dt) {
    for (const k of S.inks) {
      k.t += dt; k.tick += dt;
      if (k.tick >= 1) {
        k.tick -= 1;
        for (const e of S.enemies) if (!e.dead && !e.trap && Math.hypot(e.x - k.x, e.y - k.y) < INK_R + e.r * 0.4) nudge(e, k.dmg);
      }
    }
    S.inks = S.inks.filter(k => k.t < S.gm.inkLife);
  }

  function findTarget(x, y) {
    let target = null, best = Infinity;
    for (const e of S.enemies) {
      if (e.dead || e.trap || e.undef || e.write < 1 || e.ghostA < 0.5 || !onScreen(e)) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.r;
      if (d < 55 && d < best) { best = d; target = e; }
    }
    return target;
  }
  function nearestEnemy(from) {
    let target = null, best = Infinity;
    for (const e of S.enemies) {
      if (e.dead || e.trap || e.undef || e.write < 1 || e.ghostA < 0.5 || !onScreen(e)) continue;
      const d = Math.hypot(e.x - from.x, e.y - from.y);
      if (d < best) { best = d; target = e; }
    }
    return target;
  }
  function coneTarget(from, dir, cone) {
    let target = null, best = Infinity;
    for (const e of S.enemies) {
      if (e.dead || e.trap || e.undef || e.write < 1 || e.ghostA < 0.5 || !onScreen(e)) continue;
      const a = Math.atan2(e.y - from.y, e.x - from.x);
      const da = Math.abs(((a - dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da > cone) continue;
      const d = Math.hypot(e.x - from.x, e.y - from.y) * (1 + da);
      if (d < best) { best = d; target = e; }
    }
    return target;
  }

  // ---------- boss davranışları ----------
  const STOMP_R = 175;
  function updateBoss(e, dt) {
    const A = e.A;
    const cx = S.px, cy = S.py - 20;
    e.t += dt;
    const cd = v => v * (e.enraged ? 0.75 : 1);
    // öfke: canı yarıya inince hızlanır, bekleme süreleri kısalır
    if (!e.enraged && Math.abs(e.value) <= Math.abs(e.v0) * 0.5) {
      e.enraged = true; e.spd *= 1.3; e.flash = 1;
      addLabel(e.x, e.y - e.r - 30, 'Öfkelendi!', RED, 30);
      burst(e.x, e.y, 20, RED); S.shake = Math.max(S.shake, 14); Snd.boss();
    }
    if (A.ghost) e.ghostA = (e.t % 5) < 3 ? 1 : 0.12;   // 3 sn görünür, 2 sn neredeyse görünmez
    if (A.regen && e.t - e.lastHit > 2 && Math.abs(e.value) < Math.abs(e.v0)) {
      e.regenAcc += Math.abs(e.v0) * A.regen * dt;
      while (e.regenAcc >= 1 && Math.abs(e.value) < Math.abs(e.v0)) { e.regenAcc -= 1; e.value += Math.sign(e.v0); }
    }
    if (A.dash && e.daze <= 0) {
      e.dashT -= dt;
      if (e.dashState === 0 && e.dashT <= 0) { e.dashState = 1; e.dashT = A.horn ? 0.9 : 0.65; e.dashDir = Math.atan2(cy - e.y, cx - e.x); }
      else if (e.dashState === 1 && e.dashT <= 0) { e.dashState = 2; e.dashT = A.dashDur || 0.55; e.trailD = 0; Snd.dash(); }
      else if (e.dashState === 2 && e.dashT <= 0) endDash(e);
      // kayarken arkasında yangın bırakır
      if (e.dashState === 2 && A.trail) {
        const sp = A.dashSpd || 430;
        e.trailD += sp * dt;
        if (e.trailD >= 34) { e.trailD = 0; addFire(e.x - Math.cos(e.dashDir) * 18, e.y + e.r * 0.45, 24, 5); }
        if (Math.random() < 0.8) addPart('dot', e.x - Math.cos(e.dashDir) * e.r * 0.8, e.y + rand(-14, 14), rand(-40, 40), rand(-90, -30), rand(0.3, 0.5), Math.random() < 0.5 ? '#ff8a1a' : '#ffd23a', rand(3, 6));
      }
    }
    if (A.summon) { e.sumT -= dt; if (e.sumT <= 0) { e.sumT = cd(A.summon); summonMinions(e); } }
    if (A.throw) { e.thrT -= dt; if (e.thrT <= 0) { e.thrT = cd(A.throw); throwCrumbs(e, e.boss === 'dev' ? 5 : 3); } }
    if (A.fire) { e.fireT -= dt; if (e.fireT <= 0 && e.dashState !== 2) { e.fireT = cd(A.fire); shootFire(e, A); } }
    if (A.blink) { e.blkT -= dt; if (e.blkT <= 0) { e.blkT = cd(A.blink); blinkBoss(e); } }
    if (A.quiz) { e.qT -= dt; if (e.qT <= 0) { e.qT = cd(A.quiz); openQuiz(e); } }
    // yeri sarsma: önce yerde halka belirir, sonra boss çarpar
    if (A.stomp && e.dashState === 0) {
      e.stompT -= dt;
      if (e.stompState === 0 && e.stompT <= 0) { e.stompState = 1; e.stompT = 0.85; Snd.tone(110, 0.5, 'sawtooth', 0.05, -40); }
      else if (e.stompState === 1 && e.stompT <= 0) { e.stompState = 0; e.stompT = cd(A.stomp); stompSlam(e); }
    }
  }

  // Atılma / hücum bitişi. Boynuzlu bosslar hücumdan sonra başı dönüp 1,5 sn sersemler.
  function endDash(e) {
    e.dashState = 0; e.dashT = e.A.dash * (e.enraged ? 0.75 : 1);
    if (e.A.horn) { e.daze = 1.5; addLabel(e.x, e.y - e.r - 24, 'Sersemledi!', '#2f9a6a', 24); }
  }

  // ---------- yangın: dokunan yanar ----------
  function addFire(x, y, r, life) {
    if (S.fires.length > 70) S.fires.shift();
    S.fires.push({ x, y, r, t: 0, life, seed: Math.random() * 50 });
  }
  function burnDamage(d) {
    if (S.mode !== 'play' || S.buffs.shield > 0) return;
    const ar = S.gm ? Math.min(60, S.gm.armor) : 0;
    const dmg = Math.max(1, Math.round(d * S.gm.burn * (1 - ar / 100)));
    S.hp = Math.max(0, S.hp - dmg); S.hurt = Math.max(S.hurt, 0.35);
    addLabel(S.px + rand(-10, 10), S.py - 74, MINUS + dmg, '#ff7a1a', 20);
    if (S.hp <= 0) playerDown();
  }
  function updateFires(dt) {
    const fx = S.px, fy = S.py + FOOT_DY;
    for (const f of S.fires) {
      f.t += dt;
      if (f.t < f.life && Math.hypot(fx - f.x, fy - f.y) < f.r + 14) {
        S.burnT = 2.2 * S.gm.burn;
        if (S.iframes <= 0) { damagePlayer(Math.round(6 * S.cfg.dmg)); if (S.mode !== 'play') return; }
      }
    }
    S.fires = S.fires.filter(f => f.t < f.life);
    // yanıyorsan can yavaş yavaş gider
    if (S.burnT > 0) {
      S.burnT -= dt; S.burnTick += dt;
      if (Math.random() < dt * 14) addPart('dot', S.px + rand(-14, 14), S.py - 30 + rand(-20, 10), rand(-20, 20), rand(-90, -40), 0.4, Math.random() < 0.5 ? '#ff8a1a' : '#ffd23a', rand(2, 4));
      if (S.burnTick >= 0.5) { S.burnTick = 0; burnDamage(Math.round(2 * S.cfg.dmg) + 1); }
    } else S.burnTick = 0;
  }

  // Ateş topları: oyuncuya doğru, birkaçı yelpaze hâlinde
  function shootFire(e, A) {
    const n = (A.fireN || 1) + (e.enraged ? 2 : 0), a0 = Math.atan2(S.py - 20 - e.y, S.px - e.x);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i - (n - 1) / 2) * 0.27;
      S.bullets.push({ type: 'fire', color: A.fireColor || '#ff7a1a', x: e.x, y: e.y, vx: Math.cos(a) * 270, vy: Math.sin(a) * 270, life: 4.5, rot: rand(0, 6) });
    }
    for (let k = 0; k < 8; k++) { const a = a0 + rand(-0.6, 0.6); addPart('dot', e.x, e.y, Math.cos(a) * rand(80, 200), Math.sin(a) * rand(80, 200), 0.35, A.fireColor || '#ff8a1a', rand(3, 5)); }
    Snd.noise(0.2, 0.06, 900); Snd.tone(300, 0.15, 'sawtooth', 0.04, 200);
  }

  // Yer sarsma: halka içindekiler hasar alır ve itilir
  function stompSlam(e) {
    S.shake = Math.max(S.shake, 18);
    Snd.noise(0.3, 0.1, 300); Snd.tone(90, 0.3, 'sawtooth', 0.08, -30);
    addPart('ring', e.x, e.y + 20, 0, 0, 0.55, '#8a8580', 10, { grow: STOMP_R });
    for (let k = 0; k < 14; k++) { const a = rand(0, Math.PI * 2); addPart('crumb', e.x, e.y + 20, Math.cos(a) * rand(80, 260), Math.sin(a) * rand(80, 260) - 140, rand(0.5, 0.9), '#b8aea0', rand(4, 8)); }
    const dx = S.px - e.x, dy = S.py + FOOT_DY - e.y - 20, d = Math.hypot(dx, dy);
    if (d < STOMP_R) {
      S.pvx += dx / (d || 1) * 520; S.pvy += dy / (d || 1) * 520;
      S.iframes = 0; damagePlayer(Math.round(contactDamage(e) * 1.2));
    }
  }

  function summonMinions(e) {
    const n = e.boss === 'dev' ? 4 : 3;
    const maxV = Math.max(3, Math.round(4 * S.cfg.mult));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const at = { x: e.x + Math.cos(a) * (e.r + 40), y: e.y + Math.sin(a) * (e.r + 40) };
      spawnEnemy((Math.random() < 0.5 ? -1 : 1) * randi(1, maxV), at, { minion: true });
    }
    addLabel(e.x, e.y - e.r - 20, 'Gelin!', '#2f9a6a', 26);
  }

  function throwCrumbs(e, n) {
    const a0 = Math.atan2(S.py - 20 - e.y, S.px - e.x);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i - (n - 1) / 2) * 0.22;
      S.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 4, rot: rand(0, 6) });
    }
    Snd.poof();
  }

  function blinkBoss(e) {
    burst(e.x, e.y, 14, '#6b6b72');
    const p = spawnPos(220);
    e.x = p.x; e.y = p.y; e.vx = 0; e.vy = 0;
    burst(e.x, e.y, 14, '#6b6b72');
    Snd.poof();
  }

  function updateBullets(dt) {
    const cx = S.px, cy = S.py - 20;
    for (const b of S.bullets) {
      b.life -= dt; b.rot += dt * 8;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.type === 'fire' && Math.random() < dt * 40) addPart('dot', b.x, b.y, rand(-30, 30), rand(-30, 30), 0.35, b.color, rand(2, 4));
      if (Math.hypot(b.x - cx, b.y - cy) < 26) {
        b.life = 0;
        if (b.type === 'fire') { S.burnT = 2.2 * S.gm.burn; damagePlayer(Math.round(10 * S.cfg.dmg)); burst(b.x, b.y, 8, b.color); }
        else damagePlayer(Math.round(8 * S.cfg.dmg));
        if (S.mode !== 'play') break;
      }
      if (!onScreen(b, 40)) b.life = 0;
    }
    S.bullets = S.bullets.filter(b => b.life > 0);
  }

  // ---------- öğretmen silgi: hesap makinesi sorusu ----------
  function makeQuestion(s) {
    const r = Math.random();
    let a, b, c, text, ans;
    if (s <= 8) {
      a = randi(2, 9 + Math.ceil(s / 2) * 2); b = randi(1, 9);
      if (r < 0.5) { text = `${a} + ${b}`; ans = a + b; } else { if (b > a) [a, b] = [b, a]; text = `${a} ${MINUS} ${b}`; ans = a - b; }
    } else if (s <= 30) {
      if (r < 0.55) { a = randi(2, 9); b = randi(2, 9); text = `${a} × ${b}`; ans = a * b; }
      else { a = randi(11, 60); b = randi(5, 39); if (r < 0.8) { text = `${a} + ${b}`; ans = a + b; } else { if (b > a) [a, b] = [b, a]; text = `${a} ${MINUS} ${b}`; ans = a - b; } }
    } else if (s <= 60) {
      if (r < 0.4) { a = randi(3, 12); b = randi(3, 12); text = `${a} × ${b}`; ans = a * b; }
      else if (r < 0.7) { b = randi(2, 9); ans = randi(2, 12); a = b * ans; text = `${a} ÷ ${b}`; }
      else { a = randi(20, 99); b = randi(20, 99); text = `${a} ${MINUS} ${b}`; ans = a - b; }
    } else {
      if (r < 0.35) { a = randi(3, 12); b = randi(3, 12); c = randi(2, 30); text = `${a} × ${b} ${MINUS} ${c}`; ans = a * b - c; }
      else if (r < 0.65) { a = randi(-20, 20); b = randi(-20, 20); text = `${fmt(a)} + (${fmt(b)})`; ans = a + b; }
      else { b = randi(3, 12); ans = randi(-12, 12); a = b * ans; text = `${fmt(a)} ÷ ${b}`; }
    }
    return { text, ans };
  }

  function openQuiz(e) {
    if (S.mode !== 'play') return;
    const q = makeQuestion(S.stage);
    const time = quizTime(S.stage);
    S.quiz = { q, boss: e, time, left: time, input: '' };
    setMode('quiz');
    S.pointer.down = false; S.keyFire = false; S.keys = {}; S.stick = null; S.aimTouch = null;
    $('qText').textContent = `${q.text} =`;
    $('qInput').textContent = '';
    $('qBar').style.width = '100%';
    showOverlay('quiz');
    Snd.quiz();
  }

  function quizKey(k) {
    const Q = S.quiz;
    if (!Q || S.mode !== 'quiz') return;
    if (k === 'ok') { if (Q.input !== '' && Q.input !== MINUS) resolveQuiz(+Q.input.replace(MINUS, '-') === Q.q.ans); return; }
    if (k === 'back') Q.input = Q.input.slice(0, -1);
    else if (k === '-') Q.input = Q.input.startsWith(MINUS) ? Q.input.slice(1) : MINUS + Q.input;
    else if (/^[0-9]$/.test(k) && Q.input.replace(MINUS, '').length < 5) Q.input += k;
    $('qInput').textContent = Q.input;
  }

  function updateQuiz(dt) {
    const Q = S.quiz;
    if (!Q) return;
    Q.left -= dt;
    $('qBar').style.width = `${Math.max(0, Q.left / Q.time) * 100}%`;
    if (Q.left <= 0) resolveQuiz(false, true);
  }

  function resolveQuiz(ok, timeout) {
    const Q = S.quiz;
    if (!Q) return;
    S.quiz = null;
    showOverlay(null);
    setMode('play');
    const e = Q.boss;
    if (ok) {
      Snd.right();
      if (!e.dead) {
        const cut = Math.max(1, Math.round(Math.abs(e.v0) * 0.1));
        const nv = Math.abs(e.value) <= cut ? 0 : e.value - Math.sign(e.value) * cut;
        e.prev = e.value; e.value = nv; e.change = 1; e.pop = 1; e.flash = 1;
        if (nv === 0) killEnemy(e);
      }
      popup(S.px, S.py - 110, [{ text: 'DOĞRU!', color: '#2f9a6a', size: 40, font: NUM_FONT }, { text: `${Q.q.text} = ${fmt(Q.q.ans)}`, color: INK, size: 22, font: NUM_FONT }], 1.4);
    } else {
      Snd.wrong();
      if (!e.dead) { const heal = Math.round(Math.abs(e.v0) * 0.1); e.value += Math.sign(e.value || e.v0) * heal; e.pop = 1; }
      popup(S.px, S.py - 110, [{ text: timeout ? 'SÜRE BİTTİ!' : 'YANLIŞ!', color: RED, size: 40, font: NUM_FONT }, { text: `${Q.q.text} = ${fmt(Q.q.ans)}`, color: INK, size: 22, font: NUM_FONT }], 1.6);
      S.iframes = 0;
      damagePlayer(Math.round(15 * S.cfg.dmg));
    }
    S.iframes = Math.max(S.iframes, 1.0);
  }

  // ---------- şifacı: +1 aurası ----------
  const HEAL_R = 170;
  function healAura(h) {
    h.healPulse = 1;
    for (const o of S.enemies) {
      if (o === h || o.dead || o.trap || o.undef || o.fact || o.write < 1 || o.value === 0 || (o.base && o.exp)) continue;
      if (Math.hypot(o.x - h.x, o.y - h.y) > HEAL_R) continue;
      o.prev = o.value; o.value += Math.sign(o.value); o.pop = Math.max(o.pop, 0.5);
      if (!o.boss) o.r = enemyRadius(o);
      addLabel(o.x, o.y - o.r * 0.6, '+1', '#2f9a6a', 20);
    }
    Snd.tone(520, 0.1, 'sine', 0.03, 120);
  }

  // ---------- harita: cetveller ve pergel ----------
  const FOOT_DY = 44;                    // çöp adamın ayak noktası (gövdeye göre)
  const RULER_L = 210, RULER_HW = 12, RULER_UP = 0.62, RULER_WOBBLE = 1.35;   // devrilmeden önce 1.35 sn sallanır
  const COMPASS_ZONE = 58, COMPASS_NEED = 10, COMPASS_R = 150, COMPASS_ON = 8, COMPASS_COOL = 15;
  const compassNeed = () => (S.gm && S.gm.usta >= 1 ? 7 : COMPASS_NEED);   // harita ustası: 7 sn

  const STAPLE_TRIG = 80, STAPLE_COUNT = 4, STAPLE_R = 280, STAPLE_COOL = 20;
  const CHUNK = 640;

  // Sonsuz harita: oyuncunun çevresindeki her yeni parçaya cetvel, pergel ve zımba serpiştirilir.
  function genChunks() {
    const cx = Math.floor(S.px / CHUNK), cy = Math.floor(S.py / CHUNK);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const key = gx + ',' + gy;
      if (S.chunks[key]) continue;
      S.chunks[key] = true;
      fillChunk(gx, gy);
    }
  }
  function fillChunk(gx, gy) {
    const objs = [...S.rulers, ...S.compasses, ...S.staplers];
    const spot = (gap) => {
      for (let k = 0; k < 30; k++) {
        const x = gx * CHUNK + rand(60, CHUNK - 60), y = gy * CHUNK + rand(60, CHUNK - 60);
        if (Math.hypot(x - S.px, y - S.py - FOOT_DY) < 220) continue;
        if (objs.some(o => Math.hypot(o.x - x, o.y - y) < gap)) continue;
        const o = { x, y }; objs.push(o); return o;
      }
      return null;
    };
    const nR = (S.stage === 1 ? randi(0, 1) : randi(1, 2)) + S.cfg.objR;
    for (let k = 0; k < nR; k++) { const p = spot(190); if (p) S.rulers.push(Object.assign(p, { state: 'up', t: 0, dir: 0, f: 0 })); }
    if (S.stage >= 2 && Math.random() < 0.4 + S.cfg.objC) { const p = spot(260); if (p) S.compasses.push(Object.assign(p, { prog: 0, state: 'idle', t: 0, ang: 0, tick: 0 })); }
    if (Math.random() < (S.stage === 1 ? 0.25 : 0.4) + S.cfg.objS) { const p = spot(240); if (p) S.staplers.push(Object.assign(p, { state: 'idle', t: 0, arm: 0 })); }
  }

  function setupMap() {
    S.rulers = []; S.compasses = []; S.staplers = []; S.chains = []; S.chunks = {};
    updateCamera(0, true);
    genChunks();
  }

  const rulerTip = rl => ({ x: rl.x + Math.cos(rl.dir) * RULER_L, y: rl.y + Math.sin(rl.dir) * RULER_L });
  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    const t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1);
    const qx = ax + vx * t, qy = ay + vy * t;
    return { d: Math.hypot(px - qx, py - qy), qx, qy };
  }
  // Daireyi (o.x, o.y, r) yatık cetvelin dışına iter
  function collideRuler(rl, o, r) {
    const tip = rulerTip(rl);
    const c = segDist(o.x, o.y, rl.x, rl.y, tip.x, tip.y), min = r + RULER_HW;
    if (c.d >= min) return false;
    let nx, ny;
    if (c.d > 0.01) { nx = (o.x - c.qx) / c.d; ny = (o.y - c.qy) / c.d; }
    else { nx = -Math.sin(rl.dir); ny = Math.cos(rl.dir); }
    o.x = c.qx + nx * min; o.y = c.qy + ny * min;
    if (o.vx !== undefined) { const dot = o.vx * nx + o.vy * ny; if (dot < 0) { o.vx -= nx * dot; o.vy -= ny * dot; } }
    return { nx, ny };
  }

  function updateRulers(dt) {
    const fx = S.px, fy = S.py + FOOT_DY;
    for (const rl of S.rulers) {
      rl.t += dt;
      if (rl.state === 'up') {
        // önünden (aşağısından) geçince sana doğru devrilir
        const dx = fx - rl.x, dy = fy - rl.y;
        if (dy > -6 && Math.hypot(dx, dy) < RULER_L * 0.92) {
          rl.state = 'wobble'; rl.t = 0; rl.dir = Math.atan2(dy, dx);
          Snd.tone(200, 0.15, 'square', 0.03, -40);
        }
      } else if (rl.state === 'wobble') {
        if (rl.t > RULER_WOBBLE) { rl.state = 'fall'; rl.t = 0; }
      } else if (rl.state === 'fall') {
        rl.f = Math.min(1, rl.t / 0.38);
        if (rl.f >= 1) landRuler(rl);
      }
    }
  }

  function landRuler(rl) {
    rl.state = 'down'; rl.f = 1;
    const tip = rulerTip(rl);
    S.shake = Math.max(S.shake, 10);
    Snd.noise(0.25, 0.09, 500); Snd.tone(110, 0.2, 'sawtooth', 0.06, -40);
    for (let k = 0; k <= 8; k++) {
      const x = lerp(rl.x, tip.x, k / 8), y = lerp(rl.y, tip.y, k / 8);
      addPart('dot', x, y, rand(-80, 80), rand(-80, 80), 0.4, '#b08a3e', rand(2, 3.5));
    }
    // altında kalan oyuncu dışarı itilir ve hasar alır
    const foot = { x: S.px, y: S.py + FOOT_DY };
    const c = segDist(foot.x, foot.y, rl.x, rl.y, tip.x, tip.y);
    if (c.d < RULER_HW + 22) {
      const hit = collideRuler(rl, foot, 30);
      S.px = foot.x; S.py = foot.y - FOOT_DY;
      if (hit) { S.pvx = hit.nx * 420; S.pvy = hit.ny * 420; }
      if (S.gm.usta < 2) {
        S.iframes = 0;
        damagePlayer(Math.round(16 * S.cfg.dmg));
        if (S.mode !== 'play') return;
      }
    }
    for (const e of S.enemies) if (!e.dead) collideRuler(rl, e, e.boss ? e.r * 0.7 : e.r * 0.8);
  }

  function updateCompass(dt) {
    for (const C of S.compasses) {
      C.t += dt;
      const fx = S.px, fy = S.py + FOOT_DY, inZone = Math.hypot(fx - C.x, fy - C.y) < COMPASS_ZONE;
      if (C.state === 'idle') {
        C.prog = inZone ? C.prog + dt : Math.max(0, C.prog - dt * 2);
        if (C.prog >= compassNeed()) {
          C.state = 'draw'; C.t = 0; C.prog = 0; C.tick = 0;
          Snd.levelUp();
          popup(C.x, C.y - 90, [{ text: 'Pergel çiziyor!', color: '#0f7f8f', size: 30, font: NUM_FONT }], 1.3);
        }
      } else if (C.state === 'draw') {
        C.ang = (C.t / 0.9) * Math.PI * 2;
        if (C.t >= 0.9) { C.state = 'on'; C.t = 0; C.ang = 0; }
      } else if (C.state === 'on') {
        C.ang += dt * 5;
        C.tick += dt;
        // çemberin içindekiler her saniye 5 değer sıfıra yaklaşır
        while (C.tick >= 1) {
          C.tick -= 1;
          for (const e of S.enemies) if (Math.hypot(e.x - C.x, e.y - C.y) < COMPASS_R + (e.boss ? e.r * 0.4 : 0)) nudge(e, 5);
          Snd.tone(660, 0.08, 'sine', 0.04, -200);
        }
        if (C.t >= COMPASS_ON) { C.state = 'cool'; C.t = 0; }
      } else if (C.state === 'cool' && C.t >= COMPASS_COOL) {
        Object.assign(C, { state: 'idle', t: 0, prog: 0 });
      }
    }
  }

  // ---------- zımba: yanından geçince 4 sn sayar, sonra çevredeki sayıları birbirine zımbalar ----------
  function updateStaplers(dt) {
    const fx = S.px, fy = S.py + FOOT_DY;
    for (const st of S.staplers) {
      st.t += dt;
      if (st.state === 'idle') {
        if (Math.hypot(fx - st.x, fy - st.y) < STAPLE_TRIG) { st.state = 'count'; st.t = 0; st.last = STAPLE_COUNT + 1; }
      } else if (st.state === 'count') {
        const n = Math.ceil(STAPLE_COUNT - st.t);
        if (n !== st.last && n > 0) { st.last = n; Snd.tone(880 - n * 80, 0.07, 'square', 0.04); }
        if (st.t >= STAPLE_COUNT) { st.state = 'slam'; st.t = 0; st.done = false; }
      } else if (st.state === 'slam') {
        if (!st.done && st.t >= 0.28) { st.done = true; stapleEnemies(st); }
        if (st.t >= 0.9) { st.state = 'cool'; st.t = 0; }
      } else if (st.state === 'cool' && st.t >= STAPLE_COOL) { st.state = 'idle'; st.t = 0; }
    }
  }

  function stapleEnemies(st) {
    S.shake = Math.max(S.shake, 14);
    Snd.noise(0.15, 0.1, 3000); Snd.tone(1400, 0.06, 'square', 0.06, -900); Snd.tone(180, 0.18, 'sawtooth', 0.06, -60, 0.04);
    addPart('ring', st.x, st.y, 0, 0, 0.6, '#7d8590', 10, { grow: STAPLE_R });
    addPart('label', st.x, st.y - 70, 0, -50, 0.9, INK, 44, { text: 'ÇAT!' });
    const pool = S.enemies.filter(e => !e.dead && !e.boss && !e.trap && !e.undef && !e.chain && e.write >= 1 && Math.hypot(e.x - st.x, e.y - st.y) < STAPLE_R);
    if (pool.length < 2) { addLabel(st.x, st.y - 110, pool.length ? 'Tek kişi zımbalanmaz!' : 'Kimse yok!', '#8a8580', 22); return; }
    // tek sıra: oyuncuya en yakını başa geçer, gerisi en yakın komşu sırasıyla dizilir
    pool.sort((a, b) => Math.hypot(a.x - S.px, a.y - S.py) - Math.hypot(b.x - S.px, b.y - S.py));
    const line = [pool.shift()];
    while (pool.length) {
      const last = line[line.length - 1];
      let bi = 0, bd = Infinity;
      pool.forEach((e, i) => { const d = Math.hypot(e.x - last.x, e.y - last.y); if (d < bd) { bd = d; bi = i; } });
      line.push(pool.splice(bi, 1)[0]);
    }
    const chain = { members: line, t: 0 };
    S.chains.push(chain);
    for (const e of line) {
      e.chain = chain; e.pop = 1;
      // zımba teli zımbadan sayıya uçar
      for (let k = 0; k < 3; k++) addPart('line', st.x, st.y - 20, (e.x - st.x) * rand(2, 3), (e.y - st.y) * rand(2, 3), 0.25, '#7d8590', 2.5);
    }
    popup(st.x, st.y - 120, [{ text: `${line.length} sayı zımbalandı!`, color: '#5b6b8a', size: 28, font: NUM_FONT }, { text: 'tek sıra · %50 yavaş', color: INK, size: 20, font: UI_FONT }], 1.5);
  }

  function updateChains() {
    for (const c of S.chains) {
      c.t += 1;
      c.members = c.members.filter(e => !e.dead);
      if (c.members.length < 2) { for (const e of c.members) e.chain = null; c.members = []; }
    }
    S.chains = S.chains.filter(c => c.members.length);
  }

  // ---------- dalga süresi ----------
  const waveDuration = (s, w) => { const c = stageCfg(s); return Math.round(clamp(30 - (c.e - 1) * 0.9 - (w - 1) * 0.7, 10, 30) * c.wtime / DIFF); };
  function waveTimeUp() {
    // eski dalganın sayıları 2× hızlanır, yeni dalga hemen gelir
    let n = 0;
    for (const e of S.enemies) if (!e.dead && !e.trap && !e.rage && !e.boss) { e.rage = true; e.spd *= 2; n++; }
    const carry = S.spawnQueue.map(q => Object.assign({}, q, { rage: true, wave: S.wave }));
    startWave(n + carry.length > 0);
    S.spawnQueue = carry.concat(S.spawnQueue);
  }

  // ---------- çanta: ayakkabı, silgi, kalem ----------
  // 7 nadirlik; her eşya tipi her nadirlikte çıkabilir, nadirlik arttıkça etkisi güçlenir.
  // Oranlar 25:20:15:10:5:3:1 oranının %100'e ölçeklenmiş hâli.
  const ITEM_DROP_RATE = 0.03;
  const RARITY = [
    { name: 'Dandik', color: '#8b6d4b', w: 31.6, k: 0.6, price: 15 },
    { name: 'Sıradan', color: '#7d776f', w: 25.3, k: 0.8, price: 30 },
    { name: 'Sıradışı', color: '#2f9a6a', w: 19.0, k: 1.0, price: 60 },
    { name: 'Nadir', color: '#2f6fd1', w: 12.7, k: 1.25, price: 120 },
    { name: 'Epik', color: '#8e44d8', w: 6.3, k: 1.5, price: 250 },
    { name: 'Efsanevi', color: '#e07b1a', w: 3.8, k: 1.8, price: 500 },
    { name: 'Mitik', color: '#d4a20a', w: 1.3, k: 2.2, price: 1000 },
  ];
  const SELL_RATE = 0.3;                       // satış fiyatı = alış fiyatının %30'u
  const PEN_POW = [0, 0, 1, 1, 2, 3, 4];       // kalemin nadirliğe göre − ve + güç bonusu
  const PEN_DIV = [0, 0, 0, 1, 1, 1, 2];       // ÷ bölen bonusu
  const ERASER_W = 12;                         // beyaz silginin Sıradışı hasar azaltması (%)
  function upgradeWeapon(i) { if (S.wlv[i] < MAX_WLV) { S.wlv[i]++; return true; } return false; }
  const r1 = v => Math.round(v * 10) / 10;
  // slot: shoe | eraser | pen. stats(q) nadirliğe göre etkiyi döndürür.
  const ITEM_TYPES = [
    { id: 'spor', slot: 'shoe', name: 'Spor ayakkabı', info: 'Hızlı koşturur', stats: q => ({ spd: r1(15 * RARITY[q].k) }) },
    { id: 'kosele', slot: 'shoe', name: 'Kösele ayakkabı', info: 'Az hız, daha çok eşya düşer', stats: q => ({ spd: r1(6 * RARITY[q].k), drop: r1(1 * RARITY[q].k) }) },
    { id: 'bot', slot: 'shoe', name: 'Bot', info: 'Çok az hız, hasar azaltır', stats: q => ({ spd: r1(3 * RARITY[q].k), armor: r1(5 * RARITY[q].k) }) },
    { id: 'hamur', slot: 'eraser', name: 'Hamur silgi', info: 'Hasar aldıkça şişer, 5. darbede küçülür', stats: q => ({ putty: r1(ERASER_W * RARITY[q].k) }) },
    { id: 'beyaz', slot: 'eraser', name: 'Beyaz silgi', info: 'Ortalama hasar azaltma', stats: q => ({ armor: r1(ERASER_W * RARITY[q].k) }) },
    { id: 'kaucuk', slot: 'eraser', name: 'Kauçuk silgi', info: 'En iyi koruma, ama yavaşlatır', stats: q => ({ armor: r1(ERASER_W * 1.4 * RARITY[q].k), spd: -10 }) },
    { id: 'kursun', slot: 'pen', name: 'Kurşun kalem', info: 'Normal saldırı, normal hız', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q] }) },
    { id: 'uclu05', slot: 'pen', name: 'Uçlu kalem 0.5', info: 'Az hasar, çok hızlı atış, az itme', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], scale: 0.6, cd: 0.55, kb: 0.5 }) },
    { id: 'uclu07', slot: 'pen', name: 'Uçlu kalem 0.7', info: 'Çok hasar, yavaş atış, biraz fazla itme', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], scale: 1.5, cd: 1.5, kb: 1.3 }) },
    { id: 'tukenmez', slot: 'pen', name: 'Tükenmez kalem', info: 'Vurduğunu 3 sn yavaşlatır', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], slow: 3 }) },
    { id: 'dolma', slot: 'pen', name: 'Dolma kalem', info: 'Mürekkep atar, yere leke bırakır; lekedekiler her sn hasar alır', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], ink: 1 }) },
    { id: 'fosforlu', slot: 'pen', name: 'Fosforlu kalem', info: 'Renkli atış; boyadığı sayı 2× hasar alır', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], paint: 1 }) },
    { id: 'firca', slot: 'pen', name: 'Fırça uçlu kalem', info: 'Boya sıçratır; hasarın %50\'sini etrafındaki sayılara verir', stats: q => ({ pow: PEN_POW[q], div: PEN_DIV[q], splash: 50 }) },
    // hesap makineleri: bomba gibi atılır, patlama alanındaki sayıları sıfıra yaklaştırır
    { id: 'cep', slot: 'calc', name: 'Cep hesap makinesi', info: 'Dengeli: orta güç, orta alan', stats: q => ({ calc: { pow: Math.round(20 * RARITY[q].k), r: 150, cd: 20 } }) },
    { id: 'bilimsel', slot: 'calc', name: 'Bilimsel hesap makinesi', info: 'Önce ÷2 uygular, sonra sıfıra yaklaştırır', stats: q => ({ calc: { pow: Math.round(12 * RARITY[q].k), r: 140, cd: 24, half: true } }) },
    { id: 'grafik', slot: 'calc', name: 'Grafik hesap makinesi', info: 'Çok güçlü ve geniş, ama yavaş dolar', stats: q => ({ calc: { pow: Math.round(32 * RARITY[q].k), r: 190, cd: 32 } }) },
    // yapışkan notlar: 3 yuva, her biri tek bir küçük etki
    { id: 'not_xp', slot: 'note', name: 'XP notu', note: '#ffe066', sym: 'XP', info: 'Daha çok XP', stats: q => ({ xp: r1(6 * RARITY[q].k) }) },
    { id: 'not_boss', slot: 'note', name: 'Boss notu', note: '#ffb3c7', sym: 'B', info: 'Bosslara daha çok hasar', stats: q => ({ bossDmg: r1(6 * RARITY[q].k) }) },
    { id: 'not_para', slot: 'note', name: 'Para notu', note: '#b9f0b0', sym: '₺', info: 'Daha çok para', stats: q => ({ money: r1(8 * RARITY[q].k) }) },
    { id: 'not_can', slot: 'note', name: 'Can notu', note: '#bcd9ff', sym: '♥', info: 'Dalga sonunda ek can', stats: q => ({ waveHeal: Math.round(4 * RARITY[q].k) }) },
    { id: 'not_mermi', slot: 'note', name: 'Mermi notu', note: '#ffc58a', sym: '÷', info: '÷ daha hızlı dolar', stats: q => ({ regenPct: r1(8 * RARITY[q].k) }) },
    { id: 'not_kombo', slot: 'note', name: 'Kombo notu', note: '#d8c2ff', sym: '10', info: 'Tek/çift kombosu daha kısa', stats: q => ({ combo: q >= 5 ? 2 : 1 }) },
  ];
  // İsimli setler: ayakkabı + silgi + kalem (nadirlik fark etmez)
  const SETS = [
    { id: 'sinav', name: 'Sınav seti', parts: ['bot', 'beyaz', 'uclu07'], txt: '+%8 az hasar, ÷ +1', apply: m => { m.armor += 8; m.pow[2] += 1; } },
    { id: 'kosu', name: 'Koşu seti', parts: ['spor', 'hamur', 'uclu05'], txt: '+%10 hız, atış %10 hızlı', apply: m => { m.spd += 10; m.cd *= 0.9; } },
    { id: 'murekkep', name: 'Mürekkep seti', parts: ['bot', 'kaucuk', 'dolma'], txt: 'leke 8 sn kalır, +%5 az hasar', apply: m => { m.inkLife = 8; m.armor += 5; } },
    { id: 'ressam', name: 'Ressam seti', parts: ['spor', 'beyaz', 'firca'], txt: 'sıçrama %75', apply: m => { m.splash = 75; } },
    { id: 'fosforlu', name: 'Fosforlu set', parts: ['kosele', 'beyaz', 'fosforlu'], txt: '+%1 eşya şansı, +%10 XP', apply: m => { m.drop += 1; m.xp += 10; } },
    { id: 'tukenmez', name: 'Tükenmez seti', parts: ['kosele', 'hamur', 'tukenmez'], txt: 'yavaşlatma 5 sn, +%5 hız', apply: m => { m.slow = 5; m.spd += 5; } },
  ];
  const setOf = type => SETS.filter(st => st.parts.includes(type));
  const TYPE_BY = Object.fromEntries(ITEM_TYPES.map(t => [t.id, t]));
  const SLOTS = [['shoe', 'Ayakkabı'], ['eraser', 'Silgi'], ['pen', 'Kalem']];
  const CATS = SLOTS.concat([['calc', 'Hesap m.'], ['note', 'Not']]);   // çanta sekmeleri ve kantin vitrini
  const NOTE_N = 3;
  const itemName = it => `${RARITY[it.r].name} ${TYPE_BY[it.type].name}`;
  const SHOP_MARKUP = 1.2;                     // kantin alış fiyatları +%20
  const itemPrice = it => Math.round(RARITY[it.r].price * SHOP_MARKUP);
  const sellPrice = it => Math.max(1, Math.round(RARITY[it.r].price * SELL_RATE));
  function statsText(it) {
    const st = TYPE_BY[it.type].stats(it.r), t = [];
    if (st.spd) t.push(`${st.spd > 0 ? '+' : ''}%${st.spd} hız`);
    if (st.drop) t.push(`+%${st.drop} eşya şansı`);
    if (st.armor) t.push(`%${st.armor} az hasar`);
    if (st.putty) t.push(`%${r1(st.putty * 0.5)} → %${r1(st.putty * 1.5)} az hasar`);
    if (st.pow) t.push(`− + güç +${st.pow}`);
    if (st.div) t.push(`÷ +${st.div}`);
    if (st.splash) t.push(`%${st.splash} hasar etrafa`);
    if (st.calc) t.push(`güç ${st.calc.pow}${st.calc.half ? ' (önce ÷2)' : ''} · alan ${st.calc.r} · ${st.calc.cd} sn`);
    if (st.xp) t.push(`+%${st.xp} XP`);
    if (st.bossDmg) t.push(`bosslara +%${st.bossDmg} hasar`);
    if (st.money) t.push(`+%${st.money} para`);
    if (st.waveHeal) t.push(`dalga sonunda +${st.waveHeal} can`);
    if (st.regenPct) t.push(`÷ %${st.regenPct} hızlı dolar`);
    if (st.combo) t.push(`kombo ${COMBO_GOAL - st.combo} öldürme`);
    return t.join(' · ');
  }
  // Kayıt: save.bag = [{ uid, type, r }], save.equip = { shoe, eraser, pen } (uid)
  const bagItem = uid => (save.bag || []).find(it => it.uid === uid);
  function addToBag(type, r) {
    const it = { uid: save.nextUid++, type, r };
    save.bag.push(it);
    return it;
  }
  const equipped = slot => bagItem(save.equip[slot]);
  const equippedNotes = () => save.equip.notes.map(bagItem);
  const isEquipped = uid => [save.equip.shoe, save.equip.eraser, save.equip.pen, save.equip.calc].includes(uid) || save.equip.notes.includes(uid);
  // Kuşanılan ayakkabı + silgi + kalem bir set oluşturuyor mu?
  function activeSet() {
    const types = SLOTS.map(([sl]) => (equipped(sl) || {}).type);
    return SETS.find(st => st.parts.every(pt => types.includes(pt))) || null;
  }
  // Kuşanılan eşyaların toplam etkisi
  function gearMods() {
    const m = {
      pow: [0, 0, 0], spd: 0, drop: 0, armor: 0, putty: 0, scale: 1, cd: 1, kb: 1, slow: 0, ink: 0, paint: 0, splash: 0, pen: 'kursun', eraser: null, shoe: null,
      // yetenek, not ve set etkileri (yetenekler applySkills ile eklenir)
      dbl: 0, ammoCap: AMMO_CAP, regen: AMMO_REGEN, regenMul: 1, bossCap: 0.12, red: false, hpMul: 1, burn: 1, dash: false,
      magnet: 1, money: 0, usta: 0, revive: false, xp: 0, bossDmg: 0, waveHeal: 0, combo: 0, inkLife: INK_LIFE,
    };
    const items = SLOTS.map(([slot]) => equipped(slot)).concat([equipped('calc')], equippedNotes());
    for (const it of items) {
      if (!it) continue;
      const T = TYPE_BY[it.type];
      if (T.slot !== 'note') m[T.slot] = it.type;
      const st = T.stats(it.r);
      if (st.pow) { m.pow[0] += st.pow; m.pow[1] += st.pow; }
      if (st.div) m.pow[2] += st.div;
      for (const k of ['spd', 'drop', 'armor', 'putty', 'slow', 'ink', 'paint', 'splash', 'xp', 'bossDmg', 'money', 'waveHeal', 'combo']) if (st[k]) m[k] += st[k];
      for (const k of ['scale', 'cd', 'kb']) if (st[k]) m[k] *= st[k];
      if (st.regenPct) m.regenMul *= 1 - st.regenPct / 100;
      if (st.calc) m.calc = Object.assign({ type: it.type, r: it.r }, st.calc);
    }
    const set = activeSet();
    if (set) { set.apply(m); m.set = set; }
    return m;
  }
  const moveMul = () => Math.max(0.5, 1 + S.gm.spd / 100);
  const fireMul = () => S.gm.cd;
  // Bölüm başında kuşanılan eşyaları uygula
  function applyGear() {
    S.gm = applySkills(gearMods());
    S.gm.regen *= S.gm.regenMul;
    S.putty = 0;
    S.maxHp = S.hp = S.hpShown = Math.round((PLAYER_MAX_HP + HP_PER_LEVEL * (S.level - 1)) * S.gm.hpMul);
    S.ammoCap = S.gm.ammoCap; S.ammo[2] = S.ammoCap;
  }
  // Eski kayıt: önceki eşya sistemleri paraya çevrilir, herkese bir Sıradan kurşun kalem verilir
  function migrateSave() {
    let refund = 0;
    const OLD_R = { kursun: 0, bant: 0, murekkep: 0, tukenmez: 1, fosforlu: 1, ayakkabi: 1, kalkan: 1, dolma: 2, tiras: 2, kartus: 2, altindolma: 3, kalemlik: 3, pusula: 3 };
    if (save.perma) { for (const k in save.perma) refund += 25 * save.perma[k]; delete save.perma; }
    if (save.inv && !Array.isArray(save.bag)) { for (const k in save.inv) refund += 25 * ((OLD_R[k] || 0) + 1) * save.inv[k]; delete save.inv; }
    if (!Array.isArray(save.bag)) {
      save.bag = []; save.nextUid = 1;
      save.equip = { shoe: null, eraser: null, pen: null };
      save.equip.pen = addToBag('kursun', 1).uid;
    }
    save.equip = Object.assign({ shoe: null, eraser: null, pen: null, calc: null }, save.equip);
    if (!Array.isArray(save.equip.notes)) save.equip.notes = [];
    while (save.equip.notes.length < NOTE_N) save.equip.notes.push(null);
    delete save.equip.items;
    if (refund) { save.money += refund; save.refund = refund; }
    writeSave();
  }
  migrateSave();

  // Düşen eşya: tip eşit şansla, nadirlik tabloya göre
  function rollRarity(rng = Math.random) {
    let x = rng() * RARITY.reduce((a, r) => a + r.w, 0);
    for (let i = 0; i < RARITY.length; i++) { x -= RARITY[i].w; if (x < 0) return i; }
    return 0;
  }
  function dropGear(x, y, sure) {
    if (sure && S.endless && Math.random() < 0.5) return;   // sonsuz mod: kesin düşüşler de %50
    const type = ITEM_TYPES[randi(0, ITEM_TYPES.length - 1)].id, r = rollRarity();
    S.items.push({ x, y, type, r, t: 0, sure });   // düştüğü yerde kalır, kaybolmaz
    addPart('ring', x, y, 0, 0, 0.8, RARITY[r].color, 10, { grow: 60 + r * 15 });
    if (sure) addPart('ring', x, y, 0, 0, 0.7, '#d69a00', 10, { grow: 90 });
    for (let k = 0; k < 8 + r * 4; k++) { const a = rand(0, Math.PI * 2), sp = rand(80, 220); addPart('dot', x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.4, 0.8), RARITY[r].color, rand(2, 4)); }
    sure ? Snd.levelUp() : Snd.ammo();
  }
  const dropItem = (x, y) => dropGear(x, y, false);
  const dropPerma = (x, y) => dropGear(x, y, true);
  const dropRate = () => (ITEM_DROP_RATE + (S.gm ? S.gm.drop / 100 : 0)) * (S.endless ? 0.5 : 1);

  // ---------- başarımlar: sayaçlar ----------
  function stat(k, n = 1) {
    save.stats[k] = (save.stats[k] || 0) + n;
    achCheck();
  }

  // ---------- yetenek ağacı ----------
  // Üç dal: Kalem (saldırı), Kapak (savunma ve hareket), Çanta (ganimet ve harita).
  // Kademe maliyeti 1-1-2-2-3; imza yetenek 5 puan. Bir düğüm, gerektirdiği düğümde en az 1 kademe varsa açılır;
  // imza yetenek dalın bütün düğümlerinde en az 1 kademe ister.
  const SKILL_COST = [1, 1, 2, 2, 3], SIG_COST = 5;
  const pctTxt = v => `%${r1(v)}`;
  const SKILL_BRANCHES = [
    { id: 'kalem', name: 'Kalem', color: '#d43a2f', light: '#f7d3cf', nodes: [
      { id: 'keskin', name: 'Keskin uç', icon: '±', max: 5, x: 150, y: 515, req: null, fx: l => `− ve + gücü +${l}` },
      { id: 'cift', name: 'Çift vuruş', icon: '2×', max: 5, x: 92, y: 420, req: 'keskin', fx: l => `${pctTxt(4 * l)} şansla vuruş iki kez işler` },
      { id: 'dolum', name: 'Hızlı dolum', icon: '↺', max: 3, x: 196, y: 352, req: 'cift', fx: l => `÷ dolumu ${2 * l} sn kısa` },
      { id: 'yedek', name: 'Yedek mermi', icon: '÷', max: 3, x: 74, y: 312, req: 'cift', fx: l => `÷ kapasitesi +${l}` },
      { id: 'kirici', name: 'Boss kırıcı', icon: 'B', max: 5, x: 96, y: 208, req: 'yedek', fx: l => `Bosslarda ÷ sınırı ${pctTxt(12 + 3 * l)}` },
      { id: 'kirmizi', name: 'Kırmızı kalem', icon: '✎', max: 1, x: 150, y: 96, sig: true, fx: () => 'Her 10. atış ekrandaki en büyük sayıyı yarıya böler' },
    ] },
    { id: 'kapak', name: 'Kapak', color: '#2f6fd1', light: '#cfe0f7', nodes: [
      { id: 'kapak', name: 'Kalın kapak', icon: '♥', max: 5, x: 270, y: 500, req: null, fx: l => `En fazla can +${pctTxt(5 * l)}` },
      { id: 'hiz', name: 'Hız', icon: '»', max: 5, x: 270, y: 404, req: 'kapak', fx: l => `Hız +${pctTxt(4 * l)}` },
      { id: 'zirh', name: 'Zırh', icon: '▣', max: 5, x: 270, y: 308, req: 'hiz', fx: l => `${pctTxt(3 * l)} az hasar` },
      { id: 'yangin', name: 'Yangın direnci', icon: '∆', max: 3, x: 270, y: 212, req: 'zirh', fx: l => `Yanma süresi ve hasarı −${pctTxt(20 * l)}` },
      { id: 'atilma', name: 'Atılma', icon: '→', max: 1, x: 270, y: 96, sig: true, fx: () => `${IS_TOUCH ? 'Atıl butonu' : 'Shift'}: kısa atılma, atılırken hasar almazsın (3 sn bekleme)` },
    ] },
    { id: 'canta', name: 'Çanta', color: '#c98a00', light: '#f6e3b3', nodes: [
      { id: 'miknatis', name: 'XP mıknatısı', icon: '◎', max: 3, x: 390, y: 515, req: null, fx: l => `XP damlaları +${pctTxt(40 * l)} uzaktan gelir` },
      { id: 'sans', name: 'Eşya şansı', icon: '%', max: 5, x: 448, y: 420, req: 'miknatis', fx: l => `+${pctTxt(0.5 * l)} eşya düşme şansı` },
      { id: 'harclik', name: 'Harçlık', icon: '₺', max: 5, x: 466, y: 312, req: 'sans', fx: l => `+${pctTxt(10 * l)} para` },
      { id: 'usta', name: 'Harita ustası', icon: '⌖', max: 3, x: 444, y: 208, req: 'harclik',
        fx: l => ['Pergel 7 sn bekleyince çizer', 'Devrilen cetvel hasar vermez', 'Zımbalı sayılar %70 yavaş'].slice(0, l).join(' · ') || '—' },
      { id: 'kopya', name: 'Kopya kâğıdı', icon: '✦', max: 1, x: 390, y: 96, sig: true, fx: () => 'Bölümde bir kez, ölünce yarım canla dirilirsin' },
    ] },
  ];
  const SKILLS = SKILL_BRANCHES.flatMap(b => b.nodes.map(n => Object.assign(n, { branch: b })));
  const SKILL_BY = Object.fromEntries(SKILLS.map(n => [n.id, n]));
  const skLv = id => (save.skills && save.skills[id]) || 0;
  const skillCost = (n, lv) => (n.sig ? SIG_COST : SKILL_COST[lv]);
  const skillTotal = () => SKILLS.reduce((a, n) => a + (n.sig ? SIG_COST : SKILL_COST.slice(0, n.max).reduce((x, y) => x + y, 0)), 0);
  const spentSP = () => SKILLS.reduce((a, n) => { let s = 0; for (let k = 0; k < skLv(n.id); k++) s += skillCost(n, k); return a + s; }, 0);
  function skillOpen(n) {
    if (n.sig) return n.branch.nodes.every(o => o.sig || skLv(o.id) > 0);
    return !n.req || skLv(n.req) > 0;
  }
  function canBuySkill(n) { const lv = skLv(n.id); return lv < n.max && skillOpen(n) && save.sp >= skillCost(n, lv); }
  function buySkill(n) {
    if (!canBuySkill(n)) return false;
    save.sp -= skillCost(n, skLv(n.id));
    save.skills[n.id] = skLv(n.id) + 1;
    writeSave(); achCheck();
    return true;
  }
  const resetPrice = () => 200 * ((save.resets || 0) + 1);
  function resetSkills() {
    const back = spentSP();
    if (!back || save.money < resetPrice()) return false;
    save.money -= resetPrice(); save.resets = (save.resets || 0) + 1;
    save.sp += back; save.skills = {};
    writeSave();
    return true;
  }
  // Yeteneklerin oyun içi etkileri: S.gm'ye eklenir
  function applySkills(m) {
    m.pow[0] += skLv('keskin'); m.pow[1] += skLv('keskin');
    m.dbl = 0.04 * skLv('cift');
    m.ammoCap = AMMO_CAP + skLv('yedek');
    m.regen = Math.max(6, AMMO_REGEN - 2 * skLv('dolum'));
    m.bossCap = 0.12 + 0.03 * skLv('kirici');
    m.red = skLv('kirmizi') > 0;
    m.hpMul = 1 + 0.05 * skLv('kapak');
    m.spd += 4 * skLv('hiz');
    m.armor += 3 * skLv('zirh');
    m.burn = 1 - 0.2 * skLv('yangin');
    m.dash = skLv('atilma') > 0;
    m.magnet = 1 + 0.4 * skLv('miknatis');
    m.drop += 0.5 * skLv('sans');
    m.money += 10 * skLv('harclik');
    m.usta = skLv('usta');
    m.revive = skLv('kopya') > 0;
    return m;
  }

  function updateItems(dt) {
    const cx = S.px, cy = S.py + 20;
    for (const it of S.items) {
      it.t += dt;
      const d = Math.hypot(it.x - cx, it.y - cy);
      if (d < 46) {
        it.dead = true;
        const R = RARITY[it.r];
        addToBag(it.type, it.r); writeSave(); stat('items');
        popup(S.px, S.py - 120, [
          { text: R.name, color: R.color, size: 22, font: NUM_FONT },
          { text: TYPE_BY[it.type].name, color: R.color, size: 30, font: NUM_FONT },
          { text: 'Çantaya eklendi', color: INK, size: 20, font: UI_FONT },
        ], 1.8);
        burst(it.x, it.y, it.sure ? 20 : 12, it.sure ? '#d69a00' : R.color);
        it.sure ? Snd.win() : Snd.levelUp();
      }
    }
    S.items = S.items.filter(it => !it.dead);
  }

  // ---------- bölüm akışı ----------
  // opts: { endless: true } sonsuz mod, { daily: kural } günlük meydan okuma
  function startStage(s, opts = {}) {
    Snd.init();
    const pointer = S.pointer;
    S = newState();
    S.pointer = pointer; S.pointer.down = false;
    S.endless = !!opts.endless; S.daily = opts.daily || null;
    S.stage = s; S.cfg = S.endless ? endlessCfg(1).c : stageCfg(s);
    S.started = true;
    S.level = save.level; S.xp = save.xp; S.xpShown = save.xp / xpNeed(save.level);
    S.wlv = save.wlv.slice(); S.pendingLevels = save.pending || 0;
    applyGear();
    if (S.daily) applyDailyRule(S.daily.rule);
    paper = S.cfg.world.paper; tint = S.cfg.world.tint;
    curWorld = worldOf(s);
    renderBackground();
    setupMap();
    setMode('play');
    showOverlay(null);
    startWave();
    if (S.pendingLevels > 0) openLevelUp();   // geçen oturumdan kalan seçilmemiş yükseltme
  }

  // Seviye ve silah geliştirmelerini kayda yaz (bölüm bitince, ölünce, dalga arasında, duraklatınca, sekme kapanırken)
  function syncProgress() {
    if (!S || !S.started) return;
    save.level = S.level; save.xp = Math.floor(S.xp * 100) / 100; save.wlv = S.wlv.slice(); save.pending = S.pendingLevels;
    writeSave(); achCheck();
  }

  function stageClear() {
    syncProgress();
    setMode('clear');
    S.pointer.down = false; S.stick = null; S.aimTouch = null;
    if (S.daily) { dailyClear(); return; }
    const s = S.stage, first = !save.cleared.includes(s);
    const money = Math.round(stageMoney(s) * moneyMul());
    if (first) { save.cleared.push(s); save.sp += 1; }
    save.unlocked = Math.max(save.unlocked, Math.min(STAGES, s + 1));
    save.money += money;
    writeSave();
    $('clTitle').textContent = s === STAGES ? 'Bütün bölümler bitti!' : (s % PER_WORLD === 0 ? `${WORLDS[worldOf(s) - 1].name} tamamlandı!` : `Bölüm ${s} tamamlandı!`);
    $('clReward').innerHTML = `+${money} para${first ? '<br>+1 yetenek puanı' : ''}`;
    $('clTotals').textContent = `Toplam: ${save.money} para · ${save.sp} yetenek puanı`;
    $('btnNext').style.display = s < STAGES ? '' : 'none';
    achCheck();
    Snd.win();
    burst(S.px, S.py - 40, 40, '#d6a400');
    setTimeout(() => { if (S.mode === 'clear') showOverlay('clear'); }, 1200);
  }

  // ---------- seviye atlama ----------
  function openLevelUp() {
    const open = [0, 1, 2].filter(i => S.wlv[i] < MAX_WLV);
    if (!open.length) { S.pendingLevels = 0; return; }
    setMode('levelup');
    S.pointer.down = false; S.keyFire = false; S.stick = null; S.aimTouch = null;
    $('luTitle').textContent = `Seviye ${S.level - S.pendingLevels + 1}!`;
    const box = $('luChoices');
    box.innerHTML = '';
    for (let i = 0; i < NW; i++) {
      const lv = S.wlv[i], maxed = lv >= MAX_WLV;
      const b = document.createElement('button');
      b.className = 'choice';
      b.disabled = maxed;
      b.innerHTML = `<span class="k">${i + 1}</span><span class="big">${maxed ? wLabel(i, lv) : `${wLabel(i, lv)} → ${wLabel(i, lv + 1)}`}</span>` +
        `<span class="small">${WEAPONS[i].name} · Sv ${maxed ? 'MAX' : `${lv + 1}/${MAX_WLV}`}</span><span class="small dim">${WEAPON_DESC[i]}</span>`;
      b.addEventListener('click', () => chooseUpgrade(i));
      box.appendChild(b);
    }
    showOverlay('levelup');
    Snd.levelUp();
    burst(S.px, S.py - 40, 20, '#d6a400');
  }

  function chooseUpgrade(i) {
    if (S.mode !== 'levelup' || S.wlv[i] >= MAX_WLV) return;
    S.wlv[i]++;
    S.pendingLevels--;
    S.maxHp += HP_PER_LEVEL;
    S.hp = Math.min(S.maxHp, S.hp + 10);
    syncProgress();
    showOverlay(null);
    setMode('play');
    popup(S.px, S.py - 110, [
      { text: `${WEAPONS[i].name} güçlendi!`, color: '#7a4bd8', size: 26, font: NUM_FONT },
      { text: wLabel(i, S.wlv[i]), color: RED, size: 34, font: NUM_FONT },
    ], 1.2);
    if (S.pendingLevels > 0) setTimeout(() => { if (S.mode === 'play' && S.pendingLevels > 0) openLevelUp(); }, 250);
  }

  // ---------- mod geçişleri ----------
  function setMode(m) { S.mode = m; wrap.dataset.mode = m; }
  function showOverlay(id) {
    for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('show', o.id === id);
  }
  function startGame() { Snd.init(); showStages(); }

  let curWorld = null;
  function showStages() {
    const p = S.pointer; S = newState(); S.pointer = p;
    setMode('stages');
    $('stTotals').textContent = `Seviye ${save.level} · ${save.money} para · ${save.sp} yetenek puanı`;
    const eq = SLOTS.map(([sl]) => equipped(sl)).filter(Boolean).map(itemName);
    $('stPerma').textContent = eq.length ? `Kuşanılan: ${eq.join(' · ')}` : 'Kuşanılan eşya yok';
    if (curWorld == null) curWorld = worldOf(Math.min(save.unlocked, STAGES));
    const tabs = $('stWorlds'); tabs.innerHTML = '';
    for (let w = 1; w <= WORLD_N; w++) {
      const first = (w - 1) * PER_WORLD + 1, locked = first > save.unlocked;
      const done = save.cleared.filter(c => worldOf(c) === w).length;
      const b = document.createElement('button');
      b.className = (w === curWorld ? 'on' : '') + (done === PER_WORLD ? ' done' : '');
      b.disabled = locked;
      b.textContent = w;
      b.addEventListener('click', () => { curWorld = w; Snd.select(); showStages(); });
      tabs.appendChild(b);
    }
    const W0 = WORLDS[curWorld - 1], doneN = save.cleared.filter(c => worldOf(c) === curWorld).length;
    $('stWorldName').textContent = `Dünya ${curWorld}: ${W0.name} · ${doneN}/${PER_WORLD}`;
    const grid = $('stGrid');
    grid.innerHTML = '';
    for (let k = 1; k <= PER_WORLD; k++) {
      const s = (curWorld - 1) * PER_WORLD + k, fin = k === PER_WORLD;
      const b = document.createElement('button');
      const locked = s > save.unlocked, done = save.cleared.includes(s);
      b.className = 'stage' + (done ? ' done' : '') + (fin ? ' hard' : '');
      b.disabled = locked;
      b.title = STAGE_MODS[k - 1].name;
      b.innerHTML = `<span class="n">${s}</span><span class="st">${locked ? 'kilitli' : done ? '✓ geçildi' : STAGE_MODS[k - 1].name}</span>`;
      if (!locked) b.addEventListener('click', () => showGear(s));
      grid.appendChild(b);
    }
    showOverlay('stages');
  }
  // ---------- çanta: kategorili, kuşan / sat ----------
  let gearStage = null, gearTab = 'pen', shopBack = null, shopTimerId = 0;
  const artImg = (type, r, cls = 'art') => `<img class="${cls}" src="${gearArtURL(type)}" alt="" style="filter:drop-shadow(0 0 5px ${RARITY[r].color})">`;
  function showGear(stage) {
    if (stage !== undefined) gearStage = stage;
    if (gearStage) curWorld = worldOf(gearStage);
    setMode('gear');
    gearMsg = '';
    $('gearTitle').textContent = gearStage ? `Bölüm ${gearStage}: Çanta` : 'Çanta';
    $('btnGearGo').style.display = gearStage ? '' : 'none';
    $('btnGearBack').textContent = gearStage ? 'Bölümler' : 'Ana menü';
    renderGear();
    showOverlay('gear');
  }
  let gearMsg = '';
  function equipItem(uid) {
    const it = bagItem(uid), slot = TYPE_BY[it.type].slot;
    gearMsg = '';
    if (slot === 'note') {
      const N = save.equip.notes, at = N.indexOf(uid);
      if (at >= 0) N[at] = null;
      else { const free = N.indexOf(null); if (free < 0) { gearMsg = 'Panoda yer yok: önce bir notu çıkar'; Snd.empty(); renderGear(); return; } N[free] = uid; }
    } else save.equip[slot] = save.equip[slot] === uid ? null : uid;
    writeSave(); Snd.select(); renderGear();
    if (activeSet()) stat('setOn', 0);
  }
  function sellItem(uid) {
    const it = bagItem(uid);
    if (!it || isEquipped(uid)) return;
    save.money += sellPrice(it);
    save.bag = save.bag.filter(x => x.uid !== uid);
    writeSave(); Snd.ammo(); renderGear();
  }
  // Birleştirme: aynı tip ve nadirlikte 5 eşya (kuşanılmamış) → 1 üst nadirlik
  const MERGE_N = 5;
  const mergeable = (type, r) => save.bag.filter(x => x.type === type && x.r === r && !isEquipped(x.uid));
  function mergeItems(type, r) {
    const pool = mergeable(type, r);
    if (r >= RARITY.length - 1 || pool.length < MERGE_N) return;
    const gone = new Set(pool.slice(0, MERGE_N).map(x => x.uid));
    save.bag = save.bag.filter(x => !gone.has(x.uid));
    const it = addToBag(type, r + 1);
    gearMsg = `5 ${RARITY[r].name} → 1 ${RARITY[r + 1].name} ${TYPE_BY[type].name}!`;
    writeSave(); Snd.win(); stat('merges');
    gearFlash = it.uid;
    renderGear();
  }
  let gearFlash = 0;
  function slotButton(slot, lbl, it, extraCls = '') {
    const b = document.createElement('button');
    b.className = `slot ${extraCls}` + (it ? ' full' : '') + (gearTab === slot ? ' sel' : '');
    if (it) b.style.borderColor = RARITY[it.r].color;
    b.innerHTML = it ? `<span class="lbl">${lbl}</span>${artImg(it.type, it.r)}<span class="rar" style="color:${RARITY[it.r].color}">${RARITY[it.r].name}</span><span class="nm2">${TYPE_BY[it.type].name}</span>`
      : `<span class="lbl">${lbl}</span><span class="ic">+</span><span class="nm2">${slot === 'pen' ? 'Kurşun kalem (temel)' : 'boş'}</span>`;
    b.addEventListener('click', () => { gearTab = slot; Snd.select(); renderGear(); });
    return b;
  }
  function renderGear() {
    $('gearMoney').textContent = `${save.money} para`;
    // kalem kutusu: ayakkabı, silgi, kalem + hesap makinesi
    const box = $('gearSlots'); box.innerHTML = '';
    for (const [slot, lbl] of SLOTS) box.appendChild(slotButton(slot, lbl, equipped(slot)));
    box.appendChild(slotButton('calc', 'Hesap makinesi', equipped('calc'), 'calcslot'));
    // mantar pano: 3 yapışkan not
    const board = $('gearNotes'); board.innerHTML = '';
    equippedNotes().forEach((it, i) => {
      const T = it && TYPE_BY[it.type], d = document.createElement('button');
      d.className = 'pin-note' + (it ? '' : ' empty') + (gearTab === 'note' ? ' sel' : '');
      d.style.setProperty('--rot', `${[-4, 3, -2][i]}deg`);
      if (it) { d.style.background = T.note; d.style.borderColor = RARITY[it.r].color; }
      d.innerHTML = it ? `<span class="tape"></span><span class="sym">${T.sym}</span><span class="rar" style="color:${RARITY[it.r].color}">${RARITY[it.r].name}</span><span class="fx">${statsText(it)}</span>`
        : `<span class="tape"></span><span class="sym">+</span><span class="fx">boş not</span>`;
      d.addEventListener('click', () => { gearTab = 'note'; Snd.select(); renderGear(); });
      board.appendChild(d);
    });
    const m = gearMods(), st = [];
    if (m.spd) st.push(`${m.spd > 0 ? '+' : ''}%${r1(m.spd)} hız`);
    if (m.armor) st.push(`%${r1(m.armor)} az hasar`);
    if (m.putty) st.push(`hamur %${r1(m.putty * 0.5)}–%${r1(m.putty * 1.5)}`);
    if (m.drop) st.push(`+%${r1(m.drop)} eşya şansı`);
    if (m.pow[0]) st.push(`− + güç +${m.pow[0]}`);
    if (m.pow[2]) st.push(`÷ +${m.pow[2]}`);
    if (m.xp) st.push(`+%${r1(m.xp)} XP`);
    if (m.money) st.push(`+%${r1(m.money)} para`);
    if (m.bossDmg) st.push(`bosslara +%${r1(m.bossDmg)}`);
    if (m.waveHeal) st.push(`dalga sonu +${m.waveHeal} can`);
    if (m.regenMul < 1) st.push(`÷ %${r1((1 - m.regenMul) * 100)} hızlı dolar`);
    if (m.combo) st.push(`kombo ${COMBO_GOAL - m.combo}`);
    $('gearStats').textContent = st.length ? st.join(' · ') : 'Kuşanılan eşyaların etkisi burada görünür';
    // set durumu: tam set ya da en yakın set
    const types = SLOTS.map(([sl]) => (equipped(sl) || {}).type), set = activeSet();
    let near = null, nearN = 0;
    for (const S2 of SETS) { const n = S2.parts.filter(pt => types.includes(pt)).length; if (n > nearN) { nearN = n; near = S2; } }
    $('gearSet').innerHTML = set ? `<b>${set.name}</b> tamam! ${set.txt}`
      : near && nearN >= 2 ? `${near.name} ${nearN}/3 · eksik: ${near.parts.filter(pt => !types.includes(pt)).map(pt => TYPE_BY[pt].name).join(', ')}`
      : 'Set: aynı setin ayakkabı + silgi + kalemini kuşan';
    $('gearSet').className = 'gear-set' + (set ? ' on' : '');
    $('gearMsg').textContent = gearMsg;
    // sekmeler
    const tabs = $('gearTabs'); tabs.innerHTML = '';
    for (const [slot, lbl] of CATS) {
      const n = save.bag.filter(it => TYPE_BY[it.type].slot === slot).length;
      const b = document.createElement('button');
      b.className = gearTab === slot ? 'on' : '';
      b.textContent = `${lbl} (${n})`;
      b.addEventListener('click', () => { gearTab = slot; gearMsg = ''; Snd.select(); renderGear(); });
      tabs.appendChild(b);
    }
    // seçili kategorideki eşyalar: kuşanılan en üstte, sonra nadirden dandiğe
    const grid = $('gearGrid'); grid.innerHTML = '';
    const list = save.bag.filter(it => TYPE_BY[it.type].slot === gearTab)
      .sort((a, b) => isEquipped(b.uid) - isEquipped(a.uid) || b.r - a.r || a.type.localeCompare(b.type) || a.uid - b.uid);
    if (!list.length) grid.innerHTML = `<p class="gear-empty">Bu kategoride eşyan yok. Sayıları sil, eşya düşür ya da Kantin'den al!</p>`;
    const mergeShown = new Set();
    for (const it of list) {
      const on = isEquipped(it.uid), R = RARITY[it.r], T = TYPE_BY[it.type], d = document.createElement('div');
      d.className = 'gcard' + (on ? ' on' : '') + (T.slot === 'note' ? ' note' : '') + (gearFlash === it.uid ? ' flash' : '');
      d.style.borderColor = R.color;
      if (T.slot === 'note') d.style.setProperty('--note', T.note);
      const key = it.type + ':' + it.r, pool = mergeable(it.type, it.r);
      const canMerge = !on && it.r < RARITY.length - 1 && pool.length >= MERGE_N && !mergeShown.has(key);
      if (canMerge) mergeShown.add(key);
      const sets = setOf(it.type).map(x => x.name);
      d.innerHTML = `${artImg(it.type, it.r)}<span class="rar" style="color:${R.color}">${R.name}</span><span class="nm">${T.name}</span>` +
        `<span class="ds">${statsText(it)}</span><span class="in">${T.info}${sets.length ? ` · <i>${sets.join(', ')}</i>` : ''}</span>` +
        `<span class="acts"><button class="eq">${on ? 'Çıkar' : 'Kuşan'}</button><button ${on ? 'disabled' : ''}>Sat +${sellPrice(it)}</button></span>` +
        (canMerge ? `<button class="merge">Birleştir: 5 → 1 ${RARITY[it.r + 1].name}</button>` : '');
      const [bEq, bSell] = d.querySelectorAll('.acts button');
      bEq.addEventListener('click', () => equipItem(it.uid));
      bSell.addEventListener('click', () => sellItem(it.uid));
      if (canMerge) d.querySelector('.merge').addEventListener('click', () => mergeItems(it.type, it.r));
      grid.appendChild(d);
    }
    gearFlash = 0;
  }

  // ---------- kantin: gerçek saate göre her 10 dakikada bir 1 ayakkabı, 1 silgi, 1 kalem ----------
  const SHOP_PERIOD = 10 * 60 * 1000;
  function seeded(seed) {   // mulberry32
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shopStock() {
    const slot = Math.floor(Date.now() / SHOP_PERIOD), rng = seeded(slot * 2654435761);
    if (!save.shop || save.shop.slot !== slot) { save.shop = { slot, bought: CATS.map(() => false) }; writeSave(); }
    return CATS.map(([cat]) => {
      const types = ITEM_TYPES.filter(t => t.slot === cat);
      const type = types[Math.floor(rng() * types.length)].id;
      return { type, r: rollRarity(rng) };
    });
  }
  function showShop(back) {
    shopBack = back || shopBack || toMenu;
    setMode('shop');
    renderShop();
    showOverlay('shop');
    clearInterval(shopTimerId);
    shopTimerId = setInterval(() => { if (S.mode !== 'shop') { clearInterval(shopTimerId); return; } renderShopTimer(); }, 1000);
  }
  function renderShopTimer() {
    const left = SHOP_PERIOD - (Date.now() % SHOP_PERIOD);
    if (save.shop && save.shop.slot !== Math.floor(Date.now() / SHOP_PERIOD)) { renderShop(); return; }
    const mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60;
    $('shopTimer').textContent = `Vitrin ${mm}:${String(ss).padStart(2, '0')} sonra yenilenir`;
  }
  function renderShop() {
    const stock = shopStock();
    $('shopMoney').textContent = `${save.money} para`;
    renderShopTimer();
    const row = $('shopRow'); row.innerHTML = '';
    stock.forEach((it, i) => {
      const R = RARITY[it.r], price = itemPrice(it), sold = save.shop.bought[i], d = document.createElement('div');
      d.className = 'gcard'; d.style.borderColor = R.color;
      d.innerHTML = `${artImg(it.type, it.r)}<span><span class="cat">${CATS[i][1]}</span><br><span class="rar" style="color:${R.color}">${R.name}</span> <span class="nm">${TYPE_BY[it.type].name}</span></span>` +
        `<button class="buy" ${sold || save.money < price ? 'disabled' : ''}>${sold ? 'Satıldı' : `${price} para`}</button>` +
        `<span class="ds" style="grid-column:2 / -1">${statsText(it)}</span><span class="in">${TYPE_BY[it.type].info}</span>`;
      d.querySelector('button').addEventListener('click', () => {
        if (save.shop.bought[i] || save.money < price) return;
        save.money -= price; save.shop.bought[i] = true;
        addToBag(it.type, it.r); writeSave();
        Snd.levelUp(); renderShop();
      });
      row.appendChild(d);
    });
    // yetenek sıfırlama: harcanan puanlar geri gelir, her seferinde pahalanır
    const spent = spentSP(), rb = $('btnShopReset');
    rb.textContent = `Yetenekleri sıfırla · ${resetPrice()} para`;
    rb.disabled = !spent || save.money < resetPrice();
    $('shopResetNote').textContent = spent ? `${spent} puan geri gelir` : 'Sıfırlanacak yetenek yok';
  }

  // ---------- yetenek ağacı ekranı: defter sayfasında kalemle çizilmiş üç dal ----------
  const SKW = 540, SKH = 620, SK_ROOT = { x: 270, y: 584 };
  const skCanvas = $('skCanvas'), skCtx = skCanvas.getContext('2d');
  const SK = { sel: null, anim: null, erase: null, back: null, raf: 0, t: 0, last: 0 };
  // Her düğümün bağlı olduğu düğüm: gerektirdiği yetenek; imzada dalın son düğümü; dalın ilk düğümünde kök
  const SIG_FROM = { kirmizi: 'kirici', atilma: 'yangin', kopya: 'usta' };
  const skParent = n => (n.sig ? SKILL_BY[SIG_FROM[n.id]] : (n.req ? SKILL_BY[n.req] : SK_ROOT));
  function showSkills(back) {
    if (back) SK.back = back;
    setMode('skills');
    SK.sel = SK.sel || SKILLS[0];
    SK.anim = null; SK.erase = null;
    resizeSkills();
    renderSkillInfo();
    showOverlay('skills');
    cancelAnimationFrame(SK.raf);
    SK.last = performance.now();
    const loop = now => {
      if (S.mode !== 'skills') return;
      const dt = Math.min(0.05, (now - SK.last) / 1000); SK.last = now; SK.t += dt;
      if (SK.anim) { SK.anim.t += dt; if (SK.anim.t > SK.anim.dur + 0.4) SK.anim = null; }
      if (SK.erase) { SK.erase.t += dt; if (SK.erase.t > 1.3) SK.erase = null; }
      drawSkillTree();
      SK.raf = requestAnimationFrame(loop);
    };
    SK.raf = requestAnimationFrame(loop);
  }
  function resizeSkills() {
    const r = skCanvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5);
    skCanvas.width = Math.max(2, Math.round((r.width || SKW) * d)); skCanvas.height = Math.max(2, Math.round((r.width || SKW) * SKH / SKW * d));
  }
  function skPencil(c, x, y, ang) {
    // sarı kurşun kalem: ucu (x, y) noktasında
    c.save(); c.translate(x, y); c.rotate(ang + Math.PI);
    c.lineWidth = 1.5; c.strokeStyle = INK;
    c.fillStyle = '#f1d2a6'; c.beginPath(); c.moveTo(0, 0); c.lineTo(14, -6); c.lineTo(14, 6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.moveTo(0, 0); c.lineTo(5, -2.2); c.lineTo(5, 2.2); c.closePath(); c.fill();
    c.fillStyle = '#f2c230'; c.fillRect(14, -6, 52, 12); c.strokeRect(14, -6, 52, 12);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(16, -4, 48, 2.5);
    c.fillStyle = '#c9ced6'; c.fillRect(66, -6, 7, 12); c.strokeRect(66, -6, 7, 12);
    c.fillStyle = '#f0a0b0'; c.fillRect(73, -6, 9, 12); c.strokeRect(73, -6, 9, 12);
    c.restore();
  }
  function skEdgePath(c, a, b, seed, upto = 1) {
    // hafif eğri, el çizimi gibi titreyen çizgi
    const mx = (a.x + b.x) / 2 + noise(seed) * 10, my = (a.y + b.y) / 2 + noise(seed + 1) * 6;
    const N = 18, pts = [];
    for (let i = 0; i <= N * upto; i++) {
      const t = i / N, u = 1 - t;
      pts.push([u * u * a.x + 2 * u * t * mx + t * t * b.x + noise(seed * 7 + i) * 0.7, u * u * a.y + 2 * u * t * my + t * t * b.y + noise(seed * 5 + i) * 0.7]);
    }
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    return pts;
  }
  function drawSkillTree() {
    const c = skCtx, sx = skCanvas.width / SKW;
    c.setTransform(sx, 0, 0, sx, 0, 0);
    const boil = Math.floor(SK.t * 8);
    // defter kâğıdı
    c.fillStyle = '#fbf8f1'; c.fillRect(0, 0, SKW, SKH);
    c.strokeStyle = 'rgba(110,150,205,0.32)'; c.lineWidth = 1.2;
    for (let y = 58; y < SKH; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(SKW, y); c.stroke(); }
    c.strokeStyle = 'rgba(220,90,90,0.5)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(36, 0); c.lineTo(36, SKH); c.stroke();
    for (const y of [130, 330, 530]) { c.fillStyle = '#e4dccb'; c.beginPath(); c.arc(16, y, 8, 0, Math.PI * 2); c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    // dal başlıkları
    for (const b of SKILL_BRANCHES) {
      const x = b.nodes[b.nodes.length - 1].x;
      c.font = `24px ${NUM_FONT}`; c.fillStyle = b.color; c.fillText(b.name, x + noise(b.id.length + boil) * 0.6, 30);
    }
    const er = SK.erase ? clamp(SK.erase.t / 1.1, 0, 1) : 0;   // silgi: soldan sağa siler
    const erased = n => SK.erase && n.x > SKW * (1 - er) - 30;
    // bağlar
    for (const n of SKILLS) {
      const p = skParent(n), lv = skLv(n.id), open = skillOpen(n), seed = n.x * 0.37 + n.y;
      let upto = 1;
      if (SK.anim && SK.anim.node === n && SK.anim.first) upto = clamp(SK.anim.t / SK.anim.dur, 0, 1);
      if (lv > 0 && !erased(n)) {
        c.strokeStyle = '#4a4744'; c.lineWidth = 3.2; c.lineCap = 'round'; c.setLineDash([]);
        const pts = skEdgePath(c, p, n, seed, upto); c.stroke();
        if (upto < 1 && pts.length > 1) {
          const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[Math.max(0, pts.length - 3)];
          skPencil(c, x1, y1, Math.atan2(y1 - y0, x1 - x0));
        }
        if (upto < 1) { c.setLineDash([6, 7]); c.strokeStyle = 'rgba(120,115,108,0.5)'; c.lineWidth = 2.4; skEdgePath(c, p, n, seed); c.stroke(); c.setLineDash([]); }
      } else {
        c.setLineDash(open ? [6, 7] : [2, 6]); c.lineCap = 'round';
        c.strokeStyle = open ? 'rgba(120,115,108,0.75)' : 'rgba(150,145,135,0.35)'; c.lineWidth = open ? 2.4 : 1.6;
        skEdgePath(c, p, n, seed); c.stroke(); c.setLineDash([]);
      }
    }
    // kök: oyuncu seviyesi
    c.fillStyle = '#efe9dc'; c.strokeStyle = '#5f5e5a'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(SK_ROOT.x, SK_ROOT.y, 24, 0, Math.PI * 2); c.fill(); c.stroke();
    c.font = `17px ${NUM_FONT}`; c.fillStyle = '#5f5e5a'; c.fillText(`Sv ${save.level}`, SK_ROOT.x, SK_ROOT.y + 1);
    // düğümler
    for (const n of SKILLS) {
      const b = n.branch, lv = erased(n) ? 0 : skLv(n.id), open = skillOpen(n), sel = SK.sel === n;
      const r = n.sig ? 30 : 25, jx = noise(n.x + boil) * 0.6, jy = noise(n.y + boil) * 0.6;
      let pop = 1;
      if (SK.anim && SK.anim.node === n) { const k = SK.anim.t - (SK.anim.first ? SK.anim.dur : 0); if (k > 0 && k < 0.4) pop = 1 + Math.sin(k / 0.4 * Math.PI) * 0.25; }
      c.save(); c.translate(n.x + jx, n.y + jy); c.scale(pop, pop);
      if (sel) { c.fillStyle = 'rgba(255,214,51,0.55)'; c.beginPath(); c.ellipse(2, 2, r + 14, r + 10, -0.2, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = lv > 0 ? b.light : '#fbf8f1';
      c.strokeStyle = lv > 0 || open ? b.color : '#c9c3b6'; c.lineWidth = lv > 0 ? 3.2 : 2.2;
      c.setLineDash(lv > 0 ? [] : open ? [5, 4] : []);
      c.beginPath();
      if (n.sig) rr(c, -r - 6, -r + 2, (r + 6) * 2, (r - 2) * 2, 8); else c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill(); c.stroke(); c.setLineDash([]);
      c.font = `${n.icon.length > 1 ? 20 : 24}px ${NUM_FONT}`; c.fillStyle = lv > 0 || open ? b.color : '#b4b2a9';
      c.fillText(n.icon, 0, 2);
      // kademe noktaları
      if (n.max > 1) for (let k = 0; k < n.max; k++) {
        const a = Math.PI / 2 + (k - (n.max - 1) / 2) * 0.42, px = Math.cos(a) * (r + 8), py = Math.sin(a) * (r + 8);
        c.beginPath(); c.arc(px, py, 3.6, 0, Math.PI * 2);
        c.fillStyle = k < lv ? b.color : '#fbf8f1'; c.fill(); c.lineWidth = 1.3; c.strokeStyle = lv > 0 || open ? b.color : '#c9c3b6'; c.stroke();
      }
      // alınabilir işareti
      if (canBuySkill(n) && !SK.erase) {
        const bob = Math.sin(SK.t * 5 + n.x) * 2;
        c.fillStyle = '#ffe066'; c.strokeStyle = INK; c.lineWidth = 1.5;
        c.beginPath(); c.arc(r * 0.8, -r * 0.8 + bob, 9, 0, Math.PI * 2); c.fill(); c.stroke();
        c.font = `15px ${NUM_FONT}`; c.fillStyle = INK; c.fillText('+', r * 0.8, -r * 0.8 + bob + 1);
      }
      c.restore();
      // ad
      c.font = `15px ${UI_FONT}`; c.fillStyle = lv > 0 ? INK : open ? 'rgba(31,29,27,0.75)' : 'rgba(31,29,27,0.4)';
      c.fillText(n.name, n.x, n.y + (n.sig ? 0 : r) + (n.max > 1 ? 24 : 16) + (n.sig ? 28 : 0));
    }
    // kademe atlarken düğümün çevresine kalemle karalama
    if (SK.anim && !SK.anim.first && SK.anim.t < SK.anim.dur) {
      const n = SK.anim.node, k = SK.anim.t / SK.anim.dur, r = (n.sig ? 34 : 29);
      c.strokeStyle = n.branch.color; c.lineWidth = 2.5; c.beginPath();
      for (let i = 0; i <= 40 * k; i++) { const a = -Math.PI / 2 + i / 40 * Math.PI * 2.2; c.lineTo(n.x + Math.cos(a) * (r + noise(i) * 2), n.y + Math.sin(a) * (r + noise(i + 3) * 2)); }
      c.stroke();
      const a = -Math.PI / 2 + k * Math.PI * 2.2;
      skPencil(c, n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, a + Math.PI / 2);
    }
    // sıfırlama: silgi sayfanın üstünden geçer
    if (SK.erase) {
      const x = SKW * (1 - er), y = 300 + Math.sin(SK.erase.t * 18) * 200;
      for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(232,167,181,0.6)'; c.beginPath(); c.arc(x + 30 + rand(0, 30), y + rand(-20, 20), rand(2, 4), 0, Math.PI * 2); c.fill(); }
      c.save(); c.translate(x, y); c.rotate(-0.3);
      c.fillStyle = '#f2a7b5'; c.strokeStyle = INK; c.lineWidth = 2; rr(c, -30, -16, 60, 32, 6); c.fill(); c.stroke();
      c.fillStyle = '#3a6fd1'; c.fillRect(0, -16, 30, 32); c.strokeRect(0, -16, 30, 32);
      c.restore();
    }
  }
  function renderSkillInfo() {
    const n = SK.sel, lv = skLv(n.id), b = n.branch, box = $('skInfo');
    $('skSp').innerHTML = `<b>${save.sp}</b> yetenek puanı · harcanan ${spentSP()}/${skillTotal()}`;
    let state;
    if (lv >= n.max) state = '<span class="ok">Tamamlandı</span>';
    else if (!skillOpen(n)) state = n.sig ? 'Önce bu daldaki bütün yetenekleri aç' : `Önce “${SKILL_BY[n.req].name}” yeteneğini aç`;
    else state = `${skillCost(n, lv)} puan`;
    const now = lv ? n.fx(lv) : 'henüz açılmadı', next = lv < n.max ? n.fx(lv + 1) : null;
    box.innerHTML = `<div class="sk-head"><span class="sk-name" style="color:${b.color}">${n.name}</span><span class="sk-lv">${n.sig ? 'İmza yetenek' : `Kademe ${lv}/${n.max}`}</span></div>` +
      `<div class="sk-fx">${n.sig ? n.fx() : `Şimdi: ${now}${next ? `<br>Sonraki: <b>${next}</b>` : ''}`}</div>` +
      `<div class="sk-row"><span class="sk-state">${state}</span><button class="big sk-buy" ${canBuySkill(n) ? '' : 'disabled'}>${lv === 0 ? 'Aç' : 'Geliştir'}</button></div>`;
    box.querySelector('.sk-buy').addEventListener('click', () => {
      const first = skLv(n.id) === 0;
      if (!buySkill(n)) return;
      SK.anim = { node: n, t: 0, first, dur: first ? 0.75 : 0.5 };
      Snd.levelUp();
      renderSkillInfo();
    });
  }
  skCanvas.addEventListener('pointerdown', e => {
    if (S.mode !== 'skills') return;
    const r = skCanvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * SKW, y = (e.clientY - r.top) / r.height * SKH;
    let best = null, bd = 48;
    for (const n of SKILLS) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } }
    if (best) { SK.sel = best; Snd.select(); renderSkillInfo(); }
  });

  // ---------- sonsuz mod ve günlük meydan okuma ----------
  function startEndless() { startStage(1, { endless: true }); }
  function retry() { if (S.endless) startEndless(); else if (S.daily) startDaily(); else startStage(S.stage); }
  const DAILY_RULES = [
    { rule: 'kahve', name: 'Kahve günü', txt: 'Bütün sayılar kahve lekeli doğar' },
    { rule: 'asal', name: 'Asal günü', txt: 'Asal kombosu tek asalla başlar' },
    { rule: 'bolme', name: 'Bölme günü', txt: '÷ 2 kat hızlı dolar, ama − ve + gücü yarıya iner' },
    { rule: 'cetvel', name: 'Cetvel yağmuru', txt: 'Haritada çok daha fazla cetvel var' },
    { rule: 'hizli', name: 'Hızlı sayılar', txt: 'Bütün sayılar %20 hızlı' },
    { rule: 'kesir', name: 'Kesir günü', txt: 'Özel sayıların çoğu kesirli' },
  ];
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // Günün tohumu tarihten gelir: herkes aynı gün aynı bölümü ve kuralı oynar
  function dailyInfo() {
    const key = dayKey(), rng = seeded(+key.replace(/-/g, '') * 2654435761);
    const s = 8 + Math.floor(rng() * 33), R = DAILY_RULES[Math.floor(rng() * DAILY_RULES.length)];
    const d = save.daily && save.daily.day === key ? save.daily : { day: key, done: false, best: 0 };
    return { key, s, R, d };
  }
  function applyDailyRule(rule) {
    if (rule === 'bolme') { S.gm.regen /= 2; S.gm.pm = 0.5; }
    if (rule === 'cetvel') S.cfg.objR += 2;
    if (rule === 'hizli') S.cfg.spd *= 1.2;
    if (rule === 'kesir') S.cfg.special += 0.15;
  }
  function startDaily() { const I = dailyInfo(); startStage(I.s, { daily: I.R }); }
  function showDaily() {
    Snd.init();
    setMode('daily');
    const I = dailyInfo(), info = stageInfo(I.s);
    $('dyDate').textContent = I.key;
    $('dyCard').innerHTML = `<span class="dy-rule">${I.R.name}</span><span class="dy-txt">${I.R.txt}</span>` +
      `<span class="dy-st">${info.world.name} · zorluk: bölüm ${I.s} · ${info.mod.name}</span>` +
      `<span class="dy-rw">${I.d.done ? `✓ Bugün tamamlandı · en iyi süre ${I.d.best} sn` : 'Ödül: +1 yetenek puanı ve para (günde bir kez)'}</span>` +
      `<span class="dy-st">Tamamlanan günlük: ${save.stats.daily || 0}</span>`;
    showOverlay('daily');
  }
  function dailyClear() {
    const I = dailyInfo(), first = !I.d.done, time = Math.round(S.time);
    const money = Math.round(stageMoney(I.s) * moneyMul() * (first ? 1 : 0.25));
    save.daily = { day: I.key, done: true, best: I.d.best ? Math.min(I.d.best, time) : time };
    save.money += money;
    if (first) { save.sp += 1; stat('daily'); }
    writeSave();
    $('clTitle').textContent = 'Günlük tamam!';
    $('clReward').innerHTML = `+${money} para${first ? '<br>+1 yetenek puanı' : ''}`;
    $('clTotals').textContent = `Süre: ${time} sn · bugünkü en iyi: ${save.daily.best} sn`;
    $('btnNext').style.display = 'none';
    Snd.win();
    burst(S.px, S.py - 40, 40, '#d6a400');
    setTimeout(() => { if (S.mode === 'clear') showOverlay('clear'); }, 1200);
  }

  // ---------- başarımlar ----------
  // val(): ilerleme; goal: hedef. Ödül: para, yetenek puanı (toplam 8) ya da eşya.
  const st_ = k => save.stats[k] || 0;
  const ACH = [
    { id: 'sil1', name: 'İlk silgi', desc: 'Bir sayıyı sıfırla', goal: 1, val: () => st_('kills'), rw: { money: 20 } },
    { id: 'sil100', name: 'Silgi tozu', desc: '100 sayı sil', goal: 100, val: () => st_('kills'), rw: { money: 100 } },
    { id: 'sil1000', name: 'Defter temizliği', desc: '1000 sayı sil', goal: 1000, val: () => st_('kills'), rw: { sp: 1 } },
    { id: 'sil5000', name: 'Silgi ustası', desc: '5000 sayı sil', goal: 5000, val: () => st_('kills'), rw: { item: ['not_xp', 4] } },
    { id: 'boss1', name: 'İlk boss', desc: 'Bir silgi bossunu yen', goal: 1, val: () => st_('bossKills'), rw: { money: 50 } },
    { id: 'boss25', name: 'Silgi avcısı', desc: '25 boss yen', goal: 25, val: () => st_('bossKills'), rw: { sp: 1 } },
    { id: 'asal5', name: 'Asal zinciri', desc: 'Asal kombosunu ×5 yap', goal: 5, val: () => st_('primeMax'), rw: { item: ['not_kombo', 3] } },
    { id: 'kombo10', name: 'Tek mi çift mi', desc: '10 tek/çift kombosu tamamla', goal: 10, val: () => st_('combos'), rw: { money: 150 } },
    { id: 'tanimsiz1', name: 'Sıfıra bölünmez!', desc: 'Bir paydayı sıfırla', goal: 1, val: () => st_('undef'), rw: { money: 50 } },
    { id: 'tanimsiz20', name: 'Tanımsız uzmanı', desc: '20 paydayı sıfırla', goal: 20, val: () => st_('undef'), rw: { item: ['not_boss', 3] } },
    { id: 'kesir50', name: 'Kesir avcısı', desc: '50 kesirli sayıyı payından sil', goal: 50, val: () => st_('fracKills'), rw: { money: 150 } },
    { id: 'fakt30', name: 'Ünlem!', desc: '30 faktöriyel aç', goal: 30, val: () => st_('factOpen'), rw: { money: 100 } },
    { id: 'calc1', name: 'Hesap kitap', desc: 'Bir hesap makinesi at', goal: 1, val: () => st_('calcs'), rw: { money: 30 } },
    { id: 'calc100', name: 'Hesap bombacısı', desc: 'Hesap makinesiyle 100 sayı sil', goal: 100, val: () => st_('calcKills'), rw: { item: ['cep', 4] } },
    { id: 'kirmizi50', name: 'Kırmızı kalem', desc: 'Kırmızı kalemle 50 sayı böl', goal: 50, val: () => st_('reds'), rw: { money: 100 } },
    { id: 'birlesik1', name: 'Beşi bir yerde', desc: 'Bir birleştirme yap', goal: 1, val: () => st_('merges'), rw: { money: 50 } },
    { id: 'birlesik10', name: 'Simyacı', desc: '10 birleştirme yap', goal: 10, val: () => st_('merges'), rw: { sp: 1 } },
    { id: 'set', name: 'Takım elbise', desc: 'Bir seti tamamla', goal: 1, val: () => (activeSet() ? 1 : 0), rw: { money: 100 } },
    { id: 'esya50', name: 'Kalemlik dolu', desc: '50 eşya topla', goal: 50, val: () => st_('items'), rw: { money: 150 } },
    { id: 'bolum10', name: 'İlk sayfa', desc: '10 bölüm geç', goal: 10, val: () => save.cleared.length, rw: { money: 200 } },
    { id: 'bolum50', name: 'Yarım defter', desc: '50 bölüm geç', goal: 50, val: () => save.cleared.length, rw: { sp: 1 } },
    { id: 'bolum100', name: 'Defter bitti', desc: '100 bölümün hepsini geç', goal: 100, val: () => save.cleared.length, rw: { sp: 1, item: ['grafik', 6] } },
    { id: 'sv10', name: 'Çalışkan', desc: 'Seviye 10 ol', goal: 10, val: () => save.level, rw: { money: 100 } },
    { id: 'sv30', name: 'Sınıf birincisi', desc: 'Seviye 30 ol', goal: 30, val: () => save.level, rw: { sp: 1 } },
    { id: 'yetenek1', name: 'Yeni yetenek', desc: 'Bir yetenek aç', goal: 1, val: () => spentSP(), rw: { money: 30 } },
    { id: 'imza', name: 'İmza', desc: 'Bir imza yetenek aç', goal: 1, val: () => SKILLS.filter(n => n.sig && skLv(n.id)).length, rw: { money: 300 } },
    { id: 'sonsuz10', name: 'Sonsuz yolda', desc: 'Sonsuz modda 10. dalgaya ulaş', goal: 10, val: () => save.endlessWave, rw: { money: 100 } },
    { id: 'sonsuz30', name: 'Dayanıklı', desc: 'Sonsuz modda 30. dalgaya ulaş', goal: 30, val: () => save.endlessWave, rw: { sp: 1 } },
    { id: 'sonsuz50', name: 'Sonsuzluk', desc: 'Sonsuz modda 50. dalgaya ulaş', goal: 50, val: () => save.endlessWave, rw: { item: ['grafik', 5] } },
    { id: 'gunluk1', name: 'Günaydın', desc: 'Bir günlük meydan okuma tamamla', goal: 1, val: () => st_('daily'), rw: { money: 100 } },
    { id: 'gunluk7', name: 'Bir hafta', desc: '7 günlük meydan okuma tamamla', goal: 7, val: () => st_('daily'), rw: { sp: 1 } },
    { id: 'atilma100', name: 'Fırtına', desc: '100 kez atıl', goal: 100, val: () => st_('dashes'), rw: { money: 100 } },
    { id: 'kopya', name: 'Kopya çeken', desc: 'Kopya kâğıdıyla diril', goal: 1, val: () => st_('revives'), rw: { money: 100 } },
  ];
  const rwText = rw => [rw.sp ? `+${rw.sp} yetenek puanı` : '', rw.money ? `+${rw.money} para` : '', rw.item ? `${RARITY[rw.item[1]].name} ${TYPE_BY[rw.item[0]].name}` : ''].filter(Boolean).join(' · ');
  function statMax(k, v) { if (v > st_(k)) { save.stats[k] = v; achCheck(); } }
  let achQueue = [], achShowing = false;
  function achCheck() {
    if (!save.ach) save.ach = {};
    let got = false;
    for (const A of ACH) {
      if (save.ach[A.id] || A.val() < A.goal) continue;
      save.ach[A.id] = Date.now(); got = true;
      if (A.rw.money) save.money += A.rw.money;
      if (A.rw.sp) save.sp += A.rw.sp;
      if (A.rw.item) addToBag(A.rw.item[0], A.rw.item[1]);
      achQueue.push(A);
    }
    if (got) { writeSave(); showAchToast(); }
  }
  function showAchToast() {
    if (achShowing || !achQueue.length) return;
    const A = achQueue.shift(), el = $('achToast');
    achShowing = true;
    el.innerHTML = `<span class="t">Başarım!</span><span class="n">${A.name}</span><span class="r">${rwText(A.rw)}</span>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    Snd.win();
    setTimeout(() => { el.classList.remove('show'); achShowing = false; setTimeout(showAchToast, 300); }, 2600);
  }
  let achBack = null;
  function showAch(back) {
    if (back) achBack = back;
    setMode('ach');
    const done = ACH.filter(A => save.ach[A.id]).length;
    $('achSum').textContent = `${done}/${ACH.length} başarım`;
    $('achList').innerHTML = ACH.map(A => {
      const ok = !!save.ach[A.id], v = Math.min(A.goal, A.val());
      return `<div class="ach${ok ? ' ok' : ''}"><span class="ck">${ok ? '✓' : ''}</span><span class="bd"><span class="nm">${A.name}</span>` +
        `<span class="ds">${A.desc}${!ok && A.goal > 1 ? ` · ${v}/${A.goal}` : ''}</span>` +
        (!ok && A.goal > 1 ? `<span class="bar"><i style="width:${Math.round(v / A.goal * 100)}%"></i></span>` : '') +
        `</span><span class="rw">${rwText(A.rw)}</span></div>`;
    }).join('');
    showOverlay('ach');
  }

  function pauseGame() { if (S.mode !== 'play') return; syncProgress(); setMode('pause'); S.pointer.down = false; S.keyFire = false; S.keys = {}; S.stick = null; S.aimTouch = null; showOverlay('pause'); }
  function resumeGame() { if (S.mode !== 'pause') return; Snd.init(); setMode('play'); showOverlay(null); }
  function toMenu() {
    const p = S.pointer; S = newState(); S.pointer = p; setMode('menu');
    $('menuTotals').textContent = `Seviye ${save.level} · ${save.money} para · ${save.sp} yetenek puanı · ${save.cleared.length}/${STAGES} bölüm`;
    if (save.refund) { $('menuTotals').textContent += ` · Eski eşyaların ${save.refund} paraya çevrildi`; delete save.refund; writeSave(); }
    showOverlay('menu');
  }
  const moneyMul = () => 1 + (S.gm ? S.gm.money / 100 : 0);

  // Can bitti: kopya kâğıdı varsa bölümde bir kez yarım canla diril
  function playerDown() {
    if (S.gm && S.gm.revive && !S.revived) {
      S.revived = true;
      S.hp = Math.ceil(S.maxHp / 2); S.iframes = 2.5; S.burnT = 0;
      burst(S.px, S.py - 30, 30, '#c98a00');
      popup(S.px, S.py - 120, [{ text: 'Kopya kâğıdı!', color: '#c98a00', size: 34, font: NUM_FONT }, { text: 'Yarım canla dirildin', color: INK, size: 20, font: UI_FONT }], 1.8);
      Snd.win();
      stat('revives');
      return;
    }
    gameOver();
  }

  function gameOver() {
    syncProgress();
    setMode('over');
    S.pointer.down = false; S.stick = null; S.aimTouch = null; S.quiz = null;
    const cleared = Math.max(0, S.wave - 1);
    let money;
    if (S.endless) {
      // sonsuz mod: skor = RP, her geçilen dalga 5 para
      money = Math.floor(5 * cleared * moneyMul());
      const best = S.rp > save.endlessBest;
      if (best) save.endlessBest = S.rp;
      $('ovSub').textContent = `Sonsuz mod · Dalga ${S.wave} · Skor ${S.rp} RP`;
      $('ovBest').textContent = best ? `Yeni rekor! · Toplam: ${save.money + money} para` : `Rekor: ${save.endlessBest} RP · en uzun dalga ${save.endlessWave} · Toplam: ${save.money + money} para`;
    } else {
      // bölüm ilerlemesine göre para: geçilen dalga oranında
      money = Math.floor(stageMoney(S.stage) * cleared / WAVES * moneyMul());
      $('ovSub').textContent = `${S.daily ? 'Günlük meydan okuma' : `Bölüm ${S.stage}`} · Dalga ${S.wave}/${WAVES} · Seviye ${S.level}`;
      $('ovBest').textContent = `Toplam: ${save.money + money} para`;
    }
    save.money += money;
    writeSave();
    $('ovRp').textContent = `+${money}`;
    setTimeout(() => { if (S.mode === 'over') showOverlay('over'); }, 900);
  }

  // ---------- güncelleme ----------
  function update(dt) {
    if (S.mode !== 'play') return;
    updatePlayer(dt);
    S.time += dt;

    S.fireCD -= dt;
    const firing = (S.pointer.down && S.pointer.mouse) || S.keyFire || !!S.aimTouch;
    if (firing && S.fireCD <= 0) fire();
    if (S.fireCD < -0.15) {
      const sh = shoulder();
      let a = null;
      if (S.pointer.mouse && S.pointer.inPlay) a = Math.atan2(S.pointer.y + S.cam.y - sh.y, S.pointer.x + S.cam.x - sh.x);
      else if (IS_TOUCH || !S.pointer.mouse) { const t = nearestEnemy(sh); if (t) a = Math.atan2(t.y - sh.y, t.x - sh.x); }
      if (a !== null) S.aim = lerpAngle(S.aim, a, Math.min(1, dt * 10));
    }

    // ÷ mermileri kendiliğinden dolar
    for (let i = 2; i < NW; i++) {
      if (S.ammo[i] < S.ammoCap) {
        S.ammoT[i] += dt;
        if (S.ammoT[i] >= S.gm.regen) { S.ammoT[i] = 0; S.ammo[i]++; S.cardShake[i] = 0.6; Snd.ammo(); }
      } else S.ammoT[i] = 0;
    }
    S.iframes = Math.max(0, S.iframes - dt);
    S.buffs.rapid = Math.max(0, S.buffs.rapid - dt);
    S.buffs.shield = Math.max(0, S.buffs.shield - dt);

    // dalga akışı (boss dalgalarında süre yok)
    if (S.waveActive && S.waveTime > 0) {
      S.waveLeft -= dt;
      if (S.waveLeft <= 0) waveTimeUp();
    }
    if (S.waveActive) {
      if (S.bossPending) {
        S.spawnT -= dt;
        if (S.spawnT <= 0) { spawnBoss(S.bossPending); S.bossPending = null; }
      } else if (S.spawnQueue.length) {
        S.spawnT -= dt;
        if (S.spawnT <= 0) {
          spawnSpec(S.spawnQueue.shift());
          S.spawnT = S.cfg.gap * Math.max(0.6, 1.15 - S.wave * 0.05);
        }
      } else if (S.enemies.every(e => e.trap)) {
        // uyanmamış sıfır tuzakları dalga bitince uçup gider
        for (const e of S.enemies) { e.dead = true; burst(e.x, e.y, 8, '#8a8580'); }
        S.enemies.length = 0;
        S.waveActive = false;
        S.waveTime = 0;
        S.bullets.length = 0;
        S.fires.length = 0; S.burnT = 0;
        syncProgress();
        if (!S.endless && S.wave >= WAVES) { stageClear(); return; }
        S.nextWaveT = 2.2;
        const bonus = S.wave * 10, heal = Math.min((isBossWave(S.wave) ? 30 : 10) + S.gm.waveHeal, S.maxHp - S.hp);
        S.rp += bonus; S.rpPop = 1;
        S.hp += heal;
        S.banner = { text: isBossWave(S.wave) ? 'Boss silindi!' : 'Dalga temiz!', sub: `+${bonus} RP${heal > 0 ? ` · +${heal} can` : ''}`, t: 0, life: 2.0 };
        Snd.wave();
      }
    } else if (S.nextWaveT > 0) {
      S.nextWaveT -= dt;
      if (S.nextWaveT <= 0) startWave();
    }

    updateShots(dt);
    updateEnemies(dt);
    if (S.mode !== 'play') return;
    updateRulers(dt);
    if (S.mode !== 'play') return;
    updateCompass(dt);
    updateStaplers(dt);
    updateInks(dt);
    updateCalcs(dt);
    updateBullets(dt);
    updateFires(dt);
    if (S.mode !== 'play') return;
    updateOrbs(dt);
    updateItems(dt);
  }

  const DASH_SPEED = 820, DASH_TIME = 0.2, DASH_CD = 3;
  function tryDash() {
    if (S.mode !== 'play' || !S.gm || !S.gm.dash || S.dashCD > 0) return;
    S.dashDir = S.moveDir != null ? S.moveDir : S.aim;
    S.dashT = DASH_TIME; S.dashCD = DASH_CD;
    Snd.dash();
    burst(S.px, S.py - 20, 8, '#2f6fd1');
    stat('dashes');
  }

  function updatePlayer(dt) {
    let mx = 0, my = 0;
    const k = S.keys;
    if (k.left) mx -= 1;
    if (k.right) mx += 1;
    if (k.up) my -= 1;
    if (k.down) my += 1;
    if (S.stick) {
      const dx = S.stick.x - S.stick.ox, dy = S.stick.y - S.stick.oy, l = Math.hypot(dx, dy);
      if (l > 6) { const m = Math.min(1, l / 60); mx += dx / l * m; my += dy / l * m; }
    }
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const r = Math.min(1, dt * 14);
    const ms = MOVE_SPEED * moveMul();
    S.pvx += (mx * ms - S.pvx) * r;
    S.pvy += (my * ms - S.pvy) * r;
    S.moveDir = ml > 0.1 ? Math.atan2(my, mx) : null;
    // atılma: kısa süre hızlı kayar, hasar almaz
    S.dashCD = Math.max(0, (S.dashCD || 0) - dt);
    if (S.dashT > 0) {
      S.dashT -= dt;
      S.pvx = Math.cos(S.dashDir) * DASH_SPEED; S.pvy = Math.sin(S.dashDir) * DASH_SPEED;
      S.iframes = Math.max(S.iframes, 0.12);
      addPart('line', S.px + rand(-10, 10), S.py - 20 + rand(-25, 25), -S.pvx * 0.2, -S.pvy * 0.2, 0.25, '#2f6fd1', 2.5);
    }
    S.px += S.pvx * dt;
    S.py += S.pvy * dt;
    // devrilmiş cetveller duvardır: ayak noktası içlerinden geçemez
    const foot = { x: S.px, y: S.py + FOOT_DY };
    for (const rl of S.rulers) if (rl.state === 'down') collideRuler(rl, foot, 16);
    S.px = foot.x;
    S.py = foot.y - FOOT_DY;
    updateCamera(dt);
    genChunks();
    // kauçuk silgi yere sürtünür, arkasında yıpranmış kağıt izi bırakır
    if (S.gm && S.gm.eraser === 'kaucuk') {
      const sp = Math.hypot(S.pvx, S.pvy);
      S.scuffD += sp * dt;
      if (S.scuffD > 12 && sp > 20) {
        S.scuffD = 0;
        const a = Math.atan2(S.pvy, S.pvx);
        S.scuffs.push({ x: S.px - Math.cos(a) * 26, y: S.py + FOOT_DY - Math.sin(a) * 10, a, t: 0, seed: Math.random() * 50 });
        if (S.scuffs.length > 160) S.scuffs.shift();
      }
    }
    for (const sc of S.scuffs) sc.t += dt;
    S.scuffs = S.scuffs.filter(sc => sc.t < 7);
    S.walk += Math.hypot(S.pvx, S.pvy) * dt * 0.06;
  }

  function updateShots(dt) {
    for (const s of S.shots) {
      s.age += dt;
      if (s.target && !s.target.dead) {
        const cur = Math.atan2(s.vy, s.vx);
        const want = Math.atan2(s.target.y - s.y, s.target.x - s.x);
        const d = ((want - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const a = cur + clamp(d, -10 * dt, 10 * dt);
        s.vx = Math.cos(a) * SHOT_SPEED; s.vy = Math.sin(a) * SHOT_SPEED;
      }
      s.trail.push(s.x, s.y);
      if (s.trail.length > 16) s.trail.splice(0, 2);
      s.x += s.vx * dt; s.y += s.vy * dt;
      // kalem yalnızca ekranda görünen düşmanlara değer
      for (const e of S.enemies) {
        if (e.dead || e.undef || e.write < 1 || !onScreen(e)) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + 12) {
          hitEnemy(e, s); s.dead = true;
          // çift vuruş yeteneği: aynı atış bir kez daha işler
          if (!e.dead && S.gm.dbl && Math.random() < S.gm.dbl) { addLabel(e.x, e.y - e.r - 20, 'Çift!', '#d43a2f', 22); hitEnemy(e, s); }
          break;
        }
      }
      if (!onScreen(s, 30)) s.dead = true;
    }
    S.shots = S.shots.filter(s => !s.dead);
  }

  function updateEnemies(dt) {
    const es = S.enemies;
    const cx = S.px, cy = S.py - 20;
    for (const e of es) {
      e.pop = Math.max(0, e.pop - dt * 4.5);
      e.change = Math.max(0, e.change - dt * 3.2);
      e.flash = Math.max(0, e.flash - dt * 5);
      if (e.write < 1) { e.write = Math.min(1, e.write + dt * 2.2); continue; }
      if (e.coffee > 0) e.coffee = Math.max(0, e.coffee - dt);
      if (e.grow) {
        e.growAge += dt; e.growPulse = Math.max(0, e.growPulse - dt * 3);
        e.growT -= dt;
        if (e.growT <= 0) {
          e.growT = Math.max(GROW_MIN, GROW_START - e.growAge * 0.04);
          if (e.value !== 0 && Math.abs(e.value) < 99999) {
            e.prev = e.value; e.value += Math.sign(e.value); e.growPulse = 1; e.pop = Math.max(e.pop, 0.25);
            e.r = enemyRadius(e);
          }
        }
      }
      if (e.flip) {
        e.flipAnim = Math.max(0, e.flipAnim - dt * 4);
        e.flipT -= dt;
        if (e.flipT <= 0) {
          e.flipT += FLIP_TIME;
          if (e.value !== 0) {
            e.prev = e.value; e.value = -e.value; e.flipAnim = 1;
            e.r = enemyRadius(e);
            if (onScreen(e)) Snd.tone(e.value > 0 ? 700 : 420, 0.06, 'sine', 0.025, e.value > 0 ? 200 : -150);
          }
        }
      }
      if (e.undef) { updateUndef(e, dt); if (S.mode !== 'play') return; continue; }
      if (e.heal) {
        e.healPulse = Math.max(0, e.healPulse - dt * 1.5);
        e.healT -= dt;
        if (e.healT <= 0) { e.healT = 3; healAura(e); }
      }
      if (e.boss) {
        updateBoss(e, dt);
        if (S.mode !== 'play') return;
        if (e.dashState === 1) { e.vx *= 0.8; e.vy *= 0.8; continue; }       // atılmadan önce titrer
        if (e.dashState === 2) { const sp = e.A.dashSpd || 430; e.vx = Math.cos(e.dashDir) * sp; e.vy = Math.sin(e.dashDir) * sp; continue; }
        if (e.daze > 0) { e.daze -= dt; e.vx *= 0.8; e.vy *= 0.8; continue; }  // boynuz hücumundan sonra sersem
        if (e.stompState === 1) { e.vx *= 0.85; e.vy *= 0.85; continue; }      // yer sarsmadan önce hazırlanır
      }
      // zımbalı sıra: baştaki %50 hızla yürür, diğerleri bir öndekinin arkasına dizilir
      if (e.chain) {
        const m = e.chain.members, idx = m.indexOf(e);
        if (idx > 0) {
          const pr = m[idx - 1], gx = e.x - pr.x, gy = e.y - pr.y, gl = Math.hypot(gx, gy) || 1, gap = pr.r + e.r + 6;
          const wx = pr.x + gx / gl * gap, wy = pr.y + gy / gl * gap;
          e.vx = (wx - e.x) * 8 + pr.vx * 0.5; e.vy = (wy - e.y) * 8 + pr.vy * 0.5;
          continue;
        }
      }
      const dx = cx - e.x, dy = cy - e.y, d = Math.hypot(dx, dy) || 1;
      e.wob += dt * 2.2;
      const nx = -dy / d, ny = dx / d, w = Math.sin(e.wob) * 0.45;
      if (e.slowT > 0) e.slowT -= dt;
      const spd = e.spd * (e.chain ? (S.gm && S.gm.usta >= 3 ? 0.3 : 0.5) : 1) * (e.slowT > 0 ? 0.5 : 1);
      let tx = (dx / d + nx * w) * spd, ty = (dy / d + ny * w) * spd;
      if (e.trap) { tx = Math.cos(e.wob * 0.4 + e.id) * e.spd; ty = Math.sin(e.wob * 0.3 + e.id * 2) * e.spd; }
      else if (e.heal && d < 230) { tx = (-dx / d * 0.6 + nx * w) * e.spd; ty = (-dy / d * 0.6 + ny * w) * e.spd; }   // şifacı arkada kalır
      const k = Math.min(1, dt * 2);
      e.vx += (tx - e.vx) * k; e.vy += (ty - e.vy) * k;
    }
    // sayılar üst üste binmesin
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.dead || a.write < 1) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.dead || b.write < 1 || (a.chain && a.chain === b.chain)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const min = a.r + b.r + 8;
        if (d < min) {
          // bosslar ağırdır: küçük sayıları iter ama kendisi pek kımıldamaz
          const wa = a.boss && !b.boss ? 0.1 : (b.boss && !a.boss ? 0.9 : 0.5);
          const push = min - d;
          a.x -= dx / d * push * wa; a.y -= dy / d * push * wa;
          b.x += dx / d * push * (1 - wa); b.y += dy / d * push * (1 - wa);
        }
      }
    }
    for (const e of es) {
      if (e.dead || e.write < 1) continue;
      e.x += e.vx * dt; e.y += e.vy * dt;
      for (const rl of S.rulers) if (rl.state === 'down') collideRuler(rl, e, e.boss ? e.r * 0.7 : e.r * 0.8);
      if (Math.hypot(cx - e.x, cy - e.y) < (e.boss ? e.r * 0.85 : e.r) + 26) hurtPlayer(e);
      if (S.mode !== 'play') break;
    }
    S.enemies = S.enemies.filter(e => !e.dead);
    updateChains();
  }

  function updateOrbs(dt) {
    const cx = S.px, cy = S.py - 20;
    for (const o of S.orbs) {
      o.age += dt;
      const dx = cx - o.x, dy = cy - o.y, d = Math.hypot(dx, dy) || 1;
      if (o.age > 0.35 || d < 140 * S.gm.magnet) {
        const pull = 900 + o.age * 1200;
        o.vx += dx / d * pull * dt; o.vy += dy / d * pull * dt;
        o.vx *= Math.pow(0.15, dt); o.vy *= Math.pow(0.15, dt);
      } else { o.vx *= Math.pow(0.02, dt); o.vy *= Math.pow(0.02, dt); }
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (d < 24) { o.dead = true; Snd.xp(); gainXP(o.val * (1 + S.gm.xp / 100)); if (S.mode !== 'play') break; }
    }
    S.orbs = S.orbs.filter(o => !o.dead);
  }

  function updateFx(dt) {
    for (const p of S.parts) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.type === 'crumb') { p.vy += 600 * dt; p.vx *= 0.98; }
      else if (p.type !== 'label') { p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); }
      p.rot += dt * 6;
    }
    S.parts = S.parts.filter(p => p.life > 0);
    for (const p of S.popups) p.t += dt;
    S.popups = S.popups.filter(p => p.t < p.life);
    if (S.banner) { S.banner.t += dt; if (S.banner.t > S.banner.life) S.banner = null; }
    S.recoil = Math.max(0, S.recoil - dt * 9);
    S.hurt = Math.max(0, S.hurt - dt * 2);
    S.shake = Math.max(0, S.shake - dt * 45);
    S.rpPop = Math.max(0, S.rpPop - dt * 4);
    for (let i = 0; i < S.cardShake.length; i++) S.cardShake[i] = Math.max(0, S.cardShake[i] - dt * 4);
    S.rpShown += (S.rp - S.rpShown) * Math.min(1, dt * 10);
    if (Math.abs(S.rp - S.rpShown) < 0.5) S.rpShown = S.rp;
    S.hpShown += (S.hp - S.hpShown) * Math.min(1, dt * 6);
    const xpFrac = S.xp / xpNeed(S.level);
    S.xpShown += (xpFrac - S.xpShown) * Math.min(1, dt * 8);
    if (xpFrac < S.xpShown - 0.5) S.xpShown = xpFrac;
  }

  // ---------- çizim ----------
  function drawText(text, x, y, size, color, font, seed, alpha = 1) {
    ctx.font = `${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * 0.3;
    ctx.fillText(text, x + noise(seed) * 1.8, y + noise(seed + 3) * 1.8);
    ctx.globalAlpha = alpha;
    ctx.fillText(text, x + noise(seed + 7) * 0.6, y + noise(seed + 9) * 0.6);
    ctx.globalAlpha = 1;
  }

  function drawEnemies(boil) {
    // şifacı auraları: yeşil kesik çember, her +1'de nabız atar
    for (const e of S.enemies) {
      if (!e.heal || e.write < 1) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(47,154,106,${0.3 + e.healPulse * 0.5})`; ctx.lineWidth = 2 + e.healPulse * 3;
      ctx.setLineDash([8, 8]); ctx.lineDashOffset = clock * 20;
      ctx.beginPath(); ctx.arc(e.x, e.y, HEAL_R, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(47,154,106,${0.04 + e.healPulse * 0.1})`; ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of S.enemies) {
      if (e.boss) { drawBoss(e, boil); continue; }
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.beginPath(); ctx.ellipse(4, e.r * 0.75, e.r * 0.8, 7, 0, 0, Math.PI * 2); ctx.fill();
      if (e.rage) {
        // 2× hızlı: kırmızı hız çizgileri
        const a = Math.atan2(e.vy, e.vx);
        ctx.strokeStyle = 'rgba(212,58,47,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const ox = -Math.sin(a) * k * 12, oy = Math.cos(a) * k * 12, l0 = e.r * 0.9, l1 = l0 + 14 + (k === 0 ? 10 : 0);
          ctx.beginPath(); ctx.moveTo(-Math.cos(a) * l0 + ox, -Math.sin(a) * l0 + oy); ctx.lineTo(-Math.cos(a) * l1 + ox, -Math.sin(a) * l1 + oy); ctx.stroke();
        }
      }
      ctx.rotate(noise(e.id * 13 + boil) * 0.04 + Math.sin(e.wob) * 0.07);
      let sc = (1 + e.pop * 0.45) * (e.shard ? 0.75 : 1);
      if (e.write < 1) sc *= Math.max(0.01, easeOutBack(e.write));
      if (e.flip) {
        // işaret değişirken kart gibi döner; kalan süre halkası
        const pos = e.value > 0, col = pos ? '#c0392b' : '#2f6fd1';
        ctx.strokeStyle = col; ctx.globalAlpha = 0.18; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 4, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = e.flipT < 0.6 && Math.floor(clock * 12) % 2 ? 0.4 : 0.85; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, e.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (e.flipT / FLIP_TIME)); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.font = `18px ${NUM_FONT}`; ctx.fillStyle = col;
        ctx.fillText('±', -e.r - 2, -e.r * 0.7);
        ctx.scale(Math.max(0.08, Math.abs(Math.cos(e.flipAnim * Math.PI))), 1);
      }
      ctx.scale(sc, sc);
      const stained = e.coffee > 0;
      if (e.paint) { ctx.fillStyle = hexA(e.paint, 0.45); ctx.beginPath(); ctx.ellipse(0, 2, e.r * 0.95, e.r * 0.62, -0.15, 0, Math.PI * 2); ctx.fill(); }
      if (e.slowT > 0) { ctx.strokeStyle = 'rgba(47,111,209,0.6)'; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = clock * 2 + k * 2.1; ctx.beginPath(); ctx.arc(Math.cos(a) * e.r * 0.8, Math.sin(a) * e.r * 0.5 + 14, 3, 0, Math.PI * 2); ctx.stroke(); } }
      if (e.change > 0 && !stained) {
        const k = 1 - e.change;
        drawText(fmt(e.prev), k * 18, -k * 34, 46 * (1 - k * 0.4), '#8a8580', NUM_FONT, e.id + boil, e.change * 0.55);
      }
      const color = e.flash > 0.45 ? RED : (e.value < 0 ? NEG_INK : INK);
      if (e.trap) {
        // uyuyan sıfır: soluk, zararsız görünür
        drawText('0', 0, 0, 46, '#9a948c', NUM_FONT, e.id * 7 + boil);
        ctx.font = `16px ${UI_FONT}`; ctx.fillStyle = 'rgba(31,29,27,0.45)';
        const zz = (clock * 0.8 + e.id * 0.3) % 1;
        ctx.fillText('z', 18 + zz * 8, -22 - zz * 14);
        ctx.fillText('z', 26 + zz * 6, -34 - zz * 10);
      } else if (e.base && e.exp) {
        // üslü sayı: taban + küçük üs
        const bt = powBase(e);
        ctx.font = `46px ${NUM_FONT}`;
        const bw = ctx.measureText(bt).width;
        drawText(bt, -8, 4, 46, color, NUM_FONT, e.id * 7 + boil);
        drawText(String(e.exp), bw / 2 + 2, -18, 26, '#0f7f8f', NUM_FONT, e.id * 3 + boil);
      } else if (e.den != null) {
        // kesirli sayı: pay / çizgi / payda. Tanımsızken titrer, mor yanıp söner
        const U = e.undef, arm = U && U.phase === 'arm';
        const blink = arm && Math.floor(U.t * (4 + U.t * 6)) % 2 === 0;
        const jit = U ? 2.5 : 0, col = U ? (blink ? RED : '#8e44d8') : color;
        if (U) ctx.translate(rand(-jit, jit), rand(-jit, jit));
        ctx.font = `34px ${NUM_FONT}`;
        const tw = Math.max(ctx.measureText(fmt(e.value)).width, ctx.measureText(String(e.den)).width) + 10;
        drawText(fmt(e.value), 0, -18, 34, col, NUM_FONT, e.id * 7 + boil);
        ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-tw / 2, 1 + noise(e.id + boil) * 1.2); ctx.lineTo(tw / 2, 1 + noise(e.id + boil + 4) * 1.2); ctx.stroke();
        drawText(String(e.den), 0, 21, 34, U ? col : '#0f7f8f', NUM_FONT, e.id * 5 + boil);
        if (U) {
          ctx.font = `15px ${NUM_FONT}`; ctx.fillStyle = '#8e44d8'; ctx.fillText('TANIMSIZ', 0, -e.r - 8);
          if (arm) {
            ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
            ctx.beginPath(); ctx.arc(0, 0, e.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - U.t / UNDEF_ARM)); ctx.stroke();
            ctx.globalAlpha = 0.18 + (blink ? 0.15 : 0); ctx.fillStyle = RED;
            ctx.beginPath(); ctx.arc(0, 0, UNDEF_R, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      } else if (e.fact) {
        // faktöriyel: sayı + turkuaz ünlem
        const bt = fmt(e.value);
        ctx.font = `46px ${NUM_FONT}`;
        const bw = ctx.measureText(bt).width;
        drawText(bt, -9, 0, 46, color, NUM_FONT, e.id * 7 + boil);
        drawText('!', bw / 2 + 4, 0, 46, '#0f7f8f', NUM_FONT, e.id * 3 + boil);
      } else {
        drawText(fmt(e.value), 0, 0, 46, color, NUM_FONT, e.id * 7 + boil);
        if (e.armor > 0) {
          // mutlak değer zırhı: iki kalın dikey çizgi, kırıldıkça incelir
          ctx.font = `46px ${NUM_FONT}`;
          const tw = ctx.measureText(fmt(e.value)).width;
          const per = e.armorMax / 2;
          for (const side of [-1, 1]) {
            const left = side < 0 ? Math.ceil(e.armor / 2) : Math.floor(e.armor / 2);
            if (left <= 0) continue;
            const bx = side * (tw / 2 + 12);
            ctx.strokeStyle = '#5b6b8a'; ctx.lineCap = 'round';
            ctx.lineWidth = 3 + 4 * (left / per);
            ctx.beginPath(); ctx.moveTo(bx + noise(e.id + side) * 1.5, -26); ctx.lineTo(bx + noise(e.id + side + 2) * 1.5, 26); ctx.stroke();
          }
        }
        if (e.grow) {
          // büyüyen sayı: dışa doğru oklar, her büyümede nabız
          const col = e.value < 0 ? '#2f6fd1' : '#c0392b', R = e.r * (0.95 + e.growPulse * 0.25);
          ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.35 + e.growPulse * 0.5;
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), sn = Math.sin(a);
            ctx.beginPath(); ctx.moveTo(c * R, sn * R); ctx.lineTo(c * (R + 12), sn * (R + 12)); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(c * (R + 12) - (c - sn) * 5, sn * (R + 12) - (sn + c) * 5); ctx.lineTo(c * (R + 12), sn * (R + 12)); ctx.lineTo(c * (R + 12) - (c + sn) * 5, sn * (R + 12) - (sn - c) * 5); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        if (e.heal) {
          ctx.fillStyle = '#2f9a6a'; ctx.strokeStyle = PAPER; ctx.lineWidth = 3;
          const hx = e.r * 0.8, hy = -24;
          ctx.beginPath(); ctx.arc(hx, hy, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.font = `17px ${NUM_FONT}`; ctx.fillStyle = '#fff'; ctx.fillText('+1', hx, hy + 1);
          // sıradaki +1'e kalan süre
          ctx.strokeStyle = '#2f9a6a'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(hx, hy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - e.healT / 3)); ctx.stroke();
        }
      }
      if (stained) drawCoffee(e);
      ctx.restore();
    }
  }

  // Kahve lekesi: 10 saniyede yavaş yavaş kurur, kurudukça sayı görünür
  function drawCoffee(e) {
    const k = e.coffee / 10, a = Math.min(1, k * 1.5);
    const R = e.r + 8;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#7a4a24';
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const ang = (i / 18) * Math.PI * 2, rr = R * (0.88 + noise(e.id * 31 + i) * 0.12);
      i ? ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.85) : ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.85);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4e2c12'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#9a6435';
    ctx.beginPath(); ctx.arc(R * 0.7, -R * 0.55, 6, 0, Math.PI * 2); ctx.arc(-R * 0.8, R * 0.5, 4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a * 0.8;
    ctx.font = `30px ${NUM_FONT}`; ctx.fillStyle = '#f3e3cf';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }

  function drawRulerShape(x0, y0, x1, y1, lying, seed) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l * RULER_HW, ny = dx / l * RULER_HW;
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    if (lying) { ctx.beginPath(); ctx.moveTo(x0 + nx + 4, y0 + ny + 6); ctx.lineTo(x1 + nx + 4, y1 + ny + 6); ctx.lineTo(x1 - nx + 4, y1 - ny + 6); ctx.lineTo(x0 - nx + 4, y0 - ny + 6); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(x0 + 8, y0 + 2, 22, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(x0 + nx, y0 + ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.lineTo(x1 - nx, y1 - ny); ctx.lineTo(x0 - nx, y0 - ny); ctx.closePath();
    ctx.fillStyle = '#f2d27a'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
    // cm çizgileri
    ctx.strokeStyle = 'rgba(31,29,27,0.7)'; ctx.lineWidth = 1.3;
    const ux = dx / l, uy = dy / l, sx = -uy, sy = ux, steps = Math.floor(l / 10);
    for (let k = 1; k < steps; k++) {
      const px = x0 + ux * k * 10 - sx * RULER_HW, py = y0 + uy * k * 10 - sy * RULER_HW, m = k % 5 ? 5 : 10;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + sx * m, py + sy * m); ctx.stroke();
    }
  }

  function drawRulers(boil, front) {
    const fy = S.py + FOOT_DY;
    for (const rl of S.rulers) {
      if (!onScreen(rl, RULER_L + 20)) continue;
      const up = rl.state !== 'down';
      if (up && front !== (rl.y > fy)) continue;
      if (!up && front) continue;
      if (rl.state === 'down') { const t = rulerTip(rl); drawRulerShape(rl.x, rl.y, t.x, t.y, true, rl.x); continue; }
      // dik ya da devriliyor: 3B ucun ekrana izdüşümü
      const ease = rl.state === 'fall' ? rl.f * rl.f : 0;
      const phi = ease * Math.PI / 2 + (rl.state === 'wobble' ? Math.sin(rl.t * 40) * (0.03 + 0.06 * rl.t / RULER_WOBBLE) : 0);
      const dir = rl.state === 'up' ? -Math.PI / 2 : rl.dir;
      const hor = Math.sin(phi) * RULER_L, ver = Math.cos(phi) * RULER_L * RULER_UP;
      const tx = rl.x + Math.cos(dir) * hor, ty = rl.y + Math.sin(dir) * hor - ver;
      if (rl.state === 'wobble' || rl.state === 'fall') {
        // düşeceği yeri göster
        const t = rulerTip(rl);
        ctx.save(); ctx.strokeStyle = 'rgba(212,58,47,0.55)'; ctx.lineWidth = RULER_HW * 2; ctx.lineCap = 'round'; ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.moveTo(rl.x, rl.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.restore();
      }
      drawRulerShape(rl.x, rl.y, tx, ty, false, rl.x);
    }
  }

  function drawCompass(boil) {
    for (const C of S.compasses) if (Math.abs(C.x - S.px) < W + COMPASS_R && Math.abs(C.y - S.py) < H) drawOneCompass(C, boil);
  }
  function drawOneCompass(C, boil) {
    ctx.save();
    if (C.state === 'draw' || C.state === 'on') {
      const end = C.state === 'draw' ? C.ang : Math.PI * 2;
      const fade = C.state === 'on' && C.t > COMPASS_ON - 1.5 && Math.floor(clock * 8) % 2 === 0 ? 0.4 : 1;
      ctx.globalAlpha = fade;
      if (C.state === 'on') { ctx.fillStyle = 'rgba(15,127,143,0.08)'; ctx.beginPath(); ctx.arc(C.x, C.y, COMPASS_R, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(C.x, C.y, COMPASS_R + noise(boil) * 0.6, -Math.PI / 2, -Math.PI / 2 + end); ctx.stroke();
      ctx.globalAlpha = 1;
      // pergelin kalem bacağı çemberi çizerek döner
      const a = -Math.PI / 2 + (C.state === 'draw' ? C.ang : C.ang);
      const px = C.x + Math.cos(a) * COMPASS_R, py = C.y + Math.sin(a) * COMPASS_R;
      const hx = C.x + Math.cos(a) * COMPASS_R * 0.5, hy = C.y + Math.sin(a) * COMPASS_R * 0.5 - 60;
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(C.x, C.y); ctx.lineTo(hx, hy); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8c35a'; ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
      if (C.state === 'on') {
        ctx.font = `18px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#0f7f8f';
        ctx.fillText(`her sn 5 sıfıra · ${Math.ceil(COMPASS_ON - C.t)}`, C.x, C.y + COMPASS_R + 18);
      }
    } else {
      // bekleyen pergel: bölge halkası + dolum yayı
      const ready = C.state === 'idle';
      ctx.globalAlpha = ready ? 1 : 0.4;
      ctx.strokeStyle = 'rgba(15,127,143,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(C.x, C.y, COMPASS_ZONE, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (ready && C.prog > 0) {
        ctx.strokeStyle = '#0f7f8f'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(C.x, C.y, COMPASS_ZONE, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (C.prog / compassNeed())); ctx.stroke();
        ctx.font = `20px ${NUM_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#0f7f8f';
        ctx.fillText(`${Math.ceil(compassNeed() - C.prog)}`, C.x, C.y - COMPASS_ZONE - 12);
      }
      // ayakta duran pergel
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
      const sw = Math.sin(clock * 2) * 2;
      ctx.beginPath(); ctx.moveTo(C.x - 16, C.y + 8); ctx.lineTo(C.x + sw, C.y - 44); ctx.lineTo(C.x + 16, C.y + 8); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(C.x + sw, C.y - 46, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8c35a'; ctx.fillRect(C.x + 13, C.y + 2, 6, 9);
      if (!ready) { ctx.font = `16px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.fillText(`${Math.ceil(COMPASS_COOL - C.t)} sn`, C.x, C.y + 30); }
    }
    ctx.restore();
  }

  // Masa zımbası (yandan): koyu taban + menteşeli renkli kol. Sayarken titrer, sonra çat diye iner.
  function drawStaplers(boil, front) {
    const fy = S.py + FOOT_DY;
    for (const st of S.staplers) {
      if (front !== (st.y > fy)) continue;
      if (!onScreen(st, 300)) continue;
      ctx.save();
      // menzil halkası
      if (st.state === 'count' || st.state === 'slam') {
        ctx.strokeStyle = 'rgba(91,107,138,0.5)'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -clock * 60;
        ctx.beginPath(); ctx.arc(st.x, st.y, STAPLE_R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(91,107,138,0.06)'; ctx.fill();
      } else if (st.state === 'idle') {
        ctx.strokeStyle = 'rgba(91,107,138,0.4)'; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
        ctx.beginPath(); ctx.arc(st.x, st.y, STAPLE_TRIG, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      let arm = 0, jx = 0, sq = 1;
      if (st.state === 'count') { const k = st.t / STAPLE_COUNT; arm = -0.15 - k * 0.35 + Math.sin(st.t * (10 + k * 30)) * 0.05 * (1 + k * 2); jx = Math.sin(st.t * 50) * k * 2.5; }
      else if (st.state === 'slam') { arm = st.t < 0.18 ? -0.5 - st.t * 2 : (st.t < 0.28 ? -0.86 + (st.t - 0.18) * 8.6 : 0); sq = st.t > 0.28 && st.t < 0.5 ? 1 - Math.sin((st.t - 0.28) / 0.22 * Math.PI) * 0.25 : 1; }
      else if (st.state === 'cool') ctx.globalAlpha = 0.55;
      ctx.translate(st.x + jx, st.y);
      ctx.scale(1 + (1 - sq) * 0.6, sq);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(4, 4, 50, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      rrect(-46, -12, 92, 14, 5); ctx.fillStyle = '#3f444c'; ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(-40, -14); ctx.rotate(arm);
      rrect(-4, -16, 90, 17, 7); ctx.fillStyle = '#d8423a'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(6, -13, 60, 3);
      ctx.restore();
      ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(-40, -14, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (st.state === 'count') {
        const n = Math.ceil(STAPLE_COUNT - st.t), f = 1 - (st.t % 1);
        ctx.font = `${44 + f * 22}px ${NUM_FONT}`; ctx.lineWidth = 6; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round';
        ctx.strokeText(String(n), st.x, st.y - 70); ctx.fillStyle = '#5b6b8a'; ctx.fillText(String(n), st.x, st.y - 70);
      } else if (st.state === 'cool') {
        ctx.font = `16px ${UI_FONT}`; ctx.fillStyle = INK; ctx.fillText(`${Math.ceil(STAPLE_COOL - st.t)} sn`, st.x, st.y + 26);
      }
    }
  }

  // Zımbalı sayıların arasındaki tel
  function drawChains() {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const c of S.chains) {
      const m = c.members;
      for (let i = 1; i < m.length; i++) {
        const a = m[i - 1], b = m[i];
        const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, half = Math.min(30, l * 0.35), leg = 9;
        const p0x = mx - ux * half, p0y = my - uy * half, p1x = mx + ux * half, p1y = my + uy * half;
        for (const [col, w] of [[INK, 6], ['#b7bec8', 3]]) {
          ctx.strokeStyle = col; ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(p0x + uy * leg, p0y - ux * leg); ctx.lineTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p1x + uy * leg, p1y - ux * leg);
          ctx.stroke();
        }
      }
    }
  }

  // Ekran dışındaki eşya ve sayıları kenarda oklarla göster
  function drawOffscreen() {
    const cx = S.px - S.cam.x, cy = S.py - 17 - S.cam.y;
    const L = 16, R = W - 16, T = PLAY_TOP + 14, B = PLAY_BOTTOM - 14;
    const arrow = (wx, wy, color, size) => {
      const dx = wx - S.cam.x - cx, dy = wy - S.cam.y - cy;
      const k = Math.min(dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity, dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity);
      const x = cx + dx * k, y = cy + dy * k, a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = color; ctx.strokeStyle = PAPER; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, -size * 0.7); ctx.lineTo(-size * 0.7, size * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    };
    for (const e of S.enemies) if (!e.dead && !e.trap && !onScreen(e)) arrow(e.x, e.y, e.boss ? '#e0407a' : (e.rage ? RED : 'rgba(31,29,27,0.55)'), e.boss ? 14 : 7);
    for (const it of S.items) if (!onScreen(it)) arrow(it.x, it.y, RARITY[it.r].color, 11);
  }

  // ---------- eşya görselleri: her kalem ve eşya el çizimi; ±24 birimlik alana çizilir ----------
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  // Çapraz duran kalem gövdesi: gövde rengi, uç rengi ve arka kısım
  function penShape(c, body, cap, nib, opts = {}) {
    c.save(); c.rotate(-Math.PI / 4);
    c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
    const L = opts.len || 40, W = opts.w || 9, x0 = -L / 2;
    // uç
    c.fillStyle = nib; c.beginPath(); c.moveTo(L / 2 - 2, -W / 2); c.lineTo(L / 2 + (opts.tip || 10), 0); c.lineTo(L / 2 - 2, W / 2); c.closePath(); c.fill(); c.stroke();
    if (opts.lead) { c.fillStyle = opts.lead; c.beginPath(); c.moveTo(L / 2 + (opts.tip || 10) - 4, -1.6); c.lineTo(L / 2 + (opts.tip || 10), 0); c.lineTo(L / 2 + (opts.tip || 10) - 4, 1.6); c.fill(); }
    // gövde
    c.fillStyle = body; rr(c, x0, -W / 2, L, W, opts.round ? W / 2 : 2); c.fill(); c.stroke();
    if (opts.stripe) { c.fillStyle = opts.stripe; c.fillRect(x0 + 4, -W / 2 + 1.5, L - 8, 2); }
    // arka kısım
    c.fillStyle = cap; rr(c, x0 - 8, -W / 2 - (opts.capW || 0), 10, W + (opts.capW || 0) * 2, 2); c.fill(); c.stroke();
    if (opts.clip) { c.fillStyle = opts.clip; c.fillRect(x0 + 2, -W / 2 - 4, 14, 3); c.strokeRect(x0 + 2, -W / 2 - 4, 14, 3); }
    c.restore();
  }
  // Hamur silgi: gri, yoğrulmuş, düzensiz bir topak
  function drawPutty(c, sc = 1) {
    c.save(); c.scale(sc, sc);
    c.lineWidth = 2 / sc * 0.5 + 1.5; c.strokeStyle = INK; c.lineJoin = 'round';
    c.fillStyle = '#8e9096';
    c.beginPath();
    c.moveTo(-22, 4); c.bezierCurveTo(-26, -10, -10, -18, 0, -13); c.bezierCurveTo(8, -22, 26, -14, 22, -2);
    c.bezierCurveTo(28, 8, 18, 20, 6, 15); c.bezierCurveTo(-2, 22, -20, 20, -22, 4); c.closePath(); c.fill(); c.stroke();
    // kıvrımlar ve parlak yerler
    c.strokeStyle = 'rgba(60,62,68,0.6)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-12, -4); c.quadraticCurveTo(-2, 2, 8, -6); c.moveTo(-6, 9); c.quadraticCurveTo(4, 4, 14, 8); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-8, -9, 6, 3, -0.3, 0, Math.PI * 2); c.ellipse(12, -10, 3, 2, 0.2, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  // Kauçuk silgi: yeşil, kenarında krem şerit, köşeleri yuvarlak (marka yazısı yok)
  function drawRubber(c, sc = 1) {
    c.save(); c.scale(sc, sc); c.rotate(-0.35);
    c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
    c.fillStyle = '#2f8f6a'; rr(c, -26, -4, 52, 14, 4); c.fill(); c.stroke();          // yan yüz
    c.fillStyle = '#efe6c0'; c.fillRect(-25, 1, 50, 3);                                 // krem şerit
    c.fillStyle = '#3fae82'; rr(c, -24, -14, 50, 12, 4); c.fill(); c.stroke();         // üst yüz
    c.strokeStyle = 'rgba(20,40,30,0.7)'; c.lineWidth = 1.2; c.strokeRect(-19, -12, 6, 7);
    c.beginPath(); c.moveTo(-17, -6); c.lineTo(-16, -11); c.lineTo(-15, -6); c.stroke();
    c.fillStyle = 'rgba(20,40,30,0.55)'; c.fillRect(-8, -10, 20, 2); c.fillRect(-8, -6.5, 14, 2);
    c.restore();
  }
  // Uçlu kalem (tombul, lastik tutamaklı); slim = 0.5 için ince ve gri
  function drawMech(c, slim) {
    c.save(); c.rotate(-Math.PI / 4);
    c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
    const W = slim ? 7 : 11, body = slim ? '#6b7f99' : '#26282e';
    // metal koni + uç
    c.fillStyle = '#c9ced6'; c.beginPath(); c.moveTo(14, -W / 2); c.lineTo(24, -1.5); c.lineTo(24, 1.5); c.lineTo(14, W / 2); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.moveTo(24, 0); c.lineTo(29, 0); c.stroke();
    c.lineWidth = 2;
    // lastik tutamak
    c.fillStyle = slim ? '#9aa1ab' : '#141518'; rr(c, -2, -W / 2 - 1, 17, W + 2, 3); c.fill(); c.stroke();
    c.strokeStyle = slim ? 'rgba(40,40,40,0.5)' : 'rgba(255,255,255,0.25)'; c.lineWidth = 1;
    for (let x = 1; x < 14; x += 3) { c.beginPath(); c.moveTo(x, -W / 2 + 1); c.lineTo(x, W / 2 - 1); c.stroke(); }
    c.lineWidth = 2; c.strokeStyle = INK;
    // gövde
    c.fillStyle = body; rr(c, -24, -W / 2, 23, W, 2); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-22, -W / 2 + 1.5, 19, 1.5);
    c.fillStyle = '#d4a20a'; c.fillRect(-17, -1, 9, 1.4);                              // altın yazı izi
    // klips
    c.strokeStyle = INK; c.fillStyle = body; c.beginPath(); c.moveTo(-26, -W / 2); c.lineTo(-26, -W / 2 - 5); c.lineTo(-8, -W / 2 - 3); c.stroke();
    // basma düğmesi + silgi
    c.fillStyle = body; rr(c, -31, -W / 2 + 1, 7, W - 2, 2); c.fill(); c.stroke();
    c.fillStyle = '#f4f1ec'; rr(c, -36, -W / 2 + 2, 5, W - 4, 1.5); c.fill(); c.stroke();
    c.restore();
  }
  const GEAR_ART = {
    // ayakkabılar
    spor: c => {
      c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#2f6fd1';
      c.beginPath(); c.moveTo(-20, 8); c.lineTo(-20, -10); c.quadraticCurveTo(-12, -14, -6, -8); c.lineTo(6, -2); c.quadraticCurveTo(22, 0, 22, 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fbf8f1'; rr(c, -22, 6, 46, 7, 3); c.fill(); c.stroke();
      c.strokeStyle = '#fbf8f1'; c.lineWidth = 1.6; for (const x of [-8, -3, 2]) { c.beginPath(); c.moveTo(x, -6 + (x + 8) * 0.25); c.lineTo(x + 4, -4 + (x + 8) * 0.25); c.stroke(); }
      c.strokeStyle = 'rgba(80,80,80,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-26, -4); c.lineTo(-32, -4); c.moveTo(-26, 2); c.lineTo(-34, 2); c.stroke();
    },
    kosele: c => {
      c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#7a4a24';
      c.beginPath(); c.moveTo(-22, 6); c.lineTo(-21, -6); c.quadraticCurveTo(-14, -11, -6, -6); c.quadraticCurveTo(4, -2, 14, -1); c.quadraticCurveTo(24, 1, 23, 7); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#3b2412'; c.fillRect(-22, 6, 46, 4); c.strokeRect(-22, 6, 46, 4); c.fillRect(-21, 6, 9, 7); c.strokeRect(-21, 6, 9, 7);
      c.strokeStyle = '#f1d2a6'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, -6); c.lineTo(2, -3); c.moveTo(-5, -3); c.lineTo(3, 0); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(14, 1, 5, 1.8, 0.1, 0, Math.PI * 2); c.fill();
    },
    bot: c => {
      c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#5b4a2e';
      c.beginPath(); c.moveTo(-16, 8); c.lineTo(-16, -20); c.lineTo(0, -20); c.lineTo(1, -4); c.quadraticCurveTo(20, -2, 21, 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#2a2418'; rr(c, -18, 7, 41, 8, 2); c.fill(); c.stroke();
      c.strokeStyle = '#2a2418'; c.lineWidth = 1.2; for (let y = 10; y < 22; y += 3) { c.beginPath(); c.moveTo(-16, y - 14); c.lineTo(14, y - 14); c.stroke(); }
      c.strokeStyle = '#e8c35a'; c.lineWidth = 1.5; for (const y of [-16, -11, -6]) { c.beginPath(); c.moveTo(-3, y); c.lineTo(3, y + 3); c.moveTo(3, y); c.lineTo(-3, y + 3); c.stroke(); }
    },
    // silgiler
    hamur: c => drawPutty(c),
    beyaz: c => {
      c.save(); c.rotate(-0.35); c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#e9e6df'; rr(c, -24, -4, 48, 13, 3); c.fill(); c.stroke();
      c.fillStyle = '#fbfaf7'; rr(c, -22, -13, 46, 11, 3); c.fill(); c.stroke();
      // kağıt kılıf
      c.fillStyle = '#2f6fd1'; c.fillRect(-4, -14, 22, 24); c.strokeRect(-4, -14, 22, 24);
      c.fillStyle = '#fbf8f1'; c.fillRect(0, -9, 14, 3); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(0, -3, 10, 2);
      c.restore();
    },
    kaucuk: c => drawRubber(c),
    // kalemler
    kursun: c => penShape(c, '#f2c230', '#f0a0b0', '#f1d2a6', { lead: INK, stripe: 'rgba(255,255,255,0.4)' }),
    uclu05: c => drawMech(c, true),
    uclu07: c => drawMech(c, false),
    tukenmez: c => penShape(c, '#e8eef6', '#2f6fd1', '#c9ced6', { round: true, lead: '#2f6fd1', tip: 8, clip: '#2f6fd1', len: 42 }),
    dolma: c => {
      penShape(c, '#2a2d36', '#2a2d36', '#e8c35a', { round: true, tip: 12, clip: '#e8c35a', stripe: '#e8c35a' });
      c.fillStyle = '#1d3d7a'; c.beginPath(); c.arc(20, 19, 4, 0, Math.PI * 2); c.arc(25, 23, 2, 0, Math.PI * 2); c.fill();
    },
    fosforlu: c => penShape(c, '#b8f03a', '#7cc21a', '#e9ff7a', { w: 15, len: 34, tip: 8, capW: 1 }),
    firca: c => {
      c.save(); c.rotate(-Math.PI / 4); c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#1f1d1b'; c.beginPath(); c.moveTo(12, -4); c.quadraticCurveTo(24, -3, 30, 0); c.quadraticCurveTo(24, 3, 12, 4); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#c9ced6'; c.fillRect(6, -5, 7, 10); c.strokeRect(6, -5, 7, 10);
      const g = c.createLinearGradient(-26, 0, 6, 0); g.addColorStop(0, '#e0407a'); g.addColorStop(0.5, '#f2c230'); g.addColorStop(1, '#2f6fd1');
      c.fillStyle = g; rr(c, -26, -5, 32, 10, 4); c.fill(); c.stroke();
      c.restore();
      for (const [x, y, r, col] of [[22, -18, 3.5, '#e0407a'], [27, -11, 2, '#2f6fd1'], [16, -24, 2, '#f2c230']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    },
  };
  // Hesap makinesi: gövde, yeşil ekran, tuşlar. model: cep | bilimsel | grafik
  function drawCalcArt(c, model) {
    c.save(); c.rotate(-0.12);
    c.lineWidth = 2; c.strokeStyle = INK; c.lineJoin = 'round';
    const tall = model === 'grafik', w = tall ? 30 : 32, h = tall ? 46 : 42, body = { cep: '#2c2f36', bilimsel: '#3a4a6b', grafik: '#1f1d1b' }[model];
    c.fillStyle = body; rr(c, -w / 2, -h / 2, w, h, 5); c.fill(); c.stroke();
    // ekran
    const sh = tall ? 16 : 9;
    c.fillStyle = '#b9c9a3'; rr(c, -w / 2 + 4, -h / 2 + 4, w - 8, sh, 2); c.fill();
    c.strokeStyle = '#1f2a17'; c.lineWidth = 1.2;
    if (tall) { c.beginPath(); c.moveTo(-w / 2 + 6, -h / 2 + 16); c.quadraticCurveTo(-2, -h / 2 + 2, w / 2 - 6, -h / 2 + 12); c.stroke(); }
    else { c.font = `8px ${NUM_FONT}`; c.fillStyle = '#1f2a17'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('0', w / 2 - 6, -h / 2 + 9); }
    // tuşlar
    const cols = model === 'bilimsel' ? 4 : 3, rows = tall ? 3 : 4, kx0 = -w / 2 + 5, ky0 = -h / 2 + sh + 7, kw = (w - 10) / cols, kh = (h - sh - 12) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      c.fillStyle = (i === cols - 1 && j === rows - 1) ? '#ffe066' : (j === 0 && model === 'bilimsel' ? '#8fa3c9' : '#e9edf2');
      c.fillRect(kx0 + i * kw + 0.8, ky0 + j * kh + 0.8, kw - 1.6, kh - 1.6);
    }
    c.restore();
  }
  // Yapışkan not: renkli kare, kıvrık köşe, üstünde sembol
  function drawNoteArt(c, color, sym) {
    c.save(); c.rotate(0.06);
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(-18, -17, 38, 38);
    c.fillStyle = color; c.beginPath(); c.moveTo(-20, -20); c.lineTo(20, -20); c.lineTo(20, 10); c.lineTo(10, 20); c.lineTo(-20, 20); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(31,29,27,0.55)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.moveTo(20, 10); c.lineTo(10, 10); c.lineTo(10, 20); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = 'rgba(205,200,180,0.75)'; c.fillRect(-9, -24, 18, 8);
    c.font = `${sym.length > 1 ? 15 : 19}px ${NUM_FONT}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sym, -1, -2);
    c.strokeStyle = 'rgba(31,29,27,0.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-13, 11); c.lineTo(5, 11); c.stroke();
    c.restore();
  }
  for (const m of ['cep', 'bilimsel', 'grafik']) GEAR_ART[m] = c => drawCalcArt(c, m);
  for (const T of ITEM_TYPES) if (T.slot === 'note') GEAR_ART[T.id] = c => drawNoteArt(c, T.note, T.sym);

  function drawGearArt(c, id, scale = 1) {
    c.save(); c.scale(scale, scale);
    (GEAR_ART[id] || (() => {}))(c);
    c.restore();
  }
  // Kuşanma ekranındaki kartlar için aynı görselin küçük resmi
  const artCache = {};
  function gearArtURL(id) {
    if (artCache[id]) return artCache[id];
    const cv = document.createElement('canvas'); cv.width = cv.height = 112;
    const c = cv.getContext('2d'); c.translate(56, 56); c.scale(2, 2);
    drawGearArt(c, id);
    return (artCache[id] = cv.toDataURL());
  }

  // Yerdeki eşya: nadirlik renginde parıltı + ışık sütunu, eşyanın kendi görseli ve adı
  function drawItems() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const it of S.items) {
      const R = RARITY[it.r], col = R.color, tier = Math.max(0, it.r - 1);
      const pulse = 0.5 + 0.5 * Math.sin(clock * 4 + it.x * 0.1);
      const bob = Math.sin(clock * 3 + it.x) * 3;
      ctx.save(); ctx.translate(it.x, it.y);
      // yerdeki parıltı
      const gr = 44 + tier * 8 + pulse * 6;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, gr);
      g.addColorStop(0, col + 'cc'); g.addColorStop(0.45, col + '55'); g.addColorStop(1, col + '00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 6, gr, gr * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      // ışık sütunu: nadirlik arttıkça uzar
      const bh = 50 + tier * 45, bw = 14 + tier * 3;
      const bg2 = ctx.createLinearGradient(0, 0, 0, -bh);
      bg2.addColorStop(0, col + '99'); bg2.addColorStop(1, col + '00');
      ctx.globalAlpha = 0.55 + pulse * 0.35; ctx.fillStyle = bg2;
      ctx.beginPath(); ctx.moveTo(-bw / 2, 4); ctx.lineTo(bw / 2, 4); ctx.lineTo(bw * 0.25, -bh); ctx.lineTo(-bw * 0.25, -bh); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // parıltı kıvılcımları (epik ve efsanevi)
      if (tier >= 2) for (let k = 0; k < 2 + tier; k++) {
        const ph = (clock * 0.7 + k / (2 + tier)) % 1, a = k * 2.4;
        ctx.globalAlpha = 1 - ph; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 20, 8 - ph * 60, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (it.sure) {
        ctx.save(); ctx.rotate(clock * 1.5);
        ctx.strokeStyle = '#d69a00'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
      // gölge + eşyanın kendisi
      ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(0, 22, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(0, bob - 6); ctx.rotate(Math.sin(clock * 2 + it.y) * 0.1);
      const sc = it.t < 0.35 ? easeOutBack(it.t / 0.35) : 1;
      ctx.scale(sc, sc);
      ctx.shadowColor = col; ctx.shadowBlur = 12 + pulse * 10;
      drawGearArt(ctx, it.type);
      ctx.restore();
      // ad etiketi
      ctx.font = `15px ${NUM_FONT}`; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = PAPER;
      ctx.strokeText(TYPE_BY[it.type].name, 0, 38); ctx.fillStyle = col; ctx.fillText(TYPE_BY[it.type].name, 0, 38);
      ctx.font = `12px ${UI_FONT}`; ctx.strokeText(R.name, 0, 52); ctx.fillText(R.name, 0, 52);
      ctx.restore();
    }
  }

  function drawCombo() {
    if (S.prime >= primeStart()) {
      const txt = S.prime > primeStart() ? `Asal sayı kombosu ×${S.prime - primeStart()}` : 'Asal sayı kombosu';
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = `22px ${NUM_FONT}`; ctx.lineWidth = 5; ctx.strokeStyle = PAPER;
      const y = S.py - 130 + Math.sin(clock * 5 + 1) * 2;
      const x = S.px;
      ctx.strokeText(txt, x, y);
      ctx.fillStyle = '#d69a00'; ctx.fillText(txt, x, y);
      ctx.restore();
    }
    const C = S.combo;
    const goal = COMBO_GOAL - (S.gm ? S.gm.combo : 0);
    if (C.n < COMBO_SHOW || C.n >= goal) return;
    const txt = `${goal - C.n} ${C.par ? 'tek' : 'çift'} kaldı`;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = `22px ${NUM_FONT}`; ctx.lineWidth = 5; ctx.strokeStyle = PAPER;
    const y = S.py - 104 + Math.sin(clock * 5) * 2;
    const x = S.px;
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = C.par ? '#c0392b' : '#2f6fd1'; ctx.fillText(txt, x, y);
    ctx.restore();
  }

  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  // Silgi boss: pembe gövde + kağıt kılıf; sayı kılıfın üstünde yazar. Aksesuar tipe göre.
  function drawBoss(e, boil) {
    const B = BOSS_TYPES[e.boss], sz = e.size;
    const w = 118 * sz * (B.wide || 1), h = 72 * sz;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.beginPath(); ctx.ellipse(6, h * 0.62, w * 0.5, 10 * sz, 0, 0, Math.PI * 2); ctx.fill();
    if (e.dashState === 1) ctx.translate(rand(-3, 3), rand(-3, 3));
    if (e.write < 1) { const k = Math.max(0.01, easeOutBack(e.write)); ctx.scale(k, k); }
    ctx.globalAlpha = e.ghostA;
    ctx.rotate(Math.sin(e.t * 5) * 0.035 + (e.dashState === 2 ? Math.cos(e.dashDir) * 0.15 : 0));
    const sc = 1 + e.pop * 0.12; ctx.scale(sc, sc);
    const flash = e.flash > 0.5;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // gövde
    rrect(-w / 2, -h / 2, w, h, 16 * sz);
    ctx.fillStyle = flash ? '#ff8f8f' : B.body; ctx.fill();
    if (e.enraged) { ctx.fillStyle = `rgba(255,50,30,${0.2 + Math.sin(clock * 10) * 0.08})`; ctx.fill(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
    if (e.boss === 'hayalet') {
      ctx.fillStyle = B.body;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(-w / 2 + w * (k + 0.5) / 4, h / 2, w / 9, 0, Math.PI); ctx.fill(); ctx.stroke(); }
    }
    // kağıt kılıf (sağda)
    const sx0 = -w * 0.08, sw = w / 2 - sx0 + 5;
    ctx.fillStyle = B.sleeve;
    ctx.fillRect(sx0, -h / 2 - 5, sw, h + 10);
    ctx.strokeRect(sx0, -h / 2 - 5, sw, h + 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx0 + 6, -h / 2 + 2); ctx.lineTo(sx0 + sw - 6, -h / 2 + 2); ctx.stroke();
    if (e.boss === 'zombi') {
      ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 2.5;
      for (let k = 0; k < 3; k++) { const yy = -h * 0.3 + k * h * 0.3; ctx.beginPath(); ctx.moveTo(sx0 - 8, yy - 5); ctx.lineTo(sx0 + 8, yy + 5); ctx.moveTo(sx0 - 8, yy + 5); ctx.lineTo(sx0 + 8, yy - 5); ctx.stroke(); }
    }
    // sayı (kılıfa sığacak boyutta)
    const txt = fmt(e.value);
    const fs = Math.min(36 * sz, (sw - 12) * 1.75 / Math.max(2, txt.length));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${fs}px ${NUM_FONT}`;
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(txt, sx0 + sw / 2, 2);
    ctx.fillStyle = flash ? '#ffd633' : '#fff'; ctx.fillText(txt, sx0 + sw / 2, 2);
    // yüz (pembe kısımda)
    const fx = (-w / 2 + sx0) / 2, look = Math.atan2(S.py - 40 - e.y, S.px - e.x);
    const lx = Math.cos(look) * 3, ly = Math.sin(look) * 3;
    const eyeR = 8 * sz;
    for (const o of [-1, 1]) {
      const ex = fx + o * 11 * sz, ey = -h * 0.12;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ex, ey, eyeR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (e.boss === 'zombi' && o === 1) {
        ctx.beginPath(); ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4); ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4); ctx.stroke();
      } else {
        ctx.fillStyle = e.boss === 'dev' ? RED : INK;
        ctx.beginPath(); ctx.arc(ex + lx, ey + ly, eyeR * 0.45, 0, Math.PI * 2); ctx.fill();
      }
      // kızgın kaşlar
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ex - o * eyeR * 0.7, ey - eyeR + 1); ctx.lineTo(ex + o * eyeR, ey - eyeR - 7); ctx.stroke();
    }
    // ağız
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath();
    const my = h * 0.22;
    if (e.flash > 0.3) { ctx.ellipse(fx, my, 7 * sz, 6 * sz, 0, 0, Math.PI * 2); }
    else { ctx.moveTo(fx - 12 * sz, my); for (let k = 1; k <= 4; k++) ctx.lineTo(fx - 12 * sz + k * 6 * sz, my + (k % 2 ? -4 : 0) * sz); }
    ctx.stroke();
    if (e.boss === 'sisko') {
      ctx.fillStyle = 'rgba(224,64,122,0.35)';
      for (const o of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + o * 22 * sz, h * 0.08, 7 * sz, 0, Math.PI * 2); ctx.fill(); }
    }
    // aksesuarlar
    const top = -h / 2;
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    if (e.A && e.A.horn) {
      // boynuzlar: iki yana kıvrılan beyaz boynuz
      ctx.fillStyle = '#f4efe2';
      for (const o of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(fx + o * 12 * sz, top + 2); ctx.quadraticCurveTo(fx + o * 30 * sz, top - 2, fx + o * 34 * sz, top - 26 * sz); ctx.quadraticCurveTo(fx + o * 20 * sz, top - 14 * sz, fx + o * 6 * sz, top + 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      if (e.dashState === 1) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; for (const o of [-1, 1]) { ctx.beginPath(); ctx.moveTo(fx + o * 20 * sz, top - 8); ctx.lineTo(fx + o * 28 * sz, top - 20); ctx.stroke(); } ctx.strokeStyle = INK; ctx.lineWidth = 3; }
    }
    if (e.boss === 'sapkali') {
      ctx.fillStyle = '#1f1d1b';
      ctx.fillRect(fx - 26 * sz, top - 6, 52 * sz, 8);
      ctx.fillRect(fx - 17 * sz, top - 46 * sz, 34 * sz, 42 * sz);
      ctx.fillStyle = '#e0407a'; ctx.fillRect(fx - 17 * sz, top - 16 * sz, 34 * sz, 7 * sz);
    } else if (e.boss === 'ogretmen') {
      for (const o of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + o * 11 * sz, -h * 0.12, eyeR + 4, 0, Math.PI * 2); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(fx - 3, -h * 0.12); ctx.lineTo(fx + 3, -h * 0.12); ctx.stroke();
      ctx.fillStyle = '#8a8580'; ctx.beginPath(); ctx.arc(fx, top - 12 * sz, 13 * sz, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (e.boss === 'ninja') {
      ctx.fillStyle = RED; ctx.fillRect(-w / 2 + 2, -h * 0.34, sx0 + w / 2 - 2, 9 * sz);
      ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.3); ctx.lineTo(-w / 2 - 26, -h * 0.42 + Math.sin(e.t * 9) * 6); ctx.lineTo(-w / 2 - 22, -h * 0.2 + Math.sin(e.t * 9 + 1) * 6); ctx.closePath(); ctx.fill();
    } else if (e.boss === 'kosucu') {
      ctx.fillStyle = '#ffd633'; ctx.fillRect(-w / 2 + 2, -h * 0.4, sx0 + w / 2 - 2, 8 * sz);
      if (Math.hypot(e.vx, e.vy) > 60) {
        ctx.strokeStyle = 'rgba(31,29,27,0.4)';
        const a = Math.atan2(e.vy, e.vx);
        for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(-Math.cos(a) * w * 0.6 + k * 12, -Math.sin(a) * w * 0.6 + k * 14); ctx.lineTo(-Math.cos(a) * w * 0.95 + k * 12, -Math.sin(a) * w * 0.95 + k * 14); ctx.stroke(); }
      }
    } else if (e.boss === 'kral' || e.boss === 'dev') {
      ctx.fillStyle = '#f2c230';
      const cw = 46 * sz, cx0 = fx - cw / 2, cy0 = top - 4;
      ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx0, cy0 - 22 * sz);
      for (let k = 1; k <= 4; k++) ctx.lineTo(cx0 + cw * k / 4 - cw / 8, cy0 - (k % 2 ? 10 : 24) * sz), ctx.lineTo(cx0 + cw * k / 4, cy0 - 22 * sz);
      ctx.lineTo(cx0 + cw, cy0); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (e.boss === 'alev') {
      // alev saçı
      for (let j = -2; j <= 2; j++) {
        const ph = clock * 10 + j * 1.3, h = (30 - Math.abs(j) * 5 + Math.sin(ph) * 6) * sz, x = fx + j * 9 * sz;
        ctx.fillStyle = j % 2 ? '#ffb02a' : '#ff6a1a';
        ctx.beginPath(); ctx.moveTo(x - 8 * sz, top + 2); ctx.quadraticCurveTo(x - 9 * sz, top - h * 0.5, x + Math.sin(ph) * 4, top - h); ctx.quadraticCurveTo(x + 9 * sz, top - h * 0.5, x + 8 * sz, top + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else if (e.boss === 'ejder') {
      // sırt dikenleri, küçük kanatlar, nefes duman
      ctx.fillStyle = '#2f6f4a';
      for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(fx + j * 12 * sz - 6, top + 1); ctx.lineTo(fx + j * 12 * sz, top - 14 * sz); ctx.lineTo(fx + j * 12 * sz + 6, top + 1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#4f9a5f';
      for (const o of [-1, 1]) { ctx.beginPath(); ctx.moveTo(o * w * 0.42, -h * 0.1); ctx.quadraticCurveTo(o * (w * 0.62 + Math.sin(clock * 5) * 6), -h * 0.7, o * w * 0.5, -h * 0.55); ctx.quadraticCurveTo(o * w * 0.5, -h * 0.2, o * w * 0.42, h * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    } else if (e.boss === 'ikiz') {
      ctx.fillStyle = e.v0 > 0 ? '#e0407a' : '#3a6fd1';
      for (const o of [-1, 1]) { ctx.beginPath(); ctx.moveTo(fx, top - 4); ctx.lineTo(fx + o * 18, top - 16); ctx.lineTo(fx + o * 18, top + 6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    ctx.restore();
    // sersem: başının üstünde dönen yıldızlar
    if (e.daze > 0) {
      ctx.fillStyle = '#ffd633'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      for (let j = 0; j < 4; j++) { const a = clock * 4 + j * Math.PI / 2; ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * 40, e.y - h * 0.9 + Math.sin(a) * 9, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    // yer sarsma uyarısı: yerde büyüyen halka
    if (e.stompState === 1) {
      const k = 1 - e.stompT / 0.85;
      ctx.save(); ctx.translate(e.x, e.y + 20);
      ctx.fillStyle = `rgba(212,58,47,${0.08 + k * 0.2})`; ctx.beginPath(); ctx.arc(0, 0, STOMP_R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(212,58,47,0.7)'; ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.beginPath(); ctx.arc(0, 0, STOMP_R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(212,58,47,0.35)'; ctx.beginPath(); ctx.arc(0, 0, STOMP_R * k, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // atılma uyarısı: kırmızı kesik çizgi
    if (e.dashState === 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(212,58,47,0.6)'; ctx.lineWidth = 4; ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.dashDir) * 260, e.y + Math.sin(e.dashDir) * 260); ctx.stroke();
      ctx.restore();
    }
  }

  function drawFireball(b) {
    const a = Math.atan2(b.vy, b.vx), fl = 1 + Math.sin(clock * 30 + b.rot) * 0.12;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * fl);
    g.addColorStop(0, '#fffbe0'); g.addColorStop(0.35, b.color); g.addColorStop(1, b.color + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 24 * fl, 0, Math.PI * 2); ctx.fill();
    // alev kuyruğu
    ctx.fillStyle = b.color; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.moveTo(4, -9); ctx.quadraticCurveTo(-18, -4, -40 * fl, 0); ctx.quadraticCurveTo(-18, 4, 4, 9); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Yerdeki yangın izleri: dokunan yanar
  function drawFires() {
    for (const f of S.fires) {
      const k = 1 - f.t / f.life, grow = Math.min(1, f.t * 5), R = f.r * grow, a = Math.min(1, k * 2.2);
      ctx.save(); ctx.translate(f.x, f.y); ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(0, 4, 2, 0, 4, R * 1.5);
      g.addColorStop(0, 'rgba(255,200,60,0.75)'); g.addColorStop(0.5, 'rgba(255,100,20,0.4)'); g.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 4, R * 1.5, R * 1.1, 0, 0, Math.PI * 2); ctx.fill();
      for (let j = 0; j < 4; j++) {
        const ox = (j - 1.5) * R * 0.5, ph = clock * 9 + f.seed + j * 1.7, h = (R * 0.9 + Math.sin(ph) * R * 0.3) * (0.7 + 0.3 * k);
        ctx.fillStyle = j % 2 ? '#ff7a1a' : '#ffb02a';
        ctx.beginPath(); ctx.moveTo(ox - 7, 8); ctx.quadraticCurveTo(ox - 8, -h * 0.4, ox + Math.sin(ph * 1.3) * 4, -h); ctx.quadraticCurveTo(ox + 8, -h * 0.4, ox + 7, 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.ellipse(ox, 2, 3, h * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBullets() {
    for (const b of S.bullets) {
      if (b.type === 'fire') { drawFireball(b); continue; }
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.fillStyle = '#e8a7b5'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillRect(-8, -6, 16, 12); ctx.strokeRect(-8, -6, 16, 12);
      ctx.restore();
    }
  }

  function drawBossBar() {
    const bosses = S.enemies.filter(e => e.boss);
    if (!bosses.length) return;
    const cur = bosses.reduce((a, e) => a + Math.abs(e.value), 0), max = bosses.reduce((a, e) => a + Math.abs(e.v0), 0);
    const x = 70, y = 142, w = W - 140;
    drawBar(x, y, w, 16, cur / max, '#e0407a');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `18px ${NUM_FONT}`; ctx.lineWidth = 5; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round';
    const label = `${BOSS_TYPES[bosses[0].boss].name} · ${cur}`;
    ctx.strokeText(label, W / 2, y + 9); ctx.fillStyle = INK; ctx.fillText(label, W / 2, y + 9);
  }

  function drawOrbs() {
    for (const o of S.orbs) {
      const s = 4 + Math.min(4, o.val * 0.6);
      ctx.fillStyle = '#7a4bd8';
      ctx.globalAlpha = 0.25;
      ctx.beginPath(); ctx.arc(o.x, o.y, s * 2, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(o.x, o.y, s, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Telefon kontrolleri: sol joystick ve sağ nişan halkası
  function drawTouchControls() {
    if (S.mode !== 'play') return;
    ctx.lineWidth = 3;
    if (S.stick) {
      const st = S.stick, dx = st.x - st.ox, dy = st.y - st.oy, l = Math.hypot(dx, dy), m = Math.min(l, 60);
      const kx = st.ox + (l ? dx / l * m : 0), ky = st.oy + (l ? dy / l * m : 0);
      ctx.fillStyle = 'rgba(31,29,27,0.07)'; ctx.strokeStyle = 'rgba(31,29,27,0.3)';
      ctx.beginPath(); ctx.arc(st.ox, st.oy, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(31,29,27,0.35)';
      ctx.beginPath(); ctx.arc(kx, ky, 24, 0, Math.PI * 2); ctx.fill();
    }
    if (S.aimTouch) {
      const at = S.aimTouch;
      ctx.strokeStyle = 'rgba(212,58,47,0.45)';
      ctx.beginPath(); ctx.arc(at.ox, at.oy, 40, 0, Math.PI * 2); ctx.stroke();
      const dx = at.x - at.ox, dy = at.y - at.oy, l = Math.hypot(dx, dy);
      if (l > 14) {
        const m = Math.min(l, 40);
        ctx.fillStyle = 'rgba(212,58,47,0.5)';
        ctx.beginPath(); ctx.arc(at.ox + dx / l * m, at.oy + dy / l * m, 14, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Sağ alttaki eylem butonları (atılma, hesap makinesi): telefonda dokunulur, bilgisayarda da tıklanabilir
  function actionButtons() {
    const out = [];
    if (!S.gm) return out;
    let y = PLAY_BOTTOM - 60;
    if (S.gm.dash) { out.push({ id: 'dash', x: W - 58, y, r: 34, cd: S.dashCD / DASH_CD, label: '→', key: 'Shift' }); y -= 86; }
    if (S.gm.calc) { out.push({ id: 'calc', x: W - 58, y, r: 38, cd: S.calcCD / S.gm.calc.cd, label: '', key: 'F' }); }
    return out;
  }
  function actionAt(x, y) {
    for (const b of actionButtons()) if (Math.hypot(x - b.x, y - b.y) < b.r + 8) return b.id;
    return null;
  }
  function drawActionButtons() {
    if (S.mode !== 'play') return;
    for (const b of actionButtons()) {
      ctx.save(); ctx.translate(b.x, b.y);
      const ready = b.cd <= 0, held = b.id === 'calc' && S.calcHold;
      ctx.globalAlpha = ready ? 0.92 : 0.6;
      ctx.fillStyle = held ? '#ffe066' : '#fbf8f1'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (b.id === 'calc') { ctx.save(); ctx.scale(0.95, 0.95); drawGearArt(ctx, S.gm.calc.type); ctx.restore(); }
      else { ctx.font = `30px ${NUM_FONT}`; ctx.fillStyle = '#2f6fd1'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.label, 0, 2); }
      if (!ready) {
        ctx.globalAlpha = 0.55; ctx.fillStyle = 'rgba(31,29,27,0.45)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(b.cd, 0, 1)); ctx.closePath(); ctx.fill();
      }
      if (!IS_TOUCH) { ctx.globalAlpha = 0.6; ctx.font = `13px ${UI_FONT}`; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText(b.key, 0, b.r + 12); }
      ctx.restore();
    }
  }

  const hexA = (hex, a) => hex + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0');
  function drawShots() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of S.shots) {
      const t = s.trail, col = s.color || RED;
      const wide = s.style === 'fosforlu' ? 2.2 : s.style === 'firca' ? 1.6 : s.style === 'uclu05' ? 0.6 : s.style === 'uclu07' ? 1.3 : 1;
      if (t.length >= 4) {
        for (let i = 2; i < t.length; i += 2) {
          const k = i / t.length;
          ctx.strokeStyle = hexA(col.length === 7 ? col : '#d43a2f', (s.style === 'fosforlu' ? 0.45 : 0.28) * k);
          ctx.lineWidth = (3 + 9 * k) * wide;
          ctx.beginPath(); ctx.moveTo(t[i - 2], t[i - 1]); ctx.lineTo(i + 2 < t.length ? t[i + 2] : s.x, i + 2 < t.length ? t[i + 3] : s.y); ctx.stroke();
        }
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.style === 'dolma') {
        // mürekkep damlası
        const a = Math.atan2(s.vy, s.vx);
        ctx.save(); ctx.rotate(a);
        ctx.fillStyle = '#1d3d7a';
        ctx.beginPath(); ctx.moveTo(-26, 0); ctx.quadraticCurveTo(-4, -11, 8, -8); ctx.arc(8, 0, 8, -Math.PI / 2, Math.PI / 2); ctx.quadraticCurveTo(-4, 11, -26, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(10, -3, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (s.style === 'firca') {
        // fırça boya sıçratır
        ctx.fillStyle = col;
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(noise(s.age * 40 + k) * 14, noise(s.age * 40 + k + 5) * 14, 2 + k, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.rotate(s.spin * 0.3 + Math.sin(s.age * 18) * 0.08);
      const sc = Math.min(1, 0.5 + s.age * 8) * (s.style === 'uclu05' ? 0.8 : s.style === 'uclu07' ? 1.15 : 1);
      ctx.scale(sc, sc);
      ctx.lineWidth = 5; ctx.strokeStyle = s.style === 'dolma' ? 'rgba(0,0,0,0)' : PAPER;
      ctx.font = `30px ${NUM_FONT}`;
      if (s.style !== 'dolma') ctx.strokeText(s.label, 0, 0);
      ctx.fillStyle = s.style === 'dolma' ? '#fff' : (s.color && s.style === 'fosforlu' ? INK : col);
      if (s.style === 'fosforlu') { ctx.fillStyle = s.color; ctx.globalAlpha = 0.6; ctx.fillRect(-26, -12, 52, 24); ctx.globalAlpha = 1; ctx.fillStyle = INK; }
      ctx.font = `${s.style === 'dolma' ? 18 : 30}px ${NUM_FONT}`;
      ctx.fillText(s.label, s.style === 'dolma' ? 4 : 0, 0);
      ctx.restore();
    }
  }

  // Yerdeki mürekkep lekeleri ve kauçuk silginin yıpranmış kağıt izi
  function drawGround() {
    for (const sc of S.scuffs) {
      const k = 1 - sc.t / 7;
      ctx.save(); ctx.translate(sc.x, sc.y); ctx.rotate(sc.a);
      ctx.globalAlpha = 0.5 * k;
      ctx.fillStyle = '#d9cfbb'; ctx.fillRect(-9, -7, 18, 14);
      ctx.strokeStyle = 'rgba(120,105,85,0.6)'; ctx.lineWidth = 1;
      for (let j = 0; j < 4; j++) { const y = -6 + j * 4 + noise(sc.seed + j) * 1.5; ctx.beginPath(); ctx.moveTo(-9, y); ctx.lineTo(9, y + noise(sc.seed + j + 9) * 2); ctx.stroke(); }
      ctx.fillStyle = 'rgba(80,140,90,0.5)'; ctx.fillRect(noise(sc.seed) * 6, noise(sc.seed + 3) * 5, 2, 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const k of S.inks) {
      const life = 1 - k.t / S.gm.inkLife, grow = Math.min(1, k.t * 6);
      ctx.save(); ctx.translate(k.x, k.y);
      ctx.globalAlpha = Math.min(0.8, life * 1.5);
      ctx.fillStyle = '#1d3d7a';
      ctx.beginPath();
      for (let j = 0; j <= 16; j++) {
        const a = j / 16 * Math.PI * 2, r = INK_R * grow * (0.8 + noise(k.seed + j) * 0.2);
        j ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.7) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.7);
      }
      ctx.closePath(); ctx.fill();
      for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(noise(k.seed + j * 3) * INK_R * 1.2, noise(k.seed + j * 7) * INK_R * 0.8, 3 + j, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Oyuncunun kuşandığı silgi: hamur şişer, kauçuk yerde sürüklenir
  function drawEraserOnPlayer() {
    const g = S.gm;
    if (!g || !g.eraser) return;
    if (g.eraser === 'hamur') {
      S.puttyPop = Math.max(0, (S.puttyPop || 0) - 0.05);
      const sz = 1 + S.putty * 0.28 + S.puttyPop * 0.3;
      ctx.save(); ctx.translate(S.px - 22, S.py + 2); ctx.scale(sz, sz);
      drawPutty(ctx, 0.45);
      ctx.restore();
    } else if (g.eraser === 'kaucuk' && Math.hypot(S.pvx, S.pvy) > 20) {
      const a = Math.atan2(S.pvy, S.pvx);
      ctx.save(); ctx.translate(S.px - Math.cos(a) * 24, S.py + FOOT_DY - 4 - Math.sin(a) * 8); ctx.rotate(Math.cos(a) * 0.15);
      drawRubber(ctx, 0.45);
      ctx.restore();
    }
  }

  function drawPlayer(boil) {
    if (S.buffs.shield > 0) {
      ctx.strokeStyle = `rgba(47,111,209,${S.buffs.shield < 2 && Math.floor(clock * 8) % 2 ? 0.2 : 0.6})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(S.px, S.py - 14, 44, 74, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // dokunulmazlık süresinde yanıp söner
    if (S.iframes > 0 && Math.floor(clock * 14) % 2 === 0) ctx.globalAlpha = 0.45;
    drawStick(S.px, S.py, S.aim, S.recoil, S.hurt, boil, S.walk, Math.hypot(S.pvx, S.pvy) > 20);
    ctx.globalAlpha = 1;
    if (S.burnT > 0) {
      // yanan çöp adam: gövdesinin etrafında alevler
      for (let j = 0; j < 5; j++) {
        const ph = clock * 12 + j * 1.9, x = S.px + (j - 2) * 9, y = S.py - 8 - Math.abs(j - 2) * 6 - j % 2 * 14, h = 20 + Math.sin(ph) * 7;
        ctx.fillStyle = j % 2 ? '#ff7a1a' : '#ffb02a'; ctx.globalAlpha = Math.min(1, S.burnT);
        ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.quadraticCurveTo(x - 7, y - h * 0.5, x + Math.sin(ph) * 3, y - h); ctx.quadraticCurveTo(x + 7, y - h * 0.5, x + 6, y); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Çöp adam: (bx, by) gövde merkezi; aim = kalemin yönü; recoil/hurt 0..1; walk = adım fazı.
  function drawStick(bx, by, aim, recoil, hurtT, boil, walk = 0, moving = false) {
    const bob = Math.sin(clock * 3) * 2;
    const rec = recoil * 7;
    const x = bx + Math.cos(aim) * -rec * 0.4, y = by + bob;
    const hurt = hurtT > 0 && Math.floor(clock * 20) % 2 === 0;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = hurt ? RED : INK; ctx.lineWidth = 4;
    const L = (x1, y1, x2, y2, s) => {
      ctx.beginPath();
      ctx.moveTo(x1 + noise(s + boil) * 0.9, y1 + noise(s + boil + 1) * 0.9);
      ctx.lineTo(x2 + noise(s + boil + 2) * 0.9, y2 + noise(s + boil + 3) * 0.9);
      ctx.stroke();
    };
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.beginPath(); ctx.ellipse(x + 2, by + 52, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
    // bacaklar, gövde, arka kol
    const sw = moving ? Math.sin(walk) * 12 : 0, lift = moving ? Math.abs(Math.cos(walk)) * 5 : 0;
    L(x + 2, y + 8, x - 14 + sw, by + 50 - (sw > 0 ? lift : 0), 21);
    L(x + 2, y + 8, x + 18 - sw, by + 50 - (sw < 0 ? lift : 0), 31);
    L(x, y - 48, x + 2, y + 8, 11);
    L(x, y - 34, x + 20, y - 8, 41);
    // kafa
    const hx = x, hy = y - 66;
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.ellipse(hx + noise(boil) * 0.6, hy, 18, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const ex = Math.cos(aim) * 4, ey = Math.sin(aim) * 3;
    ctx.lineWidth = 3;
    if (hurtT > 0.5) {
      for (const o of [-7, 4]) { L(hx + o - 3 + ex, hy - 5 + ey, hx + o + 3 + ex, hy + 1 + ey, 61); L(hx + o + 3 + ex, hy - 5 + ey, hx + o - 3 + ex, hy + 1 + ey, 63); }
    } else {
      ctx.fillStyle = INK;
      for (const o of [-7, 4]) { ctx.beginPath(); ctx.arc(hx + o + ex, hy - 1 + ey, 2.6, 0, Math.PI * 2); ctx.fill(); }
      L(hx - 12 + ex, hy - 10 + ey, hx - 3 + ex, hy - 6 + ey, 71);
      L(hx + 1 + ex, hy - 6 + ey, hx + 9 + ex, hy - 10 + ey, 73);
    }
    // nişan kolu + kırmızı kalem
    ctx.lineWidth = 4;
    const a = aim, ca = Math.cos(a), sa = Math.sin(a);
    const sx = x - 2, sy = y - 36;
    const reach = 30 - rec;
    const hx2 = sx + ca * reach, hy2 = sy + sa * reach;
    const elx = sx + ca * reach * 0.5 - sa * 5, ely = sy + sa * reach * 0.5 + ca * 5;
    L(sx, sy, elx, ely, 51); L(elx, ely, hx2, hy2, 53);
    ctx.save();
    ctx.translate(hx2, hy2); ctx.rotate(a);
    const HAND = { kursun: '#f2c230', uclu05: '#6b7f99', uclu07: '#26282e', tukenmez: '#e8eef6', dolma: '#2a2d36', fosforlu: '#b8f03a', firca: '#e0407a' };
    ctx.fillStyle = (S.mode !== 'menu' && S.gm && HAND[S.gm.pen]) || '#e04b3f'; ctx.fillRect(-10, -4, 30, 8);
    ctx.fillStyle = '#f0a0b0'; ctx.fillRect(-15, -4, 5, 8);
    ctx.fillStyle = '#f1d2a6';
    ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(31, 0); ctx.lineTo(20, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(27, -1.4); ctx.lineTo(31, 0); ctx.lineTo(27, 1.4); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.strokeRect(-15, -4, 35, 8);
    ctx.restore();
    ctx.restore();
  }

  function drawParts() {
    ctx.lineCap = 'round';
    for (const p of S.parts) {
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (p.type === 'dot') {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'line') {
        const a = Math.atan2(p.vy, p.vx), l = 6 + p.size * 2;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size * 0.8;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - Math.cos(a) * l, p.y - Math.sin(a) * l); ctx.stroke();
      } else if (p.type === 'crumb') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        ctx.restore();
      } else if (p.type === 'ring') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3 * k;
        ctx.beginPath(); ctx.arc(p.x, p.y, 20 + (1 - k) * (p.grow || 60), 0, Math.PI * 2); ctx.stroke();
      } else if (p.type === 'ghost') {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = k * 0.8;
        ctx.font = `${p.size * (1 + (1 - k) * 0.9)}px ${NUM_FONT}`;
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      } else if (p.type === 'label') {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `${p.size}px ${NUM_FONT}`;
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of S.popups) {
      const k = p.t / p.life;
      const alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      const s = k < 0.12 ? easeOutBack(k / 0.12) : 1;
      ctx.save();
      ctx.translate(p.x, p.y - p.t * 22);
      ctx.rotate(-0.05);
      ctx.scale(s, s);
      ctx.globalAlpha = alpha;
      const gap = (i) => (p.lines[i].size + p.lines[i + 1].size) / 2 + 6;
      let yy = 0;
      for (let i = 0; i < p.lines.length - 1; i++) yy -= gap(i);
      for (let i = 0; i < p.lines.length; i++) {
        const l = p.lines[i];
        ctx.font = `${l.size}px ${l.font}`;
        ctx.lineWidth = 6; ctx.strokeStyle = PAPER;
        ctx.strokeText(l.text, 0, yy);
        ctx.fillStyle = l.color; ctx.fillText(l.text, 0, yy);
        if (i < p.lines.length - 1) yy += gap(i);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // El çizimi görünümlü bar: kağıt zemin, dolgu, mürekkep çerçeve
  function drawBar(x, y, w, h, frac, color, back = 'rgba(31,29,27,0.08)') {
    ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 1, y + noise(x) * 0.8); ctx.lineTo(x + w + 1, y + noise(x + 1) * 0.8);
    ctx.lineTo(x + w + noise(y) * 0.8, y + h); ctx.lineTo(x - 1, y + h + noise(w) * 0.8); ctx.closePath();
    ctx.stroke();
  }

  function drawHUD(boil) {
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    // RP
    ctx.save();
    ctx.translate(24, 46);
    const rs = 1 + S.rpPop * 0.2; ctx.scale(rs, rs);
    drawText(`${Math.round(S.rpShown)} RP`, 0, 0, 30, INK, UI_FONT, boil);
    ctx.restore();
    // can barı
    const hpFrac = S.hpShown / S.maxHp;
    drawBar(24, 60, 190, 18, hpFrac, hpFrac < 0.3 ? '#e0453a' : '#e86b5c');
    ctx.font = `17px ${UI_FONT}`; ctx.fillStyle = INK; ctx.textAlign = 'center';
    ctx.fillText(`${Math.ceil(S.hp)} / ${S.maxHp}`, 24 + 95, 75);
    // etkin eşya güçleri
    const bf = [];
    if (S.buffs.rapid > 0) bf.push(`» hızlı ${Math.ceil(S.buffs.rapid)}`);
    if (S.buffs.shield > 0) bf.push(`▢ kalkan ${Math.ceil(S.buffs.shield)}`);
    if (bf.length) { ctx.textAlign = 'center'; ctx.font = `16px ${UI_FONT}`; ctx.fillStyle = '#2f6fd1'; ctx.fillText(bf.join('   '), W / 2, 92); }
    // bölüm + dalga
    ctx.textAlign = 'right';
    drawText(S.endless ? 'Sonsuz' : S.daily ? 'Günlük' : `Bölüm ${S.stage}`, W - 24, 46, 30, S.endless || S.daily ? '#7a4bd8' : S.stage % PER_WORLD === 0 ? RED : INK, UI_FONT, boil + 9);
    const left = Math.max(0, S.waveTotal - S.resolved);
    const boss = isBossWave(S.wave);
    ctx.font = `20px ${UI_FONT}`; ctx.fillStyle = boss ? '#e0407a' : INK;
    const timed = S.waveActive && S.waveTime > 0;
    const tLeft = Math.max(0, Math.ceil(S.waveLeft));
    ctx.fillText(`Dalga ${Math.max(1, S.wave)}${S.endless ? '' : '/' + WAVES}${boss ? ' · BOSS' : ` · ${left} kaldı`}`, W - 24 - (timed ? 58 : 0), 76);
    if (timed) {
      const urgent = tLeft <= 5;
      ctx.font = `${urgent ? 24 : 20}px ${NUM_FONT}`; ctx.fillStyle = urgent && Math.floor(clock * 4) % 2 ? RED : (urgent ? '#e0453a' : '#0f7f8f');
      ctx.fillText(`⏱${tLeft}`, W - 24, 77);
    }
    // seviye + XP barı
    ctx.textAlign = 'left';
    drawText(`Sv ${S.level}`, 24, 111, 26, '#7a4bd8', NUM_FONT, boil + 3);
    drawBar(96, 98, W - 120, 12, S.xpShown, '#9b78e6');
    ctx.font = `15px ${UI_FONT}`; ctx.fillStyle = 'rgba(31,29,27,0.65)'; ctx.textAlign = 'right';
    ctx.fillText(`${Math.floor(S.xp)} / ${xpNeed(S.level)} XP`, W - 26, 126);
  }

  function drawCards(boil) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < NW; i++) {
      const wpn = WEAPONS[i], selected = S.sel === i, empty = wpn.limited && S.ammo[i] <= 0;
      const x = CARD_X0 + i * (CARD_W + CARD_GAP) + CARD_W / 2 + Math.sin(S.cardShake[i] * 30) * 6 * S.cardShake[i];
      const y = CARD_Y + CARD_H / 2 + (selected ? -10 : 0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(noise(i * 5) * 0.03);
      ctx.globalAlpha = empty ? 0.5 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-CARD_W / 2 + 3, -CARD_H / 2 + 5, CARD_W, CARD_H);
      ctx.fillStyle = '#fbf8f1'; ctx.fillRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
      if (selected) {
        ctx.fillStyle = 'rgba(255,214,51,0.6)';
        ctx.beginPath();
        ctx.moveTo(-CARD_W / 2 + 4, -CARD_H / 2 + 8); ctx.lineTo(CARD_W / 2 - 2, -CARD_H / 2 + 4);
        ctx.lineTo(CARD_W / 2 - 5, CARD_H / 2 - 6); ctx.lineTo(-CARD_W / 2 + 2, CARD_H / 2 - 3);
        ctx.fill();
      }
      ctx.strokeStyle = selected ? INK : 'rgba(31,29,27,0.35)'; ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.strokeRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
      ctx.save(); ctx.rotate(-0.08);
      ctx.fillStyle = 'rgba(205,200,180,0.65)'; ctx.fillRect(-18, -CARD_H / 2 - 8, 36, 14);
      ctx.restore();
      // tuş numarası ve silah seviyesi
      ctx.textAlign = 'left';
      ctx.font = `16px ${UI_FONT}`; ctx.fillStyle = 'rgba(31,29,27,0.5)';
      ctx.fillText(String(i + 1), -CARD_W / 2 + 7, -CARD_H / 2 + 14);
      ctx.textAlign = 'right'; ctx.fillStyle = '#7a4bd8';
      ctx.fillText(`Sv ${S.wlv[i]}`, CARD_W / 2 - 7, -CARD_H / 2 + 14);
      ctx.textAlign = 'center';
      const col = empty ? '#999' : (selected ? RED : INK);
      drawText(wLabel(i, S.wlv[i]), 0, -6, 38, col, NUM_FONT, i * 11 + (selected ? boil : 0));
      ctx.font = `19px ${UI_FONT}`; ctx.fillStyle = INK;
      if (!wpn.limited) ctx.fillText('∞', 0, CARD_H / 2 - 20);
      else {
        ctx.fillText(`${S.ammo[i]}/${S.ammoCap}`, 0, CARD_H / 2 - 24);
        // bir sonraki mermiye kalan süre
        const k = S.ammo[i] < S.ammoCap ? S.ammoT[i] / (S.gm ? S.gm.regen : AMMO_REGEN) : 1;
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(31,29,27,0.12)'; ctx.fillRect(-36, CARD_H / 2 - 12, 72, 5);
        ctx.fillStyle = '#0f7f8f'; ctx.fillRect(-36, CARD_H / 2 - 12, 72 * k, 5);
      }
      ctx.restore();
    }
  }

  function drawBanner() {
    const b = S.banner;
    if (!b) return;
    const k = b.t / b.life;
    const s = k < 0.15 ? easeOutBack(k / 0.15) : 1;
    const a = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(W / 2 - 20, 320);
    ctx.rotate(-0.04);
    ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `58px ${NUM_FONT}`;
    const tw = ctx.measureText(b.text).width;
    ctx.fillStyle = b.boss ? 'rgba(224,64,122,0.45)' : 'rgba(255,214,51,0.55)';
    ctx.fillRect(-tw / 2 - 16, -6, tw + 32, 32);
    ctx.fillStyle = INK; ctx.fillText(b.text, 0, 0);
    if (b.sub) {
      ctx.font = `30px ${UI_FONT}`;
      ctx.lineWidth = 6; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round';
      ctx.strokeText(b.sub, 0, 52);
      ctx.fillStyle = '#c0392b'; ctx.fillText(b.sub, 0, 52);
    }
    ctx.restore();
  }

  function drawAim() {
    const p = S.pointer;
    if (S.mode !== 'play') return;
    let t = null;
    if (S.aimTouch) t = aimInfo().target;
    else if (p.mouse && p.inPlay) t = findTarget(p.x + S.cam.x, p.y + S.cam.y);
    ctx.lineWidth = 2;
    if (t) {
      ctx.strokeStyle = 'rgba(212,58,47,0.7)';
      ctx.setLineDash([6, 6]); ctx.lineDashOffset = -clock * 30;
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r + 10, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  const MENU_MODES = ['menu', 'stages', 'gear', 'shop', 'skills', 'ach', 'daily'];
  function render() {
    const boil = Math.floor(clock * 9);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    const sx = canvas.width / W, sy = canvas.height / H;
    const ox = S.shake > 0 ? rand(-1, 1) * S.shake : 0, oy = S.shake > 0 ? rand(-1, 1) * S.shake : 0;
    ctx.setTransform(sx, 0, 0, sy, (ox - S.cam.x) * sx, (oy - S.cam.y) * sy);
    const inGame = !MENU_MODES.includes(S.mode);
    drawPaper();
    // dünya: yalnızca oyun alanında görünür
    ctx.save();
    ctx.beginPath(); ctx.rect(S.cam.x - 20, S.cam.y + PLAY_TOP - 6, W + 40, PLAY_BOTTOM - PLAY_TOP + 16); ctx.clip();
    if (inGame) { drawCompass(boil); drawStaplers(boil, false); drawRulers(boil, false); }
    drawAim();
    drawGround();
    drawFires();
    drawItems();
    drawOrbs();
    drawChains();
    drawEnemies(boil);
    if (inGame) drawCalcs();
    if (inGame) { drawEraserOnPlayer(); drawPlayer(boil); drawRulers(boil, true); drawStaplers(boil, true); drawCombo(); }
    drawShots();
    drawBullets();
    drawParts();
    drawPopups();
    ctx.restore();
    ctx.setTransform(sx, 0, 0, sy, ox * sx, oy * sy);
    drawBanner();
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    if (inGame) drawOffscreen();
    drawTouchControls();
    drawActionButtons();
    if (!MENU_MODES.includes(S.mode)) { drawHUD(boil); drawBossBar(); }
    drawCards(boil);
    if (S.hurt > 0) {
      ctx.fillStyle = `rgba(212,58,47,${S.hurt * 0.18})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------- açılış animasyonu ----------
  // 3 kısa "oyun videosu" film karesi içinde döner, sonra çöp adam
  // "DORUKPLAYS SUNAR" yazısını harfleri kalemle fırlatarak yazar.
  const CLIP_LEN = 2.5, CLIPS = 3, LOGO_AT = CLIP_LEN * CLIPS;
  const CLIP_CAPTIONS = ['Sayıları sıfıra indir!', '÷ ile böl, parçala!', 'Seviye atla, güçlen!'];
  const LOGO_LINES = [
    { text: 'DORUKPLAYS', y: 330, size: 64, color: INK },
    { text: 'SUNAR', y: 425, size: 58, color: RED },
  ];
  const LOGO_SHOT = 0.26, LOGO_GAP = 0.12, LOGO_FIRST = 0.4;
  const LOGO_DONE = LOGO_FIRST + (LOGO_LINES[0].text.length + LOGO_LINES[1].text.length - 1) * LOGO_GAP + LOGO_SHOT;
  const INTRO_LEN = LOGO_AT + LOGO_DONE + 2.0;
  const lerp = (a, b, k) => a + (b - a) * k;
  let introT = 0, logoLetters = null;

  function startIntro() { introT = 0; setMode('intro'); showOverlay(null); }
  function endIntro() { if (S.mode === 'intro') toMenu(); }

  function vShot(x0, y0, x1, y1, tf, dur, t, label, size = 24) {
    if (t < tf || t > tf + dur) return;
    const k = (t - tf) / dur, kb = Math.max(0, k - 0.35);
    const x = lerp(x0, x1, k), y = lerp(y0, y1, k);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(212,58,47,0.3)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(lerp(x0, x1, kb), lerp(y0, y1, kb)); ctx.lineTo(x, y); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${size}px ${NUM_FONT}`;
    ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.strokeText(label, x, y);
    ctx.fillStyle = RED; ctx.fillText(label, x, y);
  }

  function vBurst(x, y, age, color, seed) {
    if (age < 0 || age > 0.6) return;
    const k = age / 0.6;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = 3;
    for (let j = 0; j < 12; j++) {
      const a = j / 12 * Math.PI * 2 + noise(seed + j) * 0.3, r0 = 14 + k * 46, r1 = r0 + 10 + noise(seed + j + 40) * 4;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 16 + k * 52, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${46 * (1 + k)}px ${NUM_FONT}`; ctx.fillStyle = color; ctx.fillText('0', x, y);
    ctx.globalAlpha = 1;
  }

  function vPop(x, y, text, color, size, age) {
    if (age < 0 || age > 1.0) return;
    const a = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    const s = age < 0.12 ? easeOutBack(age / 0.12) : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y - age * 20); ctx.rotate(-0.06); ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = `${size}px ${NUM_FONT}`;
    ctx.lineWidth = 6; ctx.strokeStyle = PAPER; ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color; ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function vNum(v, x, y, popAge, seed) {
    const pop = popAge >= 0 && popAge < 0.25 ? 1 - popAge / 0.25 : 0;
    ctx.save();
    ctx.translate(x, y); ctx.scale(1 + pop * 0.45, 1 + pop * 0.45);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    drawText(fmt(v), 0, 0, 46, pop > 0.5 ? RED : (v < 0 ? NEG_INK : INK), NUM_FONT, seed);
    ctx.restore();
  }

  // Videolardaki küçük çöp adam (0.75 ölçek). Kalemin ucunu döndürür.
  function vStick(x, y, aim, rec, boil) {
    ctx.save(); ctx.translate(x, y); ctx.scale(0.75, 0.75);
    drawStick(0, 0, aim, rec, 0, boil);
    ctx.restore();
    return { x: x - 1.5 + Math.cos(aim) * 40, y: y - 27 + Math.sin(aim) * 40 };
  }
  const recoilAt = (fires, t) => { let r = 0; for (const f of fires) if (t >= f && t < f + 0.12) r = 1 - (t - f) / 0.12; return r; };

  function vPaper(w, h) {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(110,150,205,0.35)'; ctx.lineWidth = 1;
    for (let y = 22; y < h; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(220,90,90,0.45)';
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(30, h); ctx.stroke();
  }

  function vClipZero(t, boil) {
    const nx = 95, ny = 115, fires = [0.45, 0.85, 1.25], dur = 0.3;
    let hits = 0, last = -9;
    for (const f of fires) if (t >= f + dur) { hits++; last = f + dur; }
    const v = 3 - hits;
    const aim = Math.atan2(ny - 148, nx - 328);
    const hand = vStick(330, 175, aim, recoilAt(fires, t), boil);
    if (v > 0) vNum(v, nx, ny + Math.sin(t * 2) * 4, t - last, boil);
    else vBurst(nx, ny, t - last, INK, 7);
    for (const f of fires) vShot(hand.x, hand.y, nx, ny, f, dur, t, MINUS + '1');
    if (v === 0) vPop(nx + 90, ny - 50, 'SIFIR!', '#2a6fdb', 34, t - last);
  }

  function vClipDivide(t, boil) {
    const nx = 95, ny = 115, dur = 0.28;
    const seq = [
      { f: 0.2, label: '÷2', v: 12 },
      { f: 0.55, label: '÷2', v: 6 },
      { f: 0.9, label: '÷2', v: 3 },
      { f: 1.3, label: MINUS + '3', v: 0 },
    ];
    let v = 24, last = -9;
    for (const s of seq) if (t >= s.f + dur) { v = s.v; last = s.f + dur; }
    const aim = Math.atan2(ny - 148, nx - 328);
    const hand = vStick(330, 175, aim, recoilAt(seq.map(s => s.f), t), boil);
    if (v !== 0) vNum(v, nx, ny, t - last, boil);
    else vBurst(nx, ny, t - last, '#0f7f8f', 23);
    for (const s of seq) vShot(hand.x, hand.y, nx, ny, s.f, dur, t, s.label);
    if (v === 0) vPop(nx + 100, ny - 50, 'PARÇALANDI!', '#0f7f8f', 28, t - last);
  }

  function vClipLevel(t, boil) {
    const sx = 330, sy = 175;
    // XP bar (videonun üstünde)
    const fill = clamp(t / 0.9, 0, 1);
    ctx.fillStyle = 'rgba(31,29,27,0.08)'; ctx.fillRect(60, 40, 280, 12);
    ctx.fillStyle = fill >= 1 && Math.floor(t * 10) % 2 === 0 ? '#ffd633' : '#9b78e6'; ctx.fillRect(60, 40, 280 * fill, 12);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(60, 40, 280, 12);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `16px ${NUM_FONT}`; ctx.fillStyle = '#7a4bd8';
    ctx.fillText(t < 0.9 ? 'Sv 1' : 'Sv 2', 18, 46);
    // mor XP damlaları oyuncuya akar
    for (let k = 0; k < 6; k++) {
      const t0 = 0.05 + k * 0.1, kk = clamp((t - t0) / 0.4, 0, 1);
      if (kk <= 0 || kk >= 1) continue;
      const ox = 80 + noise(k) * 30, oy = 120 + noise(k + 9) * 40;
      const e = kk * kk;
      ctx.fillStyle = '#7a4bd8';
      ctx.beginPath(); ctx.arc(lerp(ox, sx, e), lerp(oy, sy - 20, e), 6, 0, Math.PI * 2); ctx.fill();
    }
    const nx = 95, ny = 160, fireAt = 1.3, dur = 0.28;
    const aim = t > 1.1 ? Math.atan2(ny - 148, nx - 328) : -1.2;
    const jump = t > 0.9 && t < 1.25 ? Math.abs(Math.sin((t - 0.9) * 9)) * 14 : 0;
    const hand = vStick(sx, sy - jump, aim, recoilAt([fireAt], t), boil);
    if (t > 0.9) vPop(200, 82, 'SEVİYE 2!', '#7a4bd8', 30, Math.min(t - 0.9, 0.5));
    if (t > 1.0) vNum(2, nx, ny, t < fireAt + dur ? -1 : t - (fireAt + dur), boil);
    if (t >= fireAt + dur) vBurst(nx, ny, t - (fireAt + dur), INK, 5);
    if (t > 1.05 && t < fireAt + dur) {
      ctx.save(); ctx.globalAlpha = clamp((t - 1.05) / 0.15, 0, 1);
      ctx.textAlign = 'center'; ctx.font = `22px ${NUM_FONT}`; ctx.fillStyle = RED;
      ctx.fillText(`${MINUS}1 → ${MINUS}2`, 200, 112);
      ctx.restore();
    }
    vShot(hand.x, hand.y, nx, ny, fireAt, dur, t, MINUS + '2');
  }

  const CLIP_FNS = [vClipZero, vClipDivide, vClipLevel];

  function drawClip(i, lt, boil) {
    const FW = 460, FH = 360, VW = 400, VH = 260, VY = -VH / 2 - 14;
    const inT = clamp(lt / 0.4, 0, 1), outT = clamp((lt - (CLIP_LEN - 0.3)) / 0.3, 0, 1);
    const tilt = [-0.05, 0.045, -0.035][i];
    const ein = easeOutBack(inT);
    let x = lerp(W + 330, W / 2, ein), rot = lerp(0.5, tilt, ein), sc = 1;
    if (outT > 0) { const eo = outT * outT; x = lerp(W / 2, -360, eo); rot = lerp(tilt, -0.7, eo); sc = lerp(1, 0.8, eo); }
    ctx.save();
    ctx.translate(x, 500); ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-FW / 2 + 10, -FH / 2 + 14, FW, FH);
    ctx.fillStyle = '#16130f'; ctx.fillRect(-FW / 2, -FH / 2, FW, FH);
    ctx.fillStyle = '#e9e2d2';
    for (let k = 0; k < 11; k++) {
      const hx = -FW / 2 + 14 + k * 41;
      ctx.fillRect(hx, -FH / 2 + 8, 18, 12);
      ctx.fillRect(hx, FH / 2 - 20, 18, 12);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(-VW / 2, VY, VW, VH); ctx.clip();
    ctx.translate(-VW / 2, VY);
    vPaper(VW, VH);
    CLIP_FNS[i](lt, boil);
    ctx.restore();
    if (Math.floor(lt * 2.5) % 2 === 0) {
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath(); ctx.arc(-VW / 2 + 18, VY + 18, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `18px ${UI_FONT}`; ctx.fillStyle = 'rgba(31,29,27,0.7)';
    ctx.fillText(`OYUN · ${i + 1}/3`, -VW / 2 + 30, VY + 19);
    ctx.textAlign = 'center';
    ctx.font = `30px ${UI_FONT}`; ctx.fillStyle = '#ffe066';
    ctx.fillText(CLIP_CAPTIONS[i], 0, VY + VH + 22);
    ctx.restore();
  }

  function layoutLogo() {
    logoLetters = [];
    let i = 0;
    for (const line of LOGO_LINES) {
      ctx.font = `${line.size}px ${NUM_FONT}`;
      const chars = [...line.text];
      const widths = chars.map(c => ctx.measureText(c).width + 3);
      let x = W / 2 - widths.reduce((a, b) => a + b, 0) / 2;
      chars.forEach((ch, k) => {
        logoLetters.push({ ch, x: x + widths[k] / 2, y: line.y, size: line.size, color: line.color, fire: LOGO_FIRST + i * LOGO_GAP, line: line === LOGO_LINES[0] ? 0 : 1 });
        x += widths[k]; i++;
      });
    }
  }

  function drawLogo(t, boil) {
    if (!logoLetters) layoutLogo();
    const sx0 = PX - 2, sy0 = PY - 36;
    const next = logoLetters.find(L => t < L.fire + LOGO_SHOT * 0.6) || logoLetters[logoLetters.length - 1];
    const party = t > LOGO_DONE + 0.1;
    const aim = party ? -1.25 : Math.atan2(next.y - sy0, next.x - sx0);
    const rec = recoilAt(logoLetters.map(L => L.fire), t);
    // fosforlu kalem çizgisi
    if (party) {
      const line0 = logoLetters.filter(L => L.line === 0);
      const x0 = line0[0].x - 34, x1 = line0[line0.length - 1].x + 34;
      const k = clamp((t - LOGO_DONE - 0.1) / 0.35, 0, 1);
      ctx.fillStyle = 'rgba(255,214,51,0.6)';
      ctx.beginPath();
      ctx.moveTo(x0, 342); ctx.lineTo(lerp(x0, x1, k), 338); ctx.lineTo(lerp(x0, x1, k), 366); ctx.lineTo(x0, 370);
      ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const L of logoLetters) {
      const age = t - (L.fire + LOGO_SHOT);
      if (age < 0) continue;
      const pop = age < 0.22 ? 1 - age / 0.22 : 0;
      const wig = party ? Math.sin(t * 9 + L.x * 0.05) * 6 : 0;
      ctx.save();
      ctx.translate(L.x, L.y + wig);
      ctx.rotate(noise(L.x + boil) * 0.05);
      ctx.scale(1 + pop * 0.6, 1 + pop * 0.6);
      drawText(L.ch, 0, 0, L.size, pop > 0.5 ? RED : L.color, NUM_FONT, L.x + boil);
      ctx.restore();
      if (age < 0.35) {
        ctx.globalAlpha = 1 - age / 0.35; ctx.fillStyle = INK;
        for (let j = 0; j < 7; j++) {
          const a = noise(L.x + j * 3) * Math.PI, r = 22 + age * 130 + noise(j + L.y) * 6;
          ctx.beginPath(); ctx.arc(L.x + Math.cos(a) * r, L.y - Math.abs(Math.sin(a)) * r * 0.6 + 10, 2.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    for (const L of logoLetters) {
      const a = Math.atan2(L.y - sy0, L.x - sx0);
      vShot(sx0 + Math.cos(a) * 50, sy0 + Math.sin(a) * 50, L.x, L.y, L.fire, LOGO_SHOT, t, L.ch, L.size * 0.6);
    }
    const jump = party ? Math.abs(Math.sin((t - LOGO_DONE) * 7)) * 20 : 0;
    drawStick(PX, PY - jump, aim, rec, 0, boil);
    if (t > LOGO_DONE + 0.5) {
      const k = clamp((t - LOGO_DONE - 0.5) / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(200, 540); ctx.rotate(-0.06); ctx.scale(0.6 + 0.4 * easeOutBack(k), 0.6 + 0.4 * easeOutBack(k));
      drawText('Sticky Math', 0, 0, 52, '#7a4bd8', NUM_FONT, boil);
      ctx.restore();
    }
  }

  function renderIntro() {
    const boil = Math.floor(clock * 9);
    const sx = canvas.width / W, sy = canvas.height / H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    if (introT < LOGO_AT) {
      ctx.fillStyle = 'rgba(46,40,36,0.9)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.translate(W / 2, 150); ctx.rotate(-0.04);
      drawText('STICKY MATH', 0, 0, 58, '#ffe066', NUM_FONT, boil);
      ctx.restore();
      const i = clamp(Math.floor(introT / CLIP_LEN), 0, CLIPS - 1);
      drawClip(i, introT - i * CLIP_LEN, boil);
      for (let k = 0; k < CLIPS; k++) {
        ctx.fillStyle = k === i ? '#ffe066' : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(W / 2 + (k - 1) * 24, 790, 6, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const lt = introT - LOGO_AT;
      drawLogo(lt, boil);
      if (lt < 0.35) { ctx.fillStyle = `rgba(46,40,36,${0.9 * (1 - lt / 0.35)})`; ctx.fillRect(0, 0, W, H); }
    }
    const fadeIn = clamp(1 - introT / 0.4, 0, 1), fadeOut = clamp((introT - (INTRO_LEN - 0.4)) / 0.4, 0, 1);
    const f = Math.max(fadeIn, fadeOut);
    if (f > 0) { ctx.fillStyle = `rgba(243,239,230,${f})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- döngü ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    // rAF zaman damgası ilk karede performance.now()'dan geride olabilir: dt asla negatif olmasın.
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (S.mode === 'intro') {
      clock += dt;
      introT += dt;
      if (introT >= INTRO_LEN) endIntro();
    } else if (S.mode === 'quiz') {
      clock += dt;
      updateQuiz(dt);
    } else if (S.mode !== 'pause') {
      clock += dt;
      if (S.mode === 'play' && !window.__smFreeze) update(dt);
      updateFx(dt);
    }
    if (canvas.width < 2 || canvas.height < 2) { resize(); return; }
    try {
      if (S.mode === 'intro') renderIntro(); else render();
    } catch (err) {
      // Yarım kalan save()/clip() bir sonraki kareleri bozmasın; boş yığında restore() zararsızdır.
      for (let k = 0; k < 64; k++) ctx.restore();
      ctx.globalAlpha = 1;
      if (S.mode === 'intro') endIntro();
      console.error(err);
    }
  }

  // ---------- girdi ----------
  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function cardAt(x, y) {
    if (y < CARD_Y - 14 || y > CARD_Y + CARD_H + 6) return -1;
    for (let i = 0; i < NW; i++) {
      const cx = CARD_X0 + i * (CARD_W + CARD_GAP);
      if (x >= cx - CARD_GAP / 2 && x <= cx + CARD_W + CARD_GAP / 2) return i;
    }
    return -1;
  }
  function select(i) {
    if (i < 0 || i >= NW || S.sel === i) return;
    S.sel = i;
    Snd.select();
  }

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    Snd.init();
    const p = toGame(e);
    const mouse = e.pointerType === 'mouse';
    S.pointer.mouse = mouse;
    if (S.mode !== 'play') return;
    const act = actionAt(p.x, p.y);
    if (act === 'dash') { tryDash(); return; }
    if (act === 'calc') { startCalcHold(e.pointerId); return; }
    const c = cardAt(p.x, p.y);
    if (c >= 0) { select(c); return; }
    if (p.y > PLAY_BOTTOM + 10) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* yakalanamayan işaretçi: yok say */ }
    if (mouse && e.button === 2) { S.pointer.x = p.x; S.pointer.y = p.y; S.pointer.inPlay = true; startCalcHold(e.pointerId); return; }
    if (mouse) {
      S.pointer.x = p.x; S.pointer.y = p.y; S.pointer.down = true; S.pointer.inPlay = true;
      if (S.fireCD <= 0) fire();
      return;
    }
    // dokunmatik: sol yarı yürür, sağ yarı nişan alıp ateş eder
    if (p.x < W / 2) { if (!S.stick) S.stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y }; }
    else if (!S.aimTouch) {
      S.aimTouch = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
      if (S.fireCD <= 0) fire();
    }
  });
  canvas.addEventListener('pointermove', e => {
    const p = toGame(e);
    if (S.stick && S.stick.id === e.pointerId) { S.stick.x = p.x; S.stick.y = p.y; return; }
    if (S.aimTouch && S.aimTouch.id === e.pointerId) { S.aimTouch.x = p.x; S.aimTouch.y = p.y; return; }
    if (e.pointerType === 'mouse') {
      S.pointer.mouse = true;
      S.pointer.x = p.x; S.pointer.y = p.y;
      S.pointer.inPlay = p.y < PLAY_BOTTOM;
    }
  });
  const release = e => {
    if (S.calcHold && S.calcHold.id === e.pointerId) releaseCalc(e.pointerId);
    if (S.stick && S.stick.id === e.pointerId) S.stick = null;
    if (S.aimTouch && S.aimTouch.id === e.pointerId) S.aimTouch = null;
    if (e.pointerType === 'mouse') S.pointer.down = false;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') S.pointer.inPlay = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    if (S.mode !== 'play') return;
    e.preventDefault();
    select((S.sel + (e.deltaY > 0 ? 1 : NW - 1)) % NW);
  }, { passive: false });

  const MOVE_KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  };
  window.addEventListener('keydown', e => {
    if (MOVE_KEYS[e.code]) { S.keys[MOVE_KEYS[e.code]] = true; if (S.mode === 'play') e.preventDefault(); }
    if (e.repeat && e.code !== 'Space') return;
    if (S.mode === 'intro') {
      if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); endIntro(); }
      return;
    }
    if (S.mode === 'quiz') {
      if (/^[0-9]$/.test(e.key)) quizKey(e.key);
      else if (e.key === 'Backspace') quizKey('back');
      else if (e.key === '-' || e.code === 'NumpadSubtract') quizKey('-');
      else if (e.key === 'Enter' || e.code === 'NumpadEnter') quizKey('ok');
      e.preventDefault();
      return;
    }
    if (S.mode === 'levelup') {
      if (e.key >= '1' && e.key <= '3') chooseUpgrade(+e.key - 1);
      return;
    }
    if (S.mode === 'play') {
      if (e.key >= '1' && e.key <= '3') select(+e.key - 1);
      else if (e.code === 'KeyQ') select((S.sel + NW - 1) % NW);
      else if (e.code === 'KeyE') select((S.sel + 1) % NW);
      else if (e.code === 'Space') { S.keyFire = true; e.preventDefault(); }
      else if (e.key === 'Shift') tryDash();
      else if (e.code === 'KeyF') startCalcHold('key');
      else if (e.key === 'Escape' || e.code === 'KeyP') pauseGame();
    } else if (S.mode === 'pause' && (e.key === 'Escape' || e.code === 'KeyP')) resumeGame();
    else if (S.mode === 'menu' && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); startGame(); }
    else if (S.mode === 'gear' && gearStage && e.key === 'Enter') { e.preventDefault(); startStage(gearStage); }
    else if (S.mode === 'over' && $('over').classList.contains('show') && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); retry(); }
  });
  window.addEventListener('keyup', e => {
    if (MOVE_KEYS[e.code]) S.keys[MOVE_KEYS[e.code]] = false;
    if (e.code === 'Space') S.keyFire = false;
    if (e.code === 'KeyF') releaseCalc('key');
  });
  window.addEventListener('blur', () => { S.pointer.down = false; S.keyFire = false; S.keys = {}; pauseGame(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', syncProgress);

  const btnMute = $('btnMute');
  const syncMute = () => btnMute.classList.toggle('off', Snd.muted);
  btnMute.addEventListener('click', () => { Snd.muted = !Snd.muted; localStorage.setItem('sm_muted', Snd.muted ? '1' : '0'); syncMute(); });
  $('btnPause').addEventListener('click', pauseGame);
  $('btnStart').addEventListener('click', startGame);
  $('btnRetry').addEventListener('click', retry);
  $('btnOverStages').addEventListener('click', startGame);
  $('btnNext').addEventListener('click', () => showGear(Math.min(STAGES, S.stage + 1)));
  $('btnGearGo').addEventListener('click', () => { if (gearStage) startStage(gearStage); });
  $('btnGearBack').addEventListener('click', () => { if (gearStage) showStages(); else toMenu(); });
  $('btnGearShop').addEventListener('click', () => { const st = gearStage; showShop(() => showGear(st)); });
  $('btnMenuGear').addEventListener('click', () => { Snd.init(); showGear(null); });
  $('btnMenuShop').addEventListener('click', () => { Snd.init(); showShop(toMenu); });
  $('btnStagesGear').addEventListener('click', () => showGear(null));
  $('btnStagesShop').addEventListener('click', () => showShop(showStages));
  $('btnShopBag').addEventListener('click', () => showGear(gearStage));
  $('btnShopBack').addEventListener('click', () => shopBack());
  $('btnShopReset').addEventListener('click', () => {
    if (!resetSkills()) return;
    Snd.poof(); renderShop();
    showSkills(() => showShop());
    SK.erase = { t: 0 };
  });
  $('btnClearStages').addEventListener('click', startGame);
  $('btnMenuEndless').addEventListener('click', startEndless);
  $('btnMenuDaily').addEventListener('click', showDaily);
  $('btnMenuAch').addEventListener('click', () => { Snd.init(); showAch(toMenu); });
  $('btnDailyGo').addEventListener('click', startDaily);
  $('btnDailyBack').addEventListener('click', toMenu);
  $('btnAchBack').addEventListener('click', () => (achBack || toMenu)());
  $('btnMenuSkills').addEventListener('click', () => { Snd.init(); showSkills(toMenu); });
  $('btnStagesSkills').addEventListener('click', () => showSkills(showStages));
  $('btnClearSkills').addEventListener('click', () => showSkills(() => showGear(Math.min(STAGES, S.stage + 1))));
  $('btnSkillsBack').addEventListener('click', () => (SK.back || toMenu)());
  window.addEventListener('resize', () => { if (S.mode === 'skills') resizeSkills(); });
  $('btnStagesBack').addEventListener('click', toMenu);
  for (const b of document.querySelectorAll('#quiz [data-k]')) b.addEventListener('click', () => quizKey(b.dataset.k));
  $('btnResume').addEventListener('click', resumeGame);
  $('btnQuit').addEventListener('click', toMenu);
  $('btnMenu').addEventListener('click', toMenu);
  $('btnSkip').addEventListener('click', endIntro);

  // ---------- başlat ----------
  if (/[?&]debug\b/.test(location.search)) {
    window.__sm = {
      get S() { return S; }, get save() { return save; }, damagePlayer, render, update, updateFx, spawnEnemy, spawnSpec, isPrime, dropPerma, ITEM_TYPES, RARITY, gearMods, showGear, showShop, shopStock, addToBag, rollRarity, waveTimeUp, stapleEnemies, onScreen, spawnBoss, dropItem, nudge, startGame, startStage, showStages, syncProgress, fire, gainXP, chooseUpgrade, openQuiz, quizKey, resolveQuiz, makeQuestion, stageCfg, bossHp, BOSS_TYPES, bossFor, wPow, xpNeed,
      startEndless, startDaily, showDaily, showAch, achCheck, ACH, gameOver, dailyInfo, endlessCfg, startWave,
      seekIntro(t) { if (S.mode !== 'intro') startIntro(); introT = t; }, INTRO_LEN,
    };
  }
  syncMute();
  resize();
  if (/[?&](nointro|debug)\b/.test(location.search)) toMenu(); else startIntro();
  requestAnimationFrame(frame);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load(`40px ${NUM_FONT}`), document.fonts.load(`30px ${UI_FONT}`)])
      .catch(() => {}).then(() => renderBackground());
  }
})();
