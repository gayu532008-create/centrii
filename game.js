const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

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

const player = {
  x: 100,
  y: GAME_HEIGHT / 2,
  radius: 18,
  angle: 0,
  speed: 220,
  color: "#4da6ff",
  visorColor: "#00f5ff"
};

const keys = {};
const mouse = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2, down: false };

window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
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
  }

  const nextX = player.x + mx * player.speed * dt;
  let blockedX = false;
  for (const wall of walls) {
    if (circleRectCollide(nextX, player.y, player.radius, wall)) {
      blockedX = true;
      break;
    }
  }
  if (!blockedX) player.x = nextX;

  const nextY = player.y + my * player.speed * dt;
  let blockedY = false;
  for (const wall of walls) {
    if (circleRectCollide(player.x, nextY, player.radius, wall)) {
      blockedY = true;
      break;
    }
  }
  if (!blockedY) player.y = nextY;

  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
}

let lastTime = 0;

function update(dt) {
  updatePlayerMovement(dt);
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Subtle shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.arc(2, 4, player.radius + 2, 0, Math.PI * 2);
  ctx.fill();

  // Metallic chassis body
  ctx.fillStyle = "#2b3d54";
  ctx.strokeStyle = "#7ab8ff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-16, -15, 32, 30, 8);
  ctx.fill();
  ctx.stroke();

  // Shoulder thrusters / armor plates
  ctx.fillStyle = "#1c2838";
  ctx.fillRect(-14, -18, 12, 5);
  ctx.fillRect(-14, 13, 12, 5);

  // Glowing core & visor facing +X
  ctx.fillStyle = player.visorColor;
  ctx.shadowColor = player.visorColor;
  ctx.shadowBlur = 10;
  ctx.fillRect(6, -8, 9, 16);
  ctx.shadowBlur = 0;

  // Energy core on back
  ctx.fillStyle = "#00e5ff";
  ctx.beginPath();
  ctx.arc(-4, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  // Blaster barrel
  ctx.fillStyle = "#90a4ae";
  ctx.fillRect(12, 6, 12, 5);

  ctx.restore();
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

function render() {
  drawEnvironment();
  drawPlayer();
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
