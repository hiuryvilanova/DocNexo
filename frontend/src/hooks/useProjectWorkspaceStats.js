import { useEffect, useState } from "react";
import {
  fetchEditalComplianceSummary,
  fetchTextStandardsSummary,
  fetchThemeProgress,
} from "../utils/api";

/**
 * Carrega estatísticas do workspace em paralelo (edital, normas, temas).
 */
export function useProjectWorkspaceStats(documentsLength, refreshKey = 0) {
  const [state, setState] = useState({
    edital: null,
    standards: null,
    themes: null,
    loading: false,
  });

  useEffect(() => {
    if (!documentsLength) {
      setState({ edital: null, standards: null, themes: null, loading: false });
      return;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    Promise.all([
      fetchEditalComplianceSummary().catch(() => null),
      fetchTextStandardsSummary().catch(() => null),
      fetchThemeProgress().catch(() => null),
    ]).then(([edital, standards, themes]) => {
      if (!cancelled) {
        setState({ edital, standards, themes, loading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [documentsLength, refreshKey]);

  return state;
}

/** Passo ativo do PageGuide (0–3) conforme o estado do projeto. */
export function computeGuideActiveStep(documentsLength, edital, standards) {
  if (!documentsLength) return 0;
  if (!edital?.has_exigencia) return 0;

  const needsCompliance =
    (edital.needs_edital_count ?? 0) > 0 ||
    (edital.needs_verification_count ?? 0) > 0 ||
    (edital.documents_with_issues ?? 0) > 0;
  if (needsCompliance) return 1;

  const needsNormas =
    (standards?.needs_type_standard_apply ?? 0) > 0 ||
    (standards?.pending_conformity ?? 0) > 0;
  if (needsNormas) return 3;

  return 2;
}

export function editalConformityDone(edital) {
  if (!edital?.has_exigencia) return false;
  return (
    (edital.needs_edital_count ?? 0) === 0 &&
    (edital.needs_verification_count ?? 0) === 0 &&
    (edital.documents_with_issues ?? 0) === 0
  );
}

export function incompleteThemeCount(themesData) {
  const themes = themesData?.themes || [];
  return themes.filter((t) => (t.progress_pct ?? 0) < 100).length;
}
