"""Detecta trechos do documento que precisam de revisão (contradições, lacunas, evidência fraca)."""

from __future__ import annotations

import re


def _norm(s: str) -> str:
    return (s or "").lower()


def _has(text: str, phrase: str) -> bool:
    return phrase.lower() in _norm(text)


def _add(mark_list: list, seen: set, text: str, phrase: str, reason: str, severity: str, mark_type: str):
    if not phrase or len(phrase.strip()) < 4:
        return
    key = phrase.lower().strip()
    if key in seen:
        return
    if _has(text, phrase):
        seen.add(key)
        mark_list.append({
            "text": phrase,
            "reason": reason,
            "severity": severity,
            "type": mark_type,
        })


def _extract_quoted_phrases(audit: str) -> list[str]:
    phrases = []
    for m in re.finditer(r"[\"“]([^\"”]{10,140})[\"”]", audit or ""):
        phrases.append(m.group(1).strip())
    for m in re.finditer(r"\*\*([^*]{10,80})\*\*", audit or ""):
        t = m.group(1).strip()
        if " " in t and not t.startswith("Status"):
            phrases.append(t)
    return phrases


def build_revision_marks(
    doc_text: str,
    audit: str | None = None,
    gaps: list | None = None,
    precision: dict | None = None,
) -> list[dict]:
    """Retorna trechos literais encontrados no texto com motivo da revisão."""
    if not doc_text or not doc_text.strip():
        return []

    text = doc_text
    tl = _norm(text)
    marks: list[dict] = []
    seen: set[str] = set()

    # --- Contradições conhecidas (demo + heurísticas) ---
    if _has(text, "15 dias") and _has(text, "45 dias"):
        _add(
            marks, seen, text,
            "15 dias",
            "Prazo divergente: o texto cita 15 dias, mas o cronograma indica 45 dias.",
            "alta", "contradiction",
        )
    elif _has(text, "15 dias"):
        _add(
            marks, seen, text,
            "15 dias",
            "Verifique se este prazo está alinhado ao cronograma geral do projeto.",
            "media", "contradiction",
        )

    if _has(text, "frota própria") and ("sinapi" in tl or "locação" in tl or "locacao" in tl):
        _add(
            marks, seen, text,
            "frota própria",
            "Contradição orçamentária: frota própria vs locação complementar (Sinapi).",
            "alta", "contradiction",
        )
    elif _has(text, "frota própria"):
        _add(
            marks, seen, text,
            "frota própria",
            "Esclareça se há locação complementar de equipamentos no orçamento.",
            "media", "contradiction",
        )

    # --- Evidência fraca / promessas vagas ---
    weak_phrases = [
        ("inspeções visuais quinzenais", "Monitoramento geotécnico apenas visual — falta instrumentação ativa.", "media", "evidence"),
        ("inspecoes visuais quinzenais", "Monitoramento geotécnico apenas visual — falta instrumentação ativa.", "media", "evidence"),
        ("será feito o monitoramento", "Promessa de monitoramento sem metodologia, periodicidade ou equipamentos.", "media", "evidence"),
        ("sera feito o monitoramento", "Promessa de monitoramento sem metodologia, periodicidade ou equipamentos.", "media", "evidence"),
        ("conforme as normas da ABNT", "Referência genérica à ABNT sem norma específica (ex.: NBR 10.151).", "media", "evidence"),
        ("combate a incêndios de pequenas proporções", "Plano de emergência simplificado — revisar protocolo de descarrilamento.", "alta", "evidence"),
        ("combate a incendios de pequenas proporcoes", "Plano de emergência simplificado — revisar protocolo de descarrilamento.", "alta", "evidence"),
        ("gramíneas hidrossemeadas", "Controle erosivo simplificado — pode não atender exigências do edital.", "media", "evidence"),
        ("gramineas hidrossemeadas", "Controle erosivo simplificado — pode não atender exigências do edital.", "media", "evidence"),
        ("plantio de gramíneas", "Metodologia de controle erosivo possivelmente insuficiente para o edital.", "media", "evidence"),
    ]
    for phrase, reason, sev, mtype in weak_phrases:
        _add(marks, seen, text, phrase, reason, sev, mtype)

    # --- Achados de alta precisão com evidência literal ---
    if precision:
        for f in precision.get("findings") or []:
            sev = f.get("severity", "media")
            if sev == "média":
                sev = "media"
            mtype = "contradiction" if f.get("category") == "contradiction" else (
                "gap" if f.get("category") == "gap" else "evidence"
            )
            reason = f.get("description") or f.get("title", "Revisar trecho.")
            for ev in f.get("evidence") or []:
                snippet = ev.strip()
                if len(snippet) < 12:
                    continue
                use = snippet if len(snippet) <= 90 else snippet[:90]
                _add(marks, seen, text, use, reason, sev, mtype)

    # --- Lacunas: trechos relacionados a módulos incompletos ---
    for gap in gaps or []:
        status = (gap.get("status") or "").lower()
        if status not in ("ausente", "incompleto"):
            continue
        sev = "alta" if str(gap.get("severidade", "")).lower() == "alta" else "media"
        modulo = gap.get("modulo") or "Módulo"
        desc = gap.get("descricao") or "Revisar este trecho."
        gap_phrases = [
            ("descarrilamento", "PAE / emergência ferroviária"),
            ("ruído", "Monitoramento acústico"),
            ("ruido", "Monitoramento acústico"),
            ("monitoramento de ruído", "Monitoramento acústico"),
            ("monitoramento de ruido", "Monitoramento acústico"),
            ("prontidão", "Plano de atendimento e emergência"),
            ("prontidao", "Plano de atendimento e emergência"),
            ("cronograma", "Cronograma e prazos"),
            ("matriz", "Matriz de riscos"),
            ("relatório", "Periodicidade de relatórios"),
            ("relatorio", "Periodicidade de relatórios"),
        ]
        for kw, label in gap_phrases:
            if kw in _norm(modulo) or kw in _norm(desc):
                for sentence in re.split(r"(?<=[.!?])\s+", text):
                    if kw in _norm(sentence) and len(sentence.strip()) > 20:
                        snippet = sentence.strip()[:120]
                        _add(
                            marks, seen, text,
                            snippet if len(snippet) <= 80 else snippet[:80],
                            f"{modulo}: {desc}",
                            sev, "gap",
                        )
                        break

    # --- Citações do relatório de auditoria presentes no texto ---
    if audit:
        for phrase in _extract_quoted_phrases(audit):
            _add(marks, seen, text, phrase, "Trecho citado na auditoria como problema.", "media", "audit")

        if "divergência de prazos" in _norm(audit) or "divergencia de prazos" in _norm(audit):
            _add(marks, seen, text, "supressão de vegetação", "Auditoria apontou divergência de prazos neste tema.", "alta", "audit")
            _add(marks, seen, text, "supressao de vegetacao", "Auditoria apontou divergência de prazos neste tema.", "alta", "audit")

    # Ordenar: alta primeiro, depois por tamanho do trecho (mais específico)
    severity_order = {"alta": 0, "media": 1, "média": 1, "baixa": 2}
    marks.sort(key=lambda m: (severity_order.get(m["severity"], 9), -len(m["text"])))
    return marks[:25]
