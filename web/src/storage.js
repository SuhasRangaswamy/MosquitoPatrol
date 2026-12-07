import { STORAGE_KEY } from './config.js';

export function loadHighScore() {
  try {
    const v = parseInt(localStorage.getItem(STORAGE_KEY), 10);
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0; // storage blocked
  }
}

export function saveHighScore(score) {
  try {
    localStorage.setItem(STORAGE_KEY, String(score));
  } catch {
    // storage blocked: the game still runs
  }
}
