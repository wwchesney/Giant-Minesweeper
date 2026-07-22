// timer.js — elapsed-time tracking, starts on first reveal
const Timer = (() => {
  let startTime = null;
  let elapsed = 0;
  let running = false;
  let intervalId = null;
  let onTick = null;

  function start() {
    if (running) return;
    running = true;
    startTime = Date.now() - elapsed;
    intervalId = setInterval(() => {
      elapsed = Date.now() - startTime;
      if (onTick) onTick(elapsed);
    }, 250);
  }

  function stop() {
    running = false;
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
  }

  function reset() {
    stop();
    elapsed = 0;
    startTime = null;
  }

  function getElapsed() {
    return elapsed;
  }

  function isRunning() {
    return running;
  }

  function formatTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function setOnTick(fn) {
    onTick = fn;
  }

  return { start, stop, reset, getElapsed, isRunning, formatTime, setOnTick };
})();
