import { formatDuration } from "./formatDuration";

const PREFS_KEY = "docnexo_task_notify_prefs";

let toastHandler = null;
let audioCtx = null;

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return { sound: true, browser: true, toast: true };
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function getTaskNotifyPrefs() {
  return loadPrefs();
}

export function setTaskNotifyPrefs(partial) {
  const next = { ...loadPrefs(), ...partial };
  savePrefs(next);
  return next;
}

export function registerTaskToast(handler) {
  toastHandler = handler;
}

function getAudioContext() {
  if (!audioCtx && typeof window !== "undefined") {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

/** Som curto de conclusão (dois tons ascendentes). */
export function playTaskCompleteSound(error = false) {
  if (!loadPrefs().sound) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();

    const now = ctx.currentTime;
    const freqs = error ? [392, 311.13] : [523.25, 659.25, 783.99];

    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      const t0 = now + i * 0.1;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.18, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  } catch {
    /* áudio indisponível */
  }
}

export async function ensureNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

function showBrowserNotification(title, body) {
  if (!loadPrefs().browser) return;
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/favicon.ico",
      tag: "docnexo-task-complete",
      silent: true,
    });
    setTimeout(() => n.close(), 6000);
  } catch {
    /* notificação bloqueada */
  }
}

/**
 * Dispara som, notificação do sistema e toast ao concluir tarefa.
 * @param {{ title?: string, message?: string, elapsedMs?: number, error?: boolean, toast?: boolean }} opts
 */
export function notifyTaskComplete(opts = {}) {
  const {
    title = "Tarefa concluída",
    message,
    elapsedMs,
    error = false,
    toast = loadPrefs().toast,
  } = opts;

  const durationText = elapsedMs != null ? formatDuration(elapsedMs) : null;
  const body =
    message ||
    (durationText
      ? `Finalizada em ${durationText}.`
      : "A operação foi concluída com sucesso.");

  playTaskCompleteSound(error);
  showBrowserNotification(title, body);

  if (toast && toastHandler) {
    toastHandler(
      durationText ? `${title} — ${durationText}` : title,
      error ? "error" : "success"
    );
  }
}
