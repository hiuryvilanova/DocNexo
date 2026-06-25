import { useState, useRef, useCallback, useEffect } from "react";
import { notifyTaskComplete } from "../utils/taskCompleteNotify";

/**
 * Controla loading com ETA aproximado e tempo real decorrido ao finalizar.
 * Ao concluir, dispara som + notificação do sistema (e toast opcional).
 */
export function useTimedOperation(estimatedMs = 8000, options = {}) {
  const {
    taskName = "Tarefa",
    notifyOnComplete = true,
    minDurationForNotify = 600,
  } = options;

  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(null);
  const [tick, setTick] = useState(0);
  const startRef = useRef(null);

  useEffect(() => {
    if (!loading) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, [loading]);

  const start = useCallback(() => {
    startRef.current = Date.now();
    setElapsedMs(null);
    setLoading(true);
    setTick(0);
  }, []);

  const finish = useCallback(
    (finishOptions = {}) => {
      const started = startRef.current ?? Date.now();
      const elapsed = Date.now() - started;
      setElapsedMs(elapsed);
      setLoading(false);
      startRef.current = null;

      const shouldNotify =
        finishOptions.notify !== false &&
        notifyOnComplete &&
        elapsed >= minDurationForNotify;

      if (shouldNotify) {
        const isError = Boolean(finishOptions.error);
        notifyTaskComplete({
          title: finishOptions.title || (isError ? `${taskName} — erro` : `${taskName} concluída`),
          message: finishOptions.message,
          elapsedMs: elapsed,
          error: isError,
          toast: finishOptions.toast !== false && !finishOptions.silentToast,
        });
      }

      return elapsed;
    },
    [taskName, notifyOnComplete, minDurationForNotify]
  );

  const clearElapsed = useCallback(() => setElapsedMs(null), []);

  const run = useCallback(
    async (fn, finishOptions) => {
      start();
      try {
        return await fn();
      } finally {
        finish(finishOptions);
      }
    },
    [start, finish]
  );

  const elapsedSoFar = loading && startRef.current ? Date.now() - startRef.current : 0;
  void tick;

  const remainingMs = Math.max(0, estimatedMs - elapsedSoFar);
  const progress = loading
    ? Math.min(99, Math.round((elapsedSoFar / estimatedMs) * 100))
    : elapsedMs != null
      ? 100
      : 0;

  return {
    loading,
    elapsedMs,
    elapsedSoFar,
    remainingMs,
    progress,
    start,
    finish,
    run,
    clearElapsed,
    setLoading,
  };
}
