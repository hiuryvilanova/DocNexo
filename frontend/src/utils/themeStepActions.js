/** Ações diretas para passos pendentes do progresso por tema. */

export const THEME_STEP_ACTIONS = {
  upload: { path: "/documents", workspaceTab: null, scrollId: "doc-import-section" },
  documents: { path: "/documents", workspaceTab: "passos" },
  normas: { path: "/documents", workspaceTab: "normas" },
  edital: { path: "/documents", workspaceTab: "edital" },
  gaps: { path: "/gaps", withFilename: true },
  spreadsheets: { path: "/spreadsheets", withFilename: true },
};

export function resolveThemeStepNavigation(step, filename, navigate) {
  if (!step?.action || step.done) return null;
  const cfg = THEME_STEP_ACTIONS[step.action];
  if (!cfg || !navigate) return null;

  return () => {
    const state = { workspaceTab: cfg.workspaceTab || undefined };
    if (cfg.withFilename && filename) {
      state.filename = filename;
      state.preselect = filename;
    }
    navigate(cfg.path, { state });
    if (cfg.scrollId) {
      requestAnimationFrame(() => {
        document.getElementById(cfg.scrollId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else if (cfg.workspaceTab) {
      requestAnimationFrame(() => {
        document.getElementById("project-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };
}
