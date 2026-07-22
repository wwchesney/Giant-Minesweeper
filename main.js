// main.js — entry point: game loop glue, input handling
(() => {
  let CELL_SIZE = 28;
  const MIN_CELL_SIZE = 10;
  const MAX_CELL_SIZE = 64;
  const PAN_STEP = 3; // cells scrolled per arrow-key press

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const timerEl = document.getElementById('timer');
  const minesEl = document.getElementById('mines-left');
  const coordsEl = document.getElementById('coords');
  const restartBtn = document.getElementById('restart-btn');
  const overlay = document.getElementById('overlay');
  const overlayMessage = document.getElementById('overlay-message');
  const overlayRestartBtn = document.getElementById('overlay-restart-btn');

  let viewX = 0;
  let viewY = 0;
  let game = { status: 'playing', hitCell: null };

  function clampView() {
    const cols = Math.floor(canvas.width / CELL_SIZE);
    const rows = Math.floor(canvas.height / CELL_SIZE);
    viewX = Math.max(Grid.MAP_MIN, Math.min(Grid.MAP_MAX - cols, viewX));
    viewY = Math.max(Grid.MAP_MIN, Math.min(Grid.MAP_MAX - rows, viewY));
  }

  function centerViewport() {
    const cols = Math.floor(canvas.width / CELL_SIZE);
    const rows = Math.floor(canvas.height / CELL_SIZE);
    viewX = -Math.floor(cols / 2);
    viewY = -Math.floor(rows / 2);
  }

  // Zoom while keeping the map location at the viewport's center fixed on screen.
  function zoomBy(factor) {
    const newSize = Math.max(MIN_CELL_SIZE, Math.min(MAX_CELL_SIZE, Math.round(CELL_SIZE * factor)));
    if (newSize === CELL_SIZE) return;

    const oldCols = canvas.width / CELL_SIZE;
    const oldRows = canvas.height / CELL_SIZE;
    const centerX = viewX + oldCols / 2;
    const centerY = viewY + oldRows / 2;

    CELL_SIZE = newSize;

    const newCols = canvas.width / CELL_SIZE;
    const newRows = canvas.height / CELL_SIZE;
    viewX = Math.round(centerX - newCols / 2);
    viewY = Math.round(centerY - newRows / 2);
    clampView();
    render();
  }

  function render(offsetPxX = 0, offsetPxY = 0) {
    Renderer.draw(ctx, canvas.width, canvas.height, viewX, viewY, CELL_SIZE, game, offsetPxX, offsetPxY);
    coordsEl.textContent = `(${viewX}, ${viewY})`;
    minesEl.textContent = String(Grid.minesInRegion() - Grid.flaggedCount());
  }

  function newGame() {
    const seed = Math.floor(Math.random() * 0xffffffff);
    Grid.setSeed(seed);
    game = { status: 'playing', hitCell: null };

    Timer.reset();
    timerEl.textContent = '00:00';
    overlay.classList.add('hidden');

    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.floor(rect.width);
    canvas.height = Math.floor(rect.height);
    centerViewport();
    render();
  }

  function endGame(status) {
    game.status = status;
    Timer.stop();
    overlayMessage.textContent = status === 'won'
      ? 'Region cleared — you win! 🎉'
      : 'Boom! You hit a mine.';
    overlay.classList.remove('hidden');
    render();
  }

  function handleReveal(x, y) {
    if (game.status !== 'playing') return;
    const st = Grid.getState(x, y);

    // Chording: clicking an already-revealed number clears its unflagged
    // neighbors if enough of them are flagged to match the number.
    if (st.revealed) {
      const result = Grid.chord(x, y);
      if (!result.triggered) return;
      if (result.mine) {
        game.hitCell = result.hitCell;
        endGame('lost');
        return;
      }
      if (Grid.isRegionCleared()) {
        endGame('won');
        return;
      }
      render();
      return;
    }

    if (st.flagged) return;

    if (!Timer.isRunning() && Timer.getElapsed() === 0) Timer.start();

    const result = Grid.reveal(x, y);
    if (result.mine) {
      game.hitCell = { x, y };
      endGame('lost');
      return;
    }
    if (Grid.isRegionCleared()) {
      endGame('won');
      return;
    }
    render();
  }

  function handleFlag(x, y) {
    if (game.status !== 'playing') return;
    Grid.toggleFlag(x, y);
    render();
  }

  // Left-button drag pans the map; a left-button press+release that never
  // travels past DRAG_THRESHOLD is treated as a plain click (reveal) instead.
  // Right-click still flags immediately — no drag gesture for it.
  const DRAG_THRESHOLD = 4; // pixels of movement before a gesture counts as a drag

  let pointerDown = false;
  let isDragging = false;
  let dragStartClientX = 0;
  let dragStartClientY = 0;
  let dragStartViewX = 0;
  let dragStartViewY = 0;

  function cellAtClientPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return { x: viewX + Math.floor(px / CELL_SIZE), y: viewY + Math.floor(py / CELL_SIZE) };
  }

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
      if (game.status !== 'playing') return;
      const { x, y } = cellAtClientPoint(e.clientX, e.clientY);
      handleFlag(x, y);
      return;
    }
    if (e.button !== 0) return;
    pointerDown = true;
    isDragging = false;
    dragStartClientX = e.clientX;
    dragStartClientY = e.clientY;
    dragStartViewX = viewX;
    dragStartViewY = viewY;
  });

  // Always computed as the total displacement since mousedown (not incremental
  // per-move deltas), so however granular the browser's mousemove events are,
  // nothing gets lost or double-counted — the view is simply a direct function
  // of total drag distance at every point.
  window.addEventListener('mousemove', (e) => {
    if (!pointerDown) return;
    const totalDx = e.clientX - dragStartClientX;
    const totalDy = e.clientY - dragStartClientY;

    if (!isDragging) {
      if (Math.hypot(totalDx, totalDy) < DRAG_THRESHOLD) return;
      isDragging = true;
      canvas.classList.add('dragging');
    }

    const cellDX = Math.trunc(totalDx / CELL_SIZE);
    const cellDY = Math.trunc(totalDy / CELL_SIZE);
    viewX = dragStartViewX - cellDX;
    viewY = dragStartViewY - cellDY;
    clampView();
    render(totalDx - cellDX * CELL_SIZE, totalDy - cellDY * CELL_SIZE);
  });

  window.addEventListener('mouseup', (e) => {
    if (!pointerDown) return;
    pointerDown = false;
    canvas.classList.remove('dragging');

    if (!isDragging && game.status === 'playing') {
      const { x, y } = cellAtClientPoint(e.clientX, e.clientY);
      handleReveal(x, y);
    }
    isDragging = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
  }, { passive: false });

  const PAN_KEYS = {
    ArrowUp: [0, -PAN_STEP], ArrowDown: [0, PAN_STEP],
    ArrowLeft: [-PAN_STEP, 0], ArrowRight: [PAN_STEP, 0],
    w: [0, -PAN_STEP], s: [0, PAN_STEP], a: [-PAN_STEP, 0], d: [PAN_STEP, 0],
  };

  const ZOOM_KEYS = {
    '+': 1.15, '=': 1.15,
    '-': 1 / 1.15, '_': 1 / 1.15,
  };

  window.addEventListener('keydown', (e) => {
    if (ZOOM_KEYS[e.key]) {
      e.preventDefault();
      zoomBy(ZOOM_KEYS[e.key]);
      return;
    }

    const delta = PAN_KEYS[e.key];
    if (!delta) return;
    e.preventDefault();
    viewX += delta[0];
    viewY += delta[1];
    clampView();
    render();
  });

  window.addEventListener('resize', () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.floor(rect.width);
    canvas.height = Math.floor(rect.height);
    clampView();
    render();
  });

  restartBtn.addEventListener('click', newGame);
  overlayRestartBtn.addEventListener('click', newGame);

  Timer.setOnTick((ms) => {
    timerEl.textContent = Timer.formatTime(ms);
  });

  newGame();
})();
