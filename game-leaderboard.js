'use strict';

let game = null;
let ended = false;
let finished = null;
let paused = false;
let savingScore = false;
const gameElement = selector => document.querySelector(selector);

function gameStatus(message) {
  const output = gameElement('#game-status');
  output.classList.remove('sr-only');
  output.classList.add('community-status');
  output.textContent = message;
}

async function saveFinished() {
  if (!finished || savingScore) return;
  const result = finished;
  const output = gameElement('#result-status');
  const button = gameElement('#save-score');
  savingScore = true;
  button.disabled = true;
  output.textContent = 'Saving score…';
  let saved = false;
  try {
    await window.TuekAPI('/api/runs', { method: 'POST', body: result });
    saved = true;
    if (finished !== result) return;
    output.textContent = 'Score saved to the leaderboard.';
    button.hidden = true;
    try {
      const stats = await window.TuekAPI('/api/runs');
      gameElement('.scoreboard p').textContent = 'High score: ' + stats.best;
    } catch {
      output.textContent = 'Score saved. High score could not refresh; reload to try again.';
    }
  } catch (error) {
    if (finished !== result) return;
    output.textContent = error.message;
    if (error.status === 401) {
      const link = document.createElement('a');
      link.href = 'sign-in.html';
      link.textContent = ' Sign in';
      output.append(link);
    }
  } finally {
    if (finished === result) {
      savingScore = false;
      if (!saved) button.disabled = false;
    }
  }
}

function startGame() {
  const host = gameElement('#game-host');
  if (!host) return;
  if (!window.TuekCreateGame) {
    gameStatus('Game files are missing. Run npm run build, then reload this page.');
    return;
  }
  game?.destroy(true);
  ended = false;
  finished = null;
  paused = false;
  savingScore = false;
  gameElement('#game-result')?.remove();
  const pause = gameElement('#pause-preview');
  pause.textContent = 'Ⅱ Pause';
  pause.setAttribute('aria-pressed', 'false');
  game = window.TuekCreateGame(host, (points, floors) => {
    gameElement('.scoreboard strong').textContent = String(points).padStart(3, '0');
    gameElement('.floor-count').textContent = `${floors} FLOORS`;
  }, result => {
    ended = true;
    finished = { ...result, id: crypto.randomUUID() };
    const overlay = document.createElement('div');
    overlay.id = 'game-result';
    overlay.innerHTML = '<h2>One more try?</h2><strong></strong><p id="result-status" role="status"></p><div><button id="play-again" type="button">Play again</button><button id="save-score" type="button">Save score</button><a href="leaderboard.html">Leaderboard →</a></div>';
    overlay.querySelector('strong').textContent = `${result.score} points · ${result.floors} floors`;
    gameElement('.play-area').append(overlay);
    gameElement('#play-again').addEventListener('click', startGame);
    gameElement('#save-score').addEventListener('click', () => void saveFinished());
    void saveFinished();
  });
}

gameElement('#pause-preview')?.addEventListener('click', () => {
  if (!game || ended) return;
  paused = !paused;
  game.scene.scenes.forEach(scene => paused ? scene.scene.pause() : scene.scene.resume());
  gameElement('#pause-preview').textContent = paused ? '▷ Resume' : 'Ⅱ Pause';
  gameElement('#pause-preview').setAttribute('aria-pressed', String(paused));
});

function syncGameKeyboard() {
  if (game?.input.keyboard) game.input.keyboard.enabled = !document.activeElement.matches('input, textarea, button, a, [contenteditable="true"]');
}

document.addEventListener('focusin', syncGameKeyboard);
document.addEventListener('focusout', () => queueMicrotask(syncGameKeyboard));

async function initGame() {
  if (!gameElement('#game-host')) return;
  startGame();
  const user = await window.TuekAccount;
  if (!user) {
    gameElement('.scoreboard p').textContent = 'Sign in to save scores';
    if (window.TuekAccountError) gameStatus(window.TuekAccountError);
    return;
  }
  try {
    const stats = await window.TuekAPI('/api/runs');
    gameElement('.scoreboard p').textContent = 'High score: ' + stats.best;
  } catch (error) {
    gameStatus(error.message);
  }
}

void initGame();
