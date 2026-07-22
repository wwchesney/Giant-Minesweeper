// render.js — canvas drawing: viewport, cells, HUD helpers
const Renderer = (() => {
  // Classic Minesweeper number-color convention
  const NUM_COLORS = ['', '#1565c0', '#2e7d32', '#c62828', '#6a1b9a', '#801515', '#00838f', '#212121', '#757575'];

  // offsetPxX/Y is a sub-cell pixel shift (each in (-cellSize, cellSize)) used to
  // render a smooth in-between frame while drag-panning; viewX/viewY themselves
  // only ever change by whole cells. Defaults to 0 for all non-drag renders.
  function draw(ctx, canvasW, canvasH, viewX, viewY, cellSize, game, offsetPxX = 0, offsetPxY = 0) {
    ctx.clearRect(0, 0, canvasW, canvasH);

    const cols = Math.ceil(canvasW / cellSize) + 2;
    const rows = Math.ceil(canvasH / cellSize) + 2;

    // Only render cells actually visible in the viewport — the map itself is
    // never materialized beyond this, keeping huge maps cheap to draw. The loop
    // starts one cell early in each axis so the offset never exposes a gap at
    // the leading edge while dragging.
    for (let row = -1; row < rows; row++) {
      for (let col = -1; col < cols; col++) {
        drawCell(ctx, col * cellSize + offsetPxX, row * cellSize + offsetPxY, cellSize, viewX + col, viewY + row, game);
      }
    }

    drawRegionBoundary(ctx, viewX, viewY, cellSize, offsetPxX, offsetPxY);
  }

  function drawCell(ctx, px, py, size, x, y, game) {
    const st = Grid.getState(x, y);
    const mine = Grid.isMine(x, y);
    const gameOver = game.status === 'lost';
    const isTheHitMine = gameOver && game.hitCell && game.hitCell.x === x && game.hitCell.y === y;

    if (st.revealed) {
      ctx.fillStyle = isTheHitMine ? '#ff5252' : '#d8d8d8';
      ctx.fillRect(px, py, size, size);
      ctx.strokeStyle = '#b0b0b0';
      ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);

      if (mine) {
        drawMine(ctx, px, py, size);
      } else {
        const count = Grid.neighborMineCount(x, y);
        if (count > 0) {
          ctx.fillStyle = NUM_COLORS[count];
          ctx.font = `bold ${Math.floor(size * 0.55)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(count), px + size / 2, py + size / 2 + 1);
        }
      }
      return;
    }

    // Unrevealed: beveled "button" look
    ctx.fillStyle = '#bdbdbd';
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = '#eaeaea';
    ctx.fillRect(px, py, size, 2);
    ctx.fillRect(px, py, 2, size);
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(px, py + size - 2, size, 2);
    ctx.fillRect(px + size - 2, py, 2, size);

    if (gameOver && mine) {
      drawMine(ctx, px, py, size);
    } else if (st.flagged) {
      drawFlag(ctx, px, py, size);
    }
  }

  function drawMine(ctx, px, py, size) {
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size / 2, size * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px + size / 2 - size * 0.08, py + size / 2 - size * 0.08, size * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFlag(ctx, px, py, size) {
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.beginPath();
    ctx.moveTo(px + size * 0.32, py + size * 0.78);
    ctx.lineTo(px + size * 0.32, py + size * 0.2);
    ctx.stroke();

    ctx.fillStyle = '#d32f2f';
    ctx.beginPath();
    ctx.moveTo(px + size * 0.32, py + size * 0.2);
    ctx.lineTo(px + size * 0.32, py + size * 0.5);
    ctx.lineTo(px + size * 0.68, py + size * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  function drawRegionBoundary(ctx, viewX, viewY, cellSize, offsetPxX = 0, offsetPxY = 0) {
    const r = Grid.REGION;
    const px1 = (r.minX - viewX) * cellSize + offsetPxX;
    const py1 = (r.minY - viewY) * cellSize + offsetPxY;
    const px2 = (r.maxX + 1 - viewX) * cellSize + offsetPxX;
    const py2 = (r.maxY + 1 - viewY) * cellSize + offsetPxY;

    ctx.save();
    ctx.strokeStyle = '#ffb300';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(px1, py1, px2 - px1, py2 - py1);
    ctx.restore();
  }

  return { draw };
})();
