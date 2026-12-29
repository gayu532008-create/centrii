const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

let lastTime = 0;

function update(dt) {
  // Game state updates will be added in upcoming steps
  void dt;
}

function render() {
  ctx.fillStyle = "#0c1320";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#00e5ff";
  ctx.font = "600 20px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ROGUE ROBOT // SYSTEM INITIALIZED", GAME_WIDTH / 2, GAME_HEIGHT / 2);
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
