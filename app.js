const SIZE = 16;
const state = { pattern: Array.from({ length: SIZE }, () => Array(SIZE).fill(false)), step: 0, baseMidi: 60, tempo: 120, instrument: "piano", audioEnabled: false };
const grid = document.querySelector("#grid");
const pitchValue = document.querySelector("#pitch-value");
const tempoValue = document.querySelector("#tempo-value");
const cells = [];
const playhead = document.querySelector("#playhead");
let audioContext, dragMode = null, activePointer = null, paintedCells = new Set();
let cursorTravel = 0, previousFrameTime = 0, lastTriggeredStep = 0, animationFrameId = null;
let viewMode = "flat";
let appIsActive = document.visibilityState === "visible" && document.hasFocus();

function midiName(midi) { const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]; return `${names[midi % 12]}${Math.floor(midi / 12) - 1}`; }
function frequency(midi) { return 440 * 2 ** ((midi - 69) / 12); }
function stepDuration() { return 60000 / state.tempo / 4; }
function renderControls() { pitchValue.textContent = midiName(state.baseMidi); tempoValue.textContent = state.tempo; }
function renderCursor() {
  const position = (.5 + cursorTravel) % SIZE;
  if (viewMode === "cylinder") {
    playhead.style.left = "50%";
    grid.style.setProperty("--cylinder-turn", `${-(cursorTravel % SIZE) * 360 / SIZE}deg`);
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const offset = ((col - (cursorTravel % SIZE) + SIZE * 1.5) % SIZE) - SIZE / 2;
        cells[row][col].classList.toggle("cylinder-hidden", Math.abs(offset) >= SIZE / 4);
      }
    }
  } else {
    playhead.style.left = `${position * 100 / SIZE}%`;
    for (const row of cells) for (const cell of row) cell.classList.remove("cylinder-hidden");
  }
}
function createGrid() {
  for (let row = 0; row < SIZE; row++) {
    cells[row] = [];
    for (let col = 0; col < SIZE; col++) {
      const cell = document.createElement("button");
      cell.className = "cell"; cell.type = "button";
      cell.dataset.row = row; cell.dataset.col = col;
      cell.style.setProperty("--cylinder-top", `${(row + .5) * 100 / SIZE}%`);
      cell.style.setProperty("--cylinder-angle", `${col * 360 / SIZE}deg`);
      cell.setAttribute("role", "gridcell"); cell.setAttribute("aria-label", `高さ ${SIZE - row}、ステップ ${col + 1}`); cell.setAttribute("aria-pressed", "false");
      cell.addEventListener("pointerdown", event => beginPaint(event, row, col));
      grid.append(cell); cells[row][col] = cell;
    }
  }
}
function setView(mode) {
  viewMode = mode;
  grid.classList.toggle("cylinder", mode === "cylinder");
  document.querySelectorAll("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === mode)));
  renderCursor();
}
function setCell(row, col, value) {
  if (state.pattern[row][col] === value) return;
  state.pattern[row][col] = value;
  const cell = cells[row][col]; cell.classList.toggle("on", value); cell.setAttribute("aria-pressed", String(value));
}
function beginPaint(event, row, col) {
  event.preventDefault(); enableAudio();
  activePointer = event.pointerId; dragMode = !state.pattern[row][col]; paintedCells = new Set();
  grid.setPointerCapture?.(event.pointerId); paintCell(row, col);
}
function paintCell(row, col) {
  const key = `${row}:${col}`;
  if (dragMode === null || paintedCells.has(key)) return;
  paintedCells.add(key); setCell(row, col, dragMode);
}
function continuePaint(event) {
  if (event.pointerId !== activePointer || dragMode === null) return;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  const cell = target?.closest?.(".cell");
  if (cell && grid.contains(cell)) paintCell(Number(cell.dataset.row), Number(cell.dataset.col));
}
function endPaint(event) {
  if (event.pointerId !== activePointer) return;
  dragMode = null; activePointer = null; paintedCells.clear();
}
function enableAudio() {
  if (!audioContext) { const AudioEngine = window.AudioContext || window.webkitAudioContext; audioContext = new AudioEngine(); }
  audioContext.resume();
  state.audioEnabled = true;
}
function playVoice(midi) {
  if (!state.audioEnabled) return;
  const when = audioContext.currentTime;
  const osc = audioContext.createOscillator(), gain = audioContext.createGain(), freq = frequency(midi);
  let duration = .34;
  if (state.instrument === "piano") { osc.type = "triangle"; osc.frequency.setValueAtTime(freq, when); gain.gain.setValueAtTime(.0001, when); gain.gain.exponentialRampToValueAtTime(.18, when + .009); gain.gain.exponentialRampToValueAtTime(.0001, when + duration); }
  if (state.instrument === "guitar") { osc.type = "sawtooth"; osc.frequency.setValueAtTime(freq, when); gain.gain.setValueAtTime(.0001, when); gain.gain.exponentialRampToValueAtTime(.075, when + .005); gain.gain.exponentialRampToValueAtTime(.0001, when + .24); duration = .25; }
  if (state.instrument === "marimba") { osc.type = "sine"; osc.frequency.setValueAtTime(freq, when); gain.gain.setValueAtTime(.0001, when); gain.gain.exponentialRampToValueAtTime(.26, when + .003); gain.gain.exponentialRampToValueAtTime(.0001, when + .17); duration = .18; }
  osc.connect(gain).connect(audioContext.destination); osc.start(when); osc.stop(when + duration + .03);
}
function triggerColumn(column) { for (let row = 0; row < SIZE; row++) if (state.pattern[row][column]) playVoice(state.baseMidi + SIZE - 1 - row); }
function addDot() {
  enableAudio();
  const emptyCells = [];
  for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) if (!state.pattern[row][col]) emptyCells.push({ row, col });
  if (!emptyCells.length) return;
  const { row, col } = emptyCells[Math.floor(Math.random() * emptyCells.length)];
  setCell(row, col, true);
}
function removeDot() {
  const dots = [];
  for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) if (state.pattern[row][col]) dots.push({ row, col });
  if (!dots.length) return;
  const { row, col } = dots[Math.floor(Math.random() * dots.length)];
  setCell(row, col, false);
}
function moveDots(count) {
  const dots = [];
  for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) if (state.pattern[row][col]) dots.push({ row, col });
  if (!dots.length) return;
  const selected = [];
  while (dots.length && selected.length < count) selected.push(dots.splice(Math.floor(Math.random() * dots.length), 1)[0]);
  const occupied = new Set(state.pattern.flatMap((row, rowIndex) => row.map((on, colIndex) => on ? `${rowIndex}:${colIndex}` : null).filter(Boolean)));
  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const proposals = selected.map(dot => {
    const targets = directions.map(([rowChange, colChange]) => ({ row: dot.row + rowChange, col: dot.col + colChange })).filter(target => target.row >= 0 && target.row < SIZE && target.col >= 0 && target.col < SIZE && !occupied.has(`${target.row}:${target.col}`));
    return { from: dot, to: targets.length ? targets[Math.floor(Math.random() * targets.length)] : null };
  });
  const destinationCounts = new Map();
  proposals.forEach(({ to }) => { if (to) { const key = `${to.row}:${to.col}`; destinationCounts.set(key, (destinationCounts.get(key) || 0) + 1); } });
  proposals.forEach(({ from, to }) => {
    if (!to || destinationCounts.get(`${to.row}:${to.col}`) !== 1) return;
    setCell(from.row, from.col, false);
    setCell(to.row, to.col, true);
  });
}
function animateCursor(now) {
  animationFrameId = null;
  if (!appIsActive) return;
  if (!previousFrameTime) previousFrameTime = now;
  const elapsed = now - previousFrameTime;
  previousFrameTime = now;
  cursorTravel += elapsed / stepDuration();
  const wholeSteps = Math.floor(cursorTravel);
  if (wholeSteps > lastTriggeredStep) {
    for (let step = lastTriggeredStep + 1; step <= wholeSteps; step++) {
      triggerColumn(step % SIZE);
    }
    lastTriggeredStep = wholeSteps;
  }
  state.step = wholeSteps % SIZE;
  renderCursor();
  animationFrameId = requestAnimationFrame(animateCursor);
}
function startAnimation() {
  if (!appIsActive || animationFrameId !== null) return;
  previousFrameTime = 0;
  animationFrameId = requestAnimationFrame(animateCursor);
}
function stopAnimation() {
  if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
  animationFrameId = null;
  previousFrameTime = 0;
}
function updateAppActivity() {
  appIsActive = document.visibilityState === "visible" && document.hasFocus();
  if (appIsActive) {
    if (state.audioEnabled) audioContext?.resume();
    startAnimation();
  } else {
    audioContext?.suspend();
    stopAnimation();
  }
}

document.querySelector("#pitch-down").addEventListener("click", () => { state.baseMidi--; renderControls(); });
document.querySelector("#pitch-up").addEventListener("click", () => { state.baseMidi++; renderControls(); });
document.querySelector("#tempo-down").addEventListener("click", () => { state.tempo = Math.max(40, state.tempo - 10); renderControls(); });
document.querySelector("#tempo-up").addEventListener("click", () => { state.tempo = Math.min(280, state.tempo + 10); renderControls(); });
document.querySelector("#instrument").addEventListener("change", event => { state.instrument = event.target.value; });
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
document.querySelector("#add-dot").addEventListener("click", addDot);
document.querySelector("#remove-dot").addEventListener("click", removeDot);
document.querySelectorAll("[data-move-count]").forEach(button => button.addEventListener("click", () => moveDots(Number(button.dataset.moveCount))));
grid.addEventListener("pointermove", continuePaint); grid.addEventListener("pointerup", endPaint); grid.addEventListener("pointercancel", endPaint);
document.addEventListener("visibilitychange", updateAppActivity);
window.addEventListener("blur", updateAppActivity);
window.addEventListener("focus", updateAppActivity);
createGrid(); renderControls(); renderCursor(); startAnimation();
