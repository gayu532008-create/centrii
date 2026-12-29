const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const SoundEngine = {
  ctx: null,
  musicStarted: false,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    if (!this.musicStarted && this.ctx) {
      this.musicStarted = true;
      this.startAmbience();
    }
  },
  playTone(freq, duration, type = "sine", vol = 0.08) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },
  playLaser() {
    this.playTone(620, 0.09, "sawtooth", 0.05);
  },
  playAlarm() {
    this.playTone(880, 0.14, "square", 0.04);
  },
  playExplosion() {
    this.playTone(110, 0.22, "triangle", 0.09);
  },
  startAmbience() {
    if (!this.ctx) return;
    setInterval(() => {
      if (this.ctx && this.ctx.state === "running") {
        this.playTone(65, 0.4, "sine", 0.02);
      }
    }, 1200);
  }
};

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

const walls = [
  // Outer laboratory perimeter
  { x: 0, y: 0, w: GAME_WIDTH, h: 24 },
  { x: 0, y: GAME_HEIGHT - 24, w: GAME_WIDTH, h: 24 },
  { x: 0, y: 0, w: 24, h: GAME_HEIGHT },
  { x: GAME_WIDTH - 24, y: 0, w: 24, h: GAME_HEIGHT },
  // Interior lab partitions
  { x: 180, y: 120, w: 140, h: 26 },
  { x: 640, y: 120, w: 140, h: 26 },
  { x: 180, y: 454, w: 140, h: 26 },
  { x: 640, y: 454, w: 140, h: 26 },
  { x: 455, y: 180, w: 50, h: 110 },
  { x: 455, y: 340, w: 50, h: 110 }
];

const glowPanels = [
  { x: 100, y: 6, w: 90, h: 6, color: "#00e5ff" },
  { x: 435, y: 6, w: 90, h: 6, color: "#00e5ff" },
  { x: 770, y: 6, w: 90, h: 6, color: "#00e5ff" },
  { x: 205, y: 128, w: 90, h: 6, color: "#00e5ff" },
  { x: 665, y: 128, w: 90, h: 6, color: "#00e5ff" },
  { x: 205, y: 462, w: 90, h: 6, color: "#ff9100" },
  { x: 665, y: 462, w: 90, h: 6, color: "#ff9100" }
];

const turrets = [
  { x: 250, y: 80, radius: 16, angle: 0, range: 260, fireCooldown: 1.4, timer: 0.6, hp: 50, maxHp: 50, active: true },
  { x: 710, y: 520, radius: 16, angle: Math.PI, range: 260, fireCooldown: 1.4, timer: 1.0, hp: 50, maxHp: 50, active: true }
];

let gameState = "start"; // "start" | "playing" | "paused" | "gameover" | "victory"

function resetGame() {
  player.hp = player.maxHp;
  player.boostCooldown = 0;
  player.shieldCooldown = 0;
  player.boostActive = 0;
  player.shieldActive = 0;
  loadLevel(1);
  gameState = "playing";
}

let currentLevel = 1;
const MAX_LEVELS = 3;

function loadLevel(levelNum) {
  currentLevel = levelNum;
  player.x = 100;
  player.y = GAME_HEIGHT / 2;
  projectiles.length = 0;
  particles.length = 0;

  waveState.current = 1;
  waveState.max = levelNum + 1;
  waveState.clearTimer = 0;
  waveState.allCleared = false;
  spawnWave(1);

  turrets.forEach((t, idx) => {
    t.hp = t.maxHp + (levelNum - 1) * 15;
    t.active = true;
    t.fireCooldown = Math.max(0.8, 1.4 - (levelNum - 1) * 0.25);
    t.timer = 0.5 + idx * 0.3;
  });

  accessCards.forEach((c) => {
    c.collected = false;
  });
  doors.forEach((d) => {
    d.locked = true;
  });
  terminals.forEach((t) => {
    t.progress = 0;
    t.hacked = false;
  });

  controlPanel.progress = 0;
  controlPanel.disabled = false;

  boss.active = levelNum === 3;
  boss.defeated = false;
  boss.hp = boss.maxHp;
  boss.x = 780;
  boss.y = 300;

  triggerAlert(`LEVEL ${levelNum}: ${levelNum === 3 ? "FINAL SECTOR - BOSS DETECTED" : "SURVIVE & HACK TERMINAL"}`, 2.5);
}

const waveState = {
  current: 1,
  max: 3,
  clearTimer: 0,
  allCleared: false
};

function spawnWave(waveNum) {
  enemies.length = 0;
  const count = 2 + waveNum * 2;
  const types = ["chaser", "patrol", "shooter"];
  const spawnPoints = [
    { x: 780, y: 120 },
    { x: 820, y: 300 },
    { x: 780, y: 480 },
    { x: 560, y: 90 },
    { x: 560, y: 510 },
    { x: 680, y: 240 },
    { x: 680, y: 360 },
    { x: 860, y: 200 }
  ];
  for (let i = 0; i < count; i++) {
    const pt = spawnPoints[i % spawnPoints.length];
    const type = types[i % types.length];
    spawnEnemy(type, pt.x, pt.y);
  }
}

const enemies = [];

function spawnEnemy(type, x, y) {
  const configs = {
    chaser: { radius: 15, speed: 120, hp: 35, color: "#ff5252", fireCooldown: 999 },
    patrol: { radius: 16, speed: 85, hp: 45, color: "#ffab40", fireCooldown: 1.8 },
    shooter: { radius: 17, speed: 75, hp: 50, color: "#e040fb", fireCooldown: 1.3 }
  };
  const cfg = configs[type] || configs.chaser;
  enemies.push({
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: cfg.radius,
    speed: cfg.speed,
    hp: cfg.hp,
    maxHp: cfg.hp,
    color: cfg.color,
    angle: 0,
    fireCooldown: cfg.fireCooldown,
    timer: Math.random() * 1.2,
    patrolDir: 1
  });
}

spawnEnemy("chaser", 780, 180);
spawnEnemy("patrol", 560, 300);
spawnEnemy("shooter", 820, 420);

const projectiles = [];

function spawnLaser(x, y, angle, speed, fromPlayer, color, damage = 15) {
  projectiles.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 4,
    fromPlayer,
    color,
    damage
  });
}

const alertState = {
  active: false,
  timer: 0,
  flashTime: 0,
  message: ""
};

function triggerAlert(message, duration = 3.0) {
  alertState.active = true;
  alertState.timer = Math.max(alertState.timer, duration);
  alertState.message = message;
  SoundEngine.playAlarm();
}

const cameras = [
  { x: 140, y: 32, baseAngle: Math.PI / 2, sweep: 0.7, speed: 1.2, phase: 0, range: 210, fov: 0.45, detected: false },
  { x: 820, y: 32, baseAngle: Math.PI / 2, sweep: 0.7, speed: 1.1, phase: 1.4, range: 210, fov: 0.45, detected: false }
];

const obstacles = [
  { type: "barrier", x: 360, y: 200, w: 20, h: 90, baseY: 200, range: 90, speed: 1.6, phase: 0 },
  { type: "electric", x: 540, y: 180, w: 60, h: 60, cycle: 3.0, timer: 0, active: true },
  { type: "electric", x: 310, y: 360, w: 60, h: 60, cycle: 3.0, timer: 1.5, active: false }
];

const mission = {
  objectives: [
    { id: "waves", text: "Survive Enemy Waves", done: false },
    { id: "card", text: "Collect Access Card", done: false },
    { id: "hack", text: "Hack Security Terminal", done: false },
    { id: "control", text: "Disable Main Control", done: false }
  ]
};

const terminals = [
  { x: 480, y: 100, radius: 18, progress: 0, hacked: false }
];

const boss = {
  active: false,
  defeated: false,
  x: 780,
  y: 300,
  radius: 30,
  hp: 300,
  maxHp: 300,
  speed: 65,
  angle: Math.PI,
  attackTimer: 1.5,
  patternIndex: 0
};

const controlPanel = {
  x: 840,
  y: 300,
  radius: 22,
  progress: 0,
  disabled: false
};

function updateMission() {
  mission.objectives[0].done = waveState.allCleared;
  mission.objectives[1].done = accessCards.every((c) => c.collected);
  mission.objectives[2].done = terminals.every((t) => t.hacked);
  mission.objectives[3].done = controlPanel.disabled;
}
  { id: "key-1", x: 110, y: 90, collected: false, color: "#ffd740" }
];

const doors = [
  { id: "door-1", x: 896, y: 250, w: 40, h: 100, locked: true, requiredKey: "key-1" }
];

const energyCells = [
  { x: 340, y: 80, radius: 10, heal: 25, pulse: 0 },
  { x: 620, y: 520, radius: 10, heal: 25, pulse: 1.5 }
];

function spawnEnergyCell(x, y, heal = 20) {
  energyCells.push({ x, y, radius: 10, heal, pulse: 0 });
}

const particles = [];

function spawnExplosion(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 40 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      size: 2 + Math.random() * 3,
      color
    });
  }
}
  x: 100,
  y: GAME_HEIGHT / 2,
  radius: 18,
  angle: 0,
  speed: 220,
  color: "#4da6ff",
  visorColor: "#00f5ff",
  animTime: 0,
  isMoving: false,
  shootAnimTimer: 0,
  damageAnimTimer: 0,
  fireCooldown: 0.22,
  fireTimer: 0,
  hp: 100,
  maxHp: 100,
  invulnTimer: 0,
  boostActive: 0,
  boostCooldown: 0,
  shieldActive: 0,
  shieldCooldown: 0
};

function damagePlayer(amount) {
  if (player.invulnTimer > 0 || player.shieldActive > 0 || player.hp <= 0) return;
  player.hp = Math.max(0, player.hp - amount);
  player.damageAnimTimer = 0.2;
  player.invulnTimer = 0.45;
  spawnExplosion(player.x, player.y, "#ff5252", 8);
}

const keys = {};
const mouse = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2, down: false };

window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "Enter" && (gameState === "start" || gameState === "gameover" || gameState === "victory")) {
    SoundEngine.init();
    resetGame();
  } else if ((e.code === "KeyP" || e.code === "Escape") && (gameState === "playing" || gameState === "paused")) {
    gameState = gameState === "playing" ? "paused" : "playing";
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener("mousedown", () => {
  mouse.down = true;
});

window.addEventListener("mouseup", () => {
  mouse.down = false;
});

function circleRectCollide(cx, cy, cr, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function updatePlayerMovement(dt) {
  let mx = 0;
  let my = 0;
  if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
  if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
  if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;

  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    player.isMoving = true;
    player.animTime += dt * 10;
  } else {
    player.isMoving = false;
    player.animTime += dt * 2.5;
  }

  if (player.shootAnimTimer > 0) player.shootAnimTimer = Math.max(0, player.shootAnimTimer - dt);
  if (player.damageAnimTimer > 0) player.damageAnimTimer = Math.max(0, player.damageAnimTimer - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.boostActive > 0) player.boostActive = Math.max(0, player.boostActive - dt);
  if (player.boostCooldown > 0) player.boostCooldown = Math.max(0, player.boostCooldown - dt);
  if (player.shieldActive > 0) player.shieldActive = Math.max(0, player.shieldActive - dt);
  if (player.shieldCooldown > 0) player.shieldCooldown = Math.max(0, player.shieldCooldown - dt);

  if ((keys["ShiftLeft"] || keys["ShiftRight"]) && player.boostCooldown <= 0) {
    player.boostActive = 2.5;
    player.boostCooldown = 7.0;
  }
  if (keys["KeyQ"] && player.shieldCooldown <= 0) {
    player.shieldActive = 3.0;
    player.shieldCooldown = 10.0;
  }

  const currentSpeed = player.boostActive > 0 ? player.speed * 1.6 : player.speed;

  const nextX = player.x + mx * currentSpeed * dt;
  let blockedX = false;
  for (const wall of walls) {
    if (circleRectCollide(nextX, player.y, player.radius, wall)) {
      blockedX = true;
      break;
    }
  }
  if (!blockedX) {
    for (const door of doors) {
      if (door.locked && circleRectCollide(nextX, player.y, player.radius, door)) {
        blockedX = true;
        break;
      }
    }
  }
  if (!blockedX) player.x = nextX;

  const nextY = player.y + my * currentSpeed * dt;
  let blockedY = false;
  for (const wall of walls) {
    if (circleRectCollide(player.x, nextY, player.radius, wall)) {
      blockedY = true;
      break;
    }
  }
  if (!blockedY) {
    for (const door of doors) {
      if (door.locked && circleRectCollide(player.x, nextY, player.radius, door)) {
        blockedY = true;
        break;
      }
    }
  }
  if (!blockedY) player.y = nextY;

  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  if (player.fireTimer > 0) player.fireTimer -= dt;
  if ((mouse.down || keys["Space"]) && player.fireTimer <= 0) {
    SoundEngine.init();
    SoundEngine.playLaser();
    player.fireTimer = player.fireCooldown;
    player.shootAnimTimer = 0.1;
    spawnLaser(
      player.x + Math.cos(player.angle) * 24,
      player.y + Math.sin(player.angle) * 24,
      player.angle,
      460,
      true,
      "#00f5ff",
      20
    );
  }
}

function updateTurrets(dt) {
  for (const t of turrets) {
    if (!t.active || t.hp <= 0) continue;
    const dist = Math.hypot(player.x - t.x, player.y - t.y);
    if (dist <= t.range) {
      t.angle = Math.atan2(player.y - t.y, player.x - t.x);
      t.timer -= dt;
      if (t.timer <= 0) {
        t.timer = t.fireCooldown;
        spawnLaser(
          t.x + Math.cos(t.angle) * 20,
          t.y + Math.sin(t.angle) * 20,
          t.angle,
          340,
          false,
          "#ff5252",
          12
        );
      }
    } else {
      t.angle += dt * 0.7;
    }
  }
}

function drawTurrets() {
  for (const t of turrets) {
    if (t.hp <= 0) continue;
    ctx.save();
    ctx.translate(t.x, t.y);

    // Base mount
    ctx.fillStyle = "#263238";
    ctx.strokeStyle = t.active ? "#ff7043" : "#546e7a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating barrel
    ctx.rotate(t.angle);
    ctx.fillStyle = "#b0bec5";
    ctx.fillRect(0, -4, 22, 8);
    ctx.fillStyle = t.active ? "#ff3d00" : "#607d8b";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.angle = Math.atan2(dy, dx);

    let mx = 0;
    let my = 0;
    if (e.type === "chaser") {
      mx = dx / dist;
      my = dy / dist;
    } else if (e.type === "patrol") {
      my = e.patrolDir;
    } else if (e.type === "shooter") {
      if (dist > 260) {
        mx = dx / dist;
        my = dy / dist;
      } else if (dist < 170) {
        mx = -dx / dist;
        my = -dy / dist;
      }
    }

    const nextX = e.x + mx * e.speed * dt;
    let hitX = false;
    for (const w of walls) {
      if (circleRectCollide(nextX, e.y, e.radius, w)) {
        hitX = true;
        break;
      }
    }
    if (!hitX) e.x = nextX;

    const nextY = e.y + my * e.speed * dt;
    let hitY = false;
    for (const w of walls) {
      if (circleRectCollide(e.x, nextY, e.radius, w)) {
        hitY = true;
        break;
      }
    }
    if (!hitY) {
      e.y = nextY;
    } else if (e.type === "patrol") {
      e.patrolDir *= -1;
    }

    if (e.type === "shooter" || e.type === "patrol") {
      e.timer -= dt;
      if (e.timer <= 0 && dist < 340) {
        e.timer = e.fireCooldown;
        spawnLaser(
          e.x + Math.cos(e.angle) * 18,
          e.y + Math.sin(e.angle) * 18,
          e.angle,
          300,
          false,
          e.color,
          10
        );
      }
    }
  }
}

function drawEnemies() {
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);

    ctx.fillStyle = "#262b38";
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing sensor eye
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(6, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function updateBoss(dt) {
  if (!boss.active || boss.defeated) return;
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  boss.angle = Math.atan2(dy, dx);

  if (dist > 180) {
    const nx = boss.x + (dx / dist) * boss.speed * dt;
    const ny = boss.y + (dy / dist) * boss.speed * dt;
    if (!walls.some((w) => circleRectCollide(nx, boss.y, boss.radius, w))) boss.x = nx;
    if (!walls.some((w) => circleRectCollide(boss.x, ny, boss.radius, w))) boss.y = ny;
  }

  boss.attackTimer -= dt;
  if (boss.attackTimer <= 0) {
    boss.patternIndex = (boss.patternIndex + 1) % 2;
    if (boss.patternIndex === 0) {
      // Aimed 3-way spread
      boss.attackTimer = 1.6;
      for (let i = -1; i <= 1; i++) {
        spawnLaser(boss.x, boss.y, boss.angle + i * 0.22, 320, false, "#ff1744", 15);
      }
    } else {
      // Radial 8-way burst
      boss.attackTimer = 2.0;
      for (let i = 0; i < 8; i++) {
        spawnLaser(boss.x, boss.y, (Math.PI * 2 * i) / 8, 260, false, "#ff9100", 12);
      }
    }
  }
}

function drawBoss() {
  if (!boss.active || boss.defeated) return;
  ctx.save();
  ctx.translate(boss.x, boss.y);
  ctx.rotate(boss.angle);

  ctx.fillStyle = "#1c1f2b";
  ctx.strokeStyle = "#ff1744";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ff1744";
  ctx.fillRect(10, -10, 14, 20);
  ctx.restore();

  // Boss Health Bar at bottom center
  const bw = 340;
  const bh = 14;
  const bx = GAME_WIDTH / 2 - bw / 2;
  const by = GAME_HEIGHT - 46;
  ctx.fillStyle = "rgba(10, 18, 30, 0.85)";
  ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
  ctx.fillStyle = "#ff1744";
  ctx.fillRect(bx, by, bw * (boss.hp / boss.maxHp), bh);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`OMEGA GUARDIAN BOSS: ${Math.ceil(boss.hp)} / ${boss.maxHp}`, GAME_WIDTH / 2, by + 11);
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    let remove = false;
    for (const w of walls) {
      if (circleRectCollide(p.x, p.y, p.radius, w)) {
        remove = true;
        break;
      }
    }

    if (!remove && p.fromPlayer) {
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius) {
          e.hp -= p.damage;
          spawnExplosion(p.x, p.y, e.color, 6);
          if (e.hp <= 0) {
            spawnExplosion(e.x, e.y, e.color, 18);
            if (Math.random() < 0.45) spawnEnergyCell(e.x, e.y, 20);
          }
          remove = true;
          break;
        }
      }
      if (!remove) {
        for (const t of turrets) {
          if (t.hp <= 0) continue;
          if (Math.hypot(p.x - t.x, p.y - t.y) < p.radius + t.radius) {
            t.hp -= p.damage;
            spawnExplosion(p.x, p.y, "#ff7043", 6);
            if (t.hp <= 0) {
              spawnExplosion(t.x, t.y, "#ff7043", 18);
            }
            remove = true;
            break;
          }
        }
      }
      if (!remove && boss.active && !boss.defeated) {
        if (Math.hypot(p.x - boss.x, p.y - boss.y) < p.radius + boss.radius) {
          boss.hp = Math.max(0, boss.hp - p.damage);
          spawnExplosion(p.x, p.y, "#ff1744", 6);
          if (boss.hp <= 0) {
            boss.defeated = true;
            boss.active = false;
            spawnExplosion(boss.x, boss.y, "#ff1744", 35);
            triggerAlert("OMEGA GUARDIAN DESTROYED", 3.0);
          }
          remove = true;
        }
      }
    }

    if (!remove && !p.fromPlayer) {
      if (Math.hypot(p.x - player.x, p.y - player.y) < p.radius + player.radius) {
        damagePlayer(p.damage);
        remove = true;
      }
    }

    if (remove) {
      projectiles.splice(i, 1);
    }
  }
}

function drawProjectiles() {
  for (const p of projectiles) {
    ctx.save();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function updateCameras(dt) {
  for (const cam of cameras) {
    cam.phase += dt * cam.speed;
    const angle = cam.baseAngle + Math.sin(cam.phase) * cam.sweep;
    cam.currentAngle = angle;

    const dx = player.x - cam.x;
    const dy = player.y - cam.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= cam.range) {
      let diff = Math.atan2(dy, dx) - angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cam.detected = Math.abs(diff) <= cam.fov / 2;
      if (cam.detected) {
        triggerAlert("SECURITY CAMERA ALERT: INTRUDER DETECTED", 2.5);
      }
    } else {
      cam.detected = false;
    }
  }
}

function drawCameras() {
  for (const cam of cameras) {
    const angle = cam.currentAngle ?? cam.baseAngle;
    ctx.save();
    ctx.fillStyle = cam.detected ? "rgba(255, 61, 0, 0.25)" : "rgba(0, 229, 255, 0.12)";
    ctx.beginPath();
    ctx.moveTo(cam.x, cam.y);
    ctx.arc(cam.x, cam.y, cam.range, angle - cam.fov / 2, angle + cam.fov / 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cam.detected ? "#ff3d00" : "#90a4ae";
    ctx.beginPath();
    ctx.arc(cam.x, cam.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function updateObstacles(dt) {
  for (const ob of obstacles) {
    if (ob.type === "barrier") {
      ob.phase += dt * ob.speed;
      ob.y = ob.baseY + Math.sin(ob.phase) * ob.range;
      if (circleRectCollide(player.x, player.y, player.radius, ob)) {
        damagePlayer(8);
      }
    } else if (ob.type === "electric") {
      ob.timer = (ob.timer + dt) % ob.cycle;
      ob.active = ob.timer < ob.cycle * 0.5;
      if (ob.active && circleRectCollide(player.x, player.y, player.radius, ob)) {
        damagePlayer(10);
      }
    }
  }
}

function drawObstacles() {
  for (const ob of obstacles) {
    if (ob.type === "barrier") {
      ctx.fillStyle = "#37474f";
      ctx.strokeStyle = "#ff9100";
      ctx.lineWidth = 2;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    } else if (ob.type === "electric") {
      ctx.save();
      ctx.fillStyle = ob.active ? "rgba(0, 229, 255, 0.28)" : "rgba(38, 50, 56, 0.45)";
      ctx.strokeStyle = ob.active ? "#00e5ff" : "#455a64";
      ctx.lineWidth = 2;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
      if (ob.active) {
        ctx.beginPath();
        ctx.moveTo(ob.x + 8, ob.y + ob.h / 2);
        ctx.lineTo(ob.x + ob.w / 2, ob.y + 10);
        ctx.lineTo(ob.x + ob.w - 8, ob.y + ob.h / 2);
        ctx.lineTo(ob.x + ob.w / 2, ob.y + ob.h - 10);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function updateControlPanel(dt) {
  if (controlPanel.disabled) return;
  const dist = Math.hypot(player.x - controlPanel.x, player.y - controlPanel.y);
  if (dist < player.radius + controlPanel.radius + 16 && keys["KeyE"]) {
    controlPanel.progress = Math.min(1, controlPanel.progress + dt * 0.45);
    if (controlPanel.progress >= 1) {
      controlPanel.disabled = true;
      spawnExplosion(controlPanel.x, controlPanel.y, "#00e676", 24);
      triggerAlert("MAIN CONTROL SYSTEM SHUTDOWN COMPLETE", 4.0);
    }
  }
}

function drawControlRoom() {
  // Control room floor highlight
  ctx.save();
  ctx.fillStyle = "rgba(0, 229, 255, 0.05)";
  ctx.fillRect(760, 210, 176, 180);
  ctx.strokeStyle = "rgba(0, 229, 255, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(760, 210, 176, 180);

  // Main Defence Control Panel
  ctx.fillStyle = controlPanel.disabled ? "#1b5e20" : "#263238";
  ctx.strokeStyle = controlPanel.disabled ? "#00e676" : "#ff9100";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(controlPanel.x, controlPanel.y, controlPanel.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = controlPanel.disabled ? "#00e676" : "#ff9100";
  ctx.beginPath();
  ctx.arc(controlPanel.x, controlPanel.y, 8, 0, Math.PI * 2);
  ctx.fill();

  if (!controlPanel.disabled && Math.hypot(player.x - controlPanel.x, player.y - controlPanel.y) < 65) {
    ctx.fillStyle = "#ff9100";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HOLD [E] TO SHUTDOWN", controlPanel.x, controlPanel.y - 30);
  }

  if (!controlPanel.disabled && controlPanel.progress > 0) {
    ctx.fillStyle = "#102027";
    ctx.fillRect(controlPanel.x - 26, controlPanel.y + 28, 52, 6);
    ctx.fillStyle = "#00e676";
    ctx.fillRect(controlPanel.x - 26, controlPanel.y + 28, 52 * controlPanel.progress, 6);
  }
  ctx.restore();
}

function updateTerminals(dt) {
  for (const term of terminals) {
    if (term.hacked) continue;
    const dist = Math.hypot(player.x - term.x, player.y - term.y);
    if (dist < player.radius + term.radius + 14 && keys["KeyE"]) {
      term.progress = Math.min(1, term.progress + dt * 0.55);
      if (term.progress >= 1) {
        term.hacked = true;
        for (const t of turrets) t.active = false;
        for (const c of cameras) c.detected = false;
        spawnExplosion(term.x, term.y, "#00e5ff", 14);
        triggerAlert("AUTOMATED DEFENCES DISABLED", 2.5);
      }
    }
  }
}

function drawTerminals() {
  for (const term of terminals) {
    ctx.save();
    ctx.fillStyle = term.hacked ? "#00e676" : "#263238";
    ctx.strokeStyle = term.hacked ? "#00e676" : "#00e5ff";
    ctx.lineWidth = 2;
    ctx.fillRect(term.x - 14, term.y - 12, 28, 24);
    ctx.strokeRect(term.x - 14, term.y - 12, 28, 24);

    if (!term.hacked && Math.hypot(player.x - term.x, player.y - term.y) < 55) {
      ctx.fillStyle = "#00e5ff";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HOLD [E] TO HACK", term.x, term.y - 22);
    }

    if (!term.hacked && term.progress > 0) {
      ctx.fillStyle = "#102027";
      ctx.fillRect(term.x - 20, term.y + 18, 40, 6);
      ctx.fillStyle = "#00e5ff";
      ctx.fillRect(term.x - 20, term.y + 18, 40 * term.progress, 6);
    }
    ctx.restore();
  }
}

function updateDoorsAndCards() {
  for (const card of accessCards) {
    if (!card.collected && Math.hypot(player.x - card.x, player.y - card.y) < player.radius + 12) {
      card.collected = true;
      spawnExplosion(card.x, card.y, card.color, 10);
      for (const door of doors) {
        if (door.requiredKey === card.id) {
          door.locked = false;
        }
      }
    }
  }
}

function drawDoorsAndCards() {
  for (const card of accessCards) {
    if (card.collected) continue;
    ctx.save();
    ctx.fillStyle = card.color;
    ctx.shadowColor = card.color;
    ctx.shadowBlur = 10;
    ctx.fillRect(card.x - 10, card.y - 7, 20, 14);
    ctx.fillStyle = "#1c2838";
    ctx.fillRect(card.x - 6, card.y - 3, 6, 4);
    ctx.restore();
  }

  for (const door of doors) {
    ctx.save();
    if (door.locked) {
      ctx.fillStyle = "#b71c1c";
      ctx.strokeStyle = "#ff5252";
      ctx.lineWidth = 2;
      ctx.fillRect(door.x, door.y, door.w, door.h);
      ctx.strokeRect(door.x, door.y, door.w, door.h);
    } else {
      ctx.fillStyle = "rgba(0, 230, 118, 0.2)";
      ctx.strokeStyle = "#00e676";
      ctx.lineWidth = 2;
      ctx.strokeRect(door.x, door.y, door.w, door.h);
    }
    ctx.restore();
  }
}

function updateEnergyCells(dt) {
  for (let i = energyCells.length - 1; i >= 0; i--) {
    const c = energyCells[i];
    c.pulse += dt * 4;
    if (Math.hypot(player.x - c.x, player.y - c.y) < player.radius + c.radius) {
      if (player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp, player.hp + c.heal);
        spawnExplosion(c.x, c.y, "#00e676", 8);
        energyCells.splice(i, 1);
      }
    }
  }
}

function drawEnergyCells() {
  for (const c of energyCells) {
    const glow = 6 + Math.sin(c.pulse) * 3;
    ctx.save();
    ctx.fillStyle = "#00e676";
    ctx.shadowColor = "#00e676";
    ctx.shadowBlur = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(c.x - 2, c.y - 5, 4, 10);
    ctx.fillRect(c.x - 5, c.y - 2, 10, 4);
    ctx.restore();
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

function drawParticles() {
  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    ctx.restore();
  }
}

let lastTime = 0;

function updateAlert(dt) {
  if (alertState.timer > 0) {
    alertState.timer -= dt;
    alertState.flashTime += dt * 8;
    if (alertState.timer <= 0) {
      alertState.active = false;
      alertState.message = "";
    }
  }
}

function updateWaves(dt) {
  if (waveState.allCleared) return;
  const alive = enemies.some((e) => e.hp > 0);
  if (!alive) {
    waveState.clearTimer += dt;
    if (waveState.clearTimer >= 1.5) {
      waveState.clearTimer = 0;
      if (waveState.current < waveState.max) {
        waveState.current += 1;
        spawnWave(waveState.current);
        triggerAlert(`WAVE ${waveState.current} INCOMING`, 2.0);
      } else {
        waveState.allCleared = true;
      }
    }
  }
}

function updateLevelProgress() {
  const readyForNext = waveState.allCleared && terminals.every((t) => t.hacked) && (currentLevel < 3 || (boss.defeated && controlPanel.disabled));
  if (readyForNext && currentLevel < MAX_LEVELS) {
    loadLevel(currentLevel + 1);
  }
}

function update(dt) {
  if (gameState !== "playing") return;
  if (player.hp <= 0) {
    gameState = "gameover";
    return;
  }
  if (currentLevel === MAX_LEVELS && boss.defeated && controlPanel.disabled) {
    gameState = "victory";
    return;
  }
  updatePlayerMovement(dt);
  updateDoorsAndCards();
  updateTerminals(dt);
  updateControlPanel(dt);
  updateMission();
  updateLevelProgress();
  updateCameras(dt);
  updateAlert(dt);
  updateObstacles(dt);
  updateTurrets(dt);
  updateEnemies(dt);
  updateBoss(dt);
  updateWaves(dt);
  updateProjectiles(dt);
  updateEnergyCells(dt);
  updateParticles(dt);
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  const walkOffset = player.isMoving ? Math.sin(player.animTime) * 3 : 0;
  const idlePulse = 0.75 + 0.25 * Math.sin(player.animTime * 2);
  const recoil = player.shootAnimTimer > 0 ? -3 : 0;

  // Subtle shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.arc(2, 4, player.radius + 2, 0, Math.PI * 2);
  ctx.fill();

  // Animated robotic feet/treads
  ctx.fillStyle = "#16202c";
  ctx.fillRect(-10 + walkOffset, -19, 10, 5);
  ctx.fillRect(-10 - walkOffset, 14, 10, 5);

  // Metallic chassis body (flashes red on damage)
  ctx.fillStyle = player.damageAnimTimer > 0 ? "#8a2233" : "#2b3d54";
  ctx.strokeStyle = player.damageAnimTimer > 0 ? "#ff5252" : "#7ab8ff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-16 + recoil, -15, 32, 30, 8);
  ctx.fill();
  ctx.stroke();

  // Shoulder thrusters / armor plates
  ctx.fillStyle = "#1c2838";
  ctx.fillRect(-14 + recoil, -18, 12, 5);
  ctx.fillRect(-14 + recoil, 13, 12, 5);

  // Glowing core & visor facing +X
  ctx.fillStyle = player.damageAnimTimer > 0 ? "#ff5252" : player.visorColor;
  ctx.shadowColor = player.visorColor;
  ctx.shadowBlur = 10 * idlePulse;
  ctx.fillRect(6 + recoil, -8, 9, 16);
  ctx.shadowBlur = 0;

  // Energy core on back
  ctx.fillStyle = `rgba(0, 229, 255, ${idlePulse})`;
  ctx.beginPath();
  ctx.arc(-4 + recoil, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  // Blaster barrel + muzzle flash
  ctx.fillStyle = "#90a4ae";
  ctx.fillRect(12 + recoil, 6, 12, 5);
  if (player.shootAnimTimer > 0) {
    ctx.fillStyle = "#00f5ff";
    ctx.beginPath();
    ctx.arc(26 + recoil, 8.5, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (player.shieldActive > 0) {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 229, 255, 0.85)";
    ctx.fillStyle = "rgba(0, 229, 255, 0.14)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnvironment() {
  // Lab floor
  ctx.fillStyle = "#0c1320";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle floor grid
  ctx.strokeStyle = "rgba(0, 229, 255, 0.06)";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }

  // Metallic walls
  for (const wall of walls) {
    ctx.fillStyle = "#1d293a";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeStyle = "#364f6b";
    ctx.lineWidth = 2;
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  }

  // Glowing tech panels
  for (const panel of glowPanels) {
    ctx.save();
    ctx.fillStyle = panel.color;
    ctx.shadowColor = panel.color;
    ctx.shadowBlur = 10;
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
    ctx.restore();
  }
}

function drawHUD() {
  // Health Bar
  const barX = 36;
  const barY = 34;
  const barW = 190;
  const barH = 16;
  const ratio = player.hp / player.maxHp;

  ctx.fillStyle = "rgba(10, 18, 30, 0.85)";
  ctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
  ctx.strokeStyle = "#364f6b";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(barX - 4, barY - 4, barW + 8, barH + 8);

  ctx.fillStyle = ratio > 0.5 ? "#00e676" : ratio > 0.25 ? "#ffab40" : "#ff5252";
  ctx.fillRect(barX, barY, barW * ratio, barH);

  ctx.fillStyle = "#e3f2fd";
  ctx.font = "bold 12px Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`HP: ${Math.ceil(player.hp)} / ${player.maxHp}`, barX + 6, barY + 12);

  // Ability Cooldowns
  const boostText = player.boostActive > 0 ? "BOOST: ACTIVE" : player.boostCooldown > 0 ? `BOOST: ${player.boostCooldown.toFixed(1)}s` : "BOOST [Shift]: READY";
  const shieldText = player.shieldActive > 0 ? "SHIELD: ACTIVE" : player.shieldCooldown > 0 ? `SHIELD: ${player.shieldCooldown.toFixed(1)}s` : "SHIELD [Q]: READY";
  ctx.font = "600 11px Segoe UI, sans-serif";
  ctx.fillStyle = player.boostCooldown <= 0 ? "#00e5ff" : "#90a4ae";
  ctx.fillText(boostText, barX, barY + 34);
  ctx.fillStyle = player.shieldCooldown <= 0 ? "#00e676" : "#90a4ae";
  ctx.fillText(shieldText, barX + 125, barY + 34);

  ctx.fillStyle = "#b0bec5";
  ctx.fillText(`LEVEL: ${currentLevel}/${MAX_LEVELS}  |  WAVE: ${waveState.current}/${waveState.max}`, barX, barY + 50);

  // Mission Objectives Panel (Top-Right)
  const mX = GAME_WIDTH - 245;
  const mY = 30;
  ctx.fillStyle = "rgba(10, 18, 30, 0.85)";
  ctx.fillRect(mX, mY, 215, 92);
  ctx.strokeStyle = "#364f6b";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mX, mY, 215, 92);

  ctx.fillStyle = "#00e5ff";
  ctx.font = "bold 11px Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("MISSION OBJECTIVES", mX + 10, mY + 16);

  mission.objectives.forEach((obj, idx) => {
    ctx.fillStyle = obj.done ? "#00e676" : "#cfd8dc";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(`${obj.done ? "[✓]" : "[ ]"} ${obj.text}`, mX + 10, mY + 34 + idx * 16);
  });

  // Security Alert Banner & Flashing Border
  if (alertState.active) {
    const pulse = 0.35 + 0.35 * Math.sin(alertState.flashTime);
    ctx.strokeStyle = `rgba(255, 61, 0, ${pulse})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, GAME_WIDTH - 6, GAME_HEIGHT - 6);

    ctx.fillStyle = `rgba(183, 28, 28, ${0.55 + pulse * 0.4})`;
    ctx.fillRect(GAME_WIDTH / 2 - 210, 30, 420, 26);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(alertState.message, GAME_WIDTH / 2, 47);
  }
}

function drawOverlayScreen() {
  if (gameState === "playing") return;
  ctx.save();
  ctx.fillStyle = "rgba(7, 11, 18, 0.78)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.textAlign = "center";
  ctx.fillStyle = gameState === "gameover" ? "#ff5252" : gameState === "victory" ? "#00e676" : "#00e5ff";
  ctx.font = "bold 36px Segoe UI, sans-serif";
  const titles = {
    start: "ROGUE ROBOT: SURVIVAL",
    paused: "SYSTEM PAUSED",
    gameover: "SYSTEM FAILURE // GAME OVER",
    victory: "MAIN CONTROL DISABLED // VICTORY"
  };
  ctx.fillText(titles[gameState], GAME_WIDTH / 2, GAME_HEIGHT / 2 - 30);

  ctx.fillStyle = "#cfd8dc";
  ctx.font = "16px Segoe UI, sans-serif";
  const sub =
    gameState === "paused"
      ? "Press [P] or [ESC] to Resume"
      : "Press [ENTER] to " + (gameState === "start" ? "Start Mission" : "Restart");
  ctx.fillText(sub, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 18);

  if (gameState === "start") {
    ctx.font = "13px Segoe UI, sans-serif";
    ctx.fillStyle = "#90a4ae";
    ctx.fillText("WASD/Arrows: Move  |  Mouse/Space: Shoot  |  Shift: Boost  |  Q: Shield  |  E: Hack", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 58);
  }
  ctx.restore();
}

function render() {
  drawEnvironment();
  drawControlRoom();
  drawDoorsAndCards();
  drawTerminals();
  drawCameras();
  drawObstacles();
  drawEnergyCells();
  drawTurrets();
  drawEnemies();
  drawBoss();
  drawProjectiles();
  drawParticles();
  drawPlayer();
  drawHUD();
  drawOverlayScreen();
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  requestAnimationFrame(gameLoop);
});
