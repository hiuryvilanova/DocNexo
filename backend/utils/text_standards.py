"""Catálogo de normas e padrões de texto (ABNT, licitação, ambiental)."""

from __future__ import annotations

import re
from typing import Any

TEXT_STANDARDS: dict[str, dict[str, Any]] = {
    "auto": {
        "id": "auto",
        "label": "Automático (por perfil)",
        "short_label": "Auto",
        "category": "Sistema",
        "description": "O DocNexo sugere a norma mais adequada conforme o tipo do documento.",
    },
    "none": {
        "id": "none",
        "label": "Sem norma definida",
        "short_label": "—",
        "category": "Sistema",
        "description": "Nenhuma norma de formatação aplicada.",
    },
    "abnt_14724": {
        "id": "abnt_14724",
        "label": "ABNT NBR 14724",
        "short_label": "ABNT 14724",
        "category": "ABNT",
        "description": "Estrutura de relatórios técnicos e trabalhos acadêmicos.",
        "requirements": [
            "Elementos pré-textuais (capa, folha de rosto, sumário quando aplicável)",
            "Seções numeradas progressivamente (1, 1.1, 1.1.1)",
            "Introdução, desenvolvimento e conclusão ou equivalentes",
            "Referências bibliográficas ao final",
        ],
        "keywords": ["sumário", "introdução", "conclusão", "referências", "bibliografia"],
    },
    "abnt_6024": {
        "id": "abnt_6024",
        "label": "ABNT NBR 6024",
        "short_label": "ABNT 6024",
        "category": "ABNT",
        "description": "Numeração progressiva das seções.",
        "requirements": [
            "Numeração arábica até o quinto nível (1, 1.1, 1.1.1…)",
            "Títulos de seções sem ponto final",
            "Hierarquia visual coerente entre capítulos",
        ],
        "keywords": [],
    },
    "abnt_10520": {
        "id": "abnt_10520",
        "label": "ABNT NBR 10520",
        "short_label": "ABNT 10520",
        "category": "ABNT",
        "description": "Citações e referências em documentos técnicos.",
        "requirements": [
            "Citações diretas e indiretas identificadas",
            "Lista de referências com autores, título e ano",
            "Menção a normas e legislação de forma rastreável",
        ],
        "keywords": ["referências", "bibliografia", "citação", "conforme", "nbr"],
    },
    "abnt_nbr_10151": {
        "id": "abnt_nbr_10151",
        "label": "ABNT NBR 10.151",
        "short_label": "NBR 10.151",
        "category": "ABNT",
        "description": "Avaliação de ruído em comunidades — monitoramento acústico.",
        "requirements": [
            "Metodologia de medição de ruído",
            "Pontos de monitoramento georreferenciados",
            "Frequência periódica de medições e equipamentos calibrados",
        ],
        "keywords": ["ruído", "ruido", "acústic", "decibel", "nbr 10.151", "10.151"],
    },
    "licitacao_in": {
        "id": "licitacao_in",
        "label": "Licitação / Termo de Referência",
        "short_label": "Licitação",
        "category": "Público",
        "description": "Estrutura de edital e termo de referência (Lei 14.133 e IN SEGES).",
        "requirements": [
            "Objeto, justificativa e escopo bem delimitados",
            "Critérios de julgamento e especificações mensuráveis",
            "Prazos, obrigações e documentação exigida do proponente",
        ],
        "keywords": ["edital", "termo de referência", "licitação", "objeto", "julgamento"],
    },
    "pae_conama": {
        "id": "pae_conama",
        "label": "PAE / CONAMA 398",
        "short_label": "PAE",
        "category": "Ambiental",
        "description": "Plano de Atendimento a Emergências — estrutura regulatória.",
        "requirements": [
            "Cenários de emergência e acionamento",
            "Equipe, recursos e comunicação",
            "Integração com órgãos externos e rotas de fuga",
        ],
        "keywords": ["emergência", "emergencia", "pae", "pgr", "descarrilamento", "contingência"],
    },
    "prad_ibama": {
        "id": "prad_ibama",
        "label": "PRAD / Recuperação ambiental",
        "short_label": "PRAD",
        "category": "Ambiental",
        "description": "Plano de Recuperação de Áreas Degradadas.",
        "requirements": [
            "Diagnóstico da área e metas de recuperação",
            "Cronograma e responsável técnico habilitado",
            "Indicadores de monitoramento pós-intervenção",
        ],
        "keywords": ["prad", "recuperação", "recuperacao", "vegetação", "reflorestamento"],
    },
    "eia_rima_conama": {
        "id": "eia_rima_conama",
        "label": "EIA / RIMA — Licenciamento ambiental",
        "short_label": "EIA/RIMA",
        "category": "Ambiental",
        "description": (
            "Estudo e Relatório de Impacto Ambiental integrantes do processo de licenciamento "
            "para obras ou empreendimentos com potencial de significativa degradação ambiental "
            "(CONAMA 01/86 e normas correlatas)."
        ),
        "requirements": [
            "Caracterização do empreendimento e alternativas avaliadas",
            "Diagnóstico ambiental: meio físico, biótico e socioeconômico",
            "Identificação e avaliação dos impactos ambientais",
            "Medidas mitigadoras, compensatórias e de controle",
            "Programa de monitoramento ambiental e condicionantes",
            "RIMA com sumário executivo em linguagem acessível ao público",
            "Equipe multidisciplinar e referências metodológicas",
        ],
        "keywords": [
            "estudo de impacto ambiental",
            "relatório de impacto ambiental",
            "eia",
            "rima",
            "licenciamento ambiental",
            "meio biótico",
            "meio físico",
            "meio socioeconômico",
            "impacto ambiental",
            "medidas mitigadoras",
            "monitoramento ambiental",
            "sumário executivo",
            "conama",
            "significativa degradação",
        ],
    },
    "redacao_tecnica": {
        "id": "redacao_tecnica",
        "label": "Redação técnica oficial",
        "short_label": "Redação",
        "category": "Público",
        "description": "Clareza, objetividade e impessoalidade em documentos técnicos.",
        "requirements": [
            "Linguagem impessoal e termos definidos",
            "Frases objetivas sem ambiguidade",
            "Metodologia e compromissos com evidência no texto",
        ],
        "keywords": ["metodologia", "objetivo", "será", "deverá"],
    },
}

PROFILE_SUGGESTED_STANDARD = {
    "edital": "licitacao_in",
    "termo_referencia": "licitacao_in",
    "proposta": "abnt_14724",
    "planilha": "none",
    "plano": "pae_conama",
    "licenciamento": "eia_rima_conama",
    "texto": "redacao_tecnica",
}

TEXT_MODEL_STANDARDS: dict[str, str] = {
    "termo_referencia": "licitacao_in",
    "edital_licitacao": "licitacao_in",
    "proposta_tecnica": "abnt_14724",
    "proposta_comercial": "licitacao_in",
    "relatorio_tecnico": "abnt_14724",
    "monografia_tcc": "abnt_14724",
    "artigo_cientifico": "abnt_10520",
    "eia_estudo": "eia_rima_conama",
    "rima_relatorio": "eia_rima_conama",
    "eia_rima": "eia_rima_conama",
    "licenciamento_ambiental": "eia_rima_conama",
    "pae_plano_emergencia": "pae_conama",
    "prad_recuperacao": "prad_ibama",
    "pca_ambiental": "redacao_tecnica",
    "monitoramento_acustico": "abnt_nbr_10151",
    "memorial_descritivo": "redacao_tecnica",
    "especificacao_tecnica": "redacao_tecnica",
    "parecer_tecnico": "redacao_tecnica",
}

SECTOR_STANDARDS: dict[str, str] = {
    "uhe": "eia_rima_conama",
    "pch": "eia_rima_conama",
    "ufv": "eia_rima_conama",
    "termoeletrica": "eia_rima_conama",
    "lt_se": "eia_rima_conama",
    "ferrovia": "eia_rima_conama",
    "rodovia": "eia_rima_conama",
    "porto": "eia_rima_conama",
    "ponte": "eia_rima_conama",
    "aeroporto": "abnt_nbr_10151",
    "componente_indigena": "eia_rima_conama",
}


def suggest_text_standard_for_document(
    profile: str,
    text_models: dict | None = None,
    enterprise_sectors: dict | None = None,
) -> str:
    if text_models and text_models.get("primary"):
        model_id = text_models["primary"]["id"]
        if model_id in TEXT_MODEL_STANDARDS:
            return TEXT_MODEL_STANDARDS[model_id]
        related = text_models["primary"].get("related_standard")
        if related and related in TEXT_STANDARDS:
            return related
    if enterprise_sectors and enterprise_sectors.get("primary"):
        sector_id = enterprise_sectors["primary"]["id"]
        if sector_id in SECTOR_STANDARDS:
            return SECTOR_STANDARDS[sector_id]
    return PROFILE_SUGGESTED_STANDARD.get(profile, "redacao_tecnica")


def suggest_text_standard(profile: str, text_models: dict | None = None) -> str:
    if text_models:
        return suggest_text_standard_for_document(profile, text_models)
    return PROFILE_SUGGESTED_STANDARD.get(profile, "redacao_tecnica")


def list_text_standards() -> list[dict]:
    return [TEXT_STANDARDS[k] for k in TEXT_STANDARDS if k not in ("auto", "none")]


def get_text_standard(standard_id: str | None) -> dict | None:
    if not standard_id:
        return None
    return TEXT_STANDARDS.get(standard_id)


def resolve_effective_standard(
    stored: str | None,
    profile: str,
    text_models: dict | None = None,
) -> str:
    if not stored or stored == "auto":
        return suggest_text_standard(profile, text_models)
    return stored if stored in TEXT_STANDARDS else suggest_text_standard(profile, text_models)


def resolve_effective_meta(
    stored: str | None,
    profile: str,
    text_models: dict | None = None,
) -> dict:
    effective_id = resolve_effective_standard(stored, profile, text_models)
    meta = dict(TEXT_STANDARDS.get(effective_id, TEXT_STANDARDS["redacao_tecnica"]))
    meta["effective_id"] = effective_id
    meta["stored_id"] = stored or "auto"
    meta["is_suggested"] = not stored or stored == "auto"
    return meta


def build_text_standard_prompt_block(
    stored: str | None,
    profile: str,
    text_models: dict | None = None,
) -> str:
    meta = resolve_effective_meta(stored, profile, text_models)
    reqs = meta.get("requirements") or []
    if not reqs or meta["effective_id"] == "none":
        return ""
    lines = [
        f"=== NORMA DE TEXTO APLICÁVEL: {meta['label']} ===",
        meta["description"],
        "Requisitos de conformidade:",
    ]
    for i, r in enumerate(reqs, 1):
        lines.append(f"{i}. {r}")
    lines.append("=== FIM DA NORMA DE TEXTO ===\n")
    return "\n".join(lines)


def check_text_standard_compliance(
    text: str,
    stored: str | None,
    profile: str,
    text_models: dict | None = None,
) -> dict:
    """Verificação heurística rápida de conformidade com a norma efetiva."""
    meta = resolve_effective_meta(stored, profile, text_models)
    standard_id = meta["effective_id"]
    if standard_id == "none":
        return {
            "standard_id": standard_id,
            "label": meta["label"],
            "score": None,
            "checks": [],
            "pending": False,
        }

    tl = (text or "").lower()
    checks = []
    standard = TEXT_STANDARDS.get(standard_id, {})

    if standard_id == "abnt_6024" or standard_id == "abnt_14724":
        has_numbering = bool(re.search(r"\b\d+(\.\d+){1,3}\s+\w", text or ""))
        checks.append({
            "name": "Numeração de seções",
            "ok": has_numbering,
            "message": "Seções numeradas progressivamente detectadas." if has_numbering else "Não foram encontradas seções no padrão 1, 1.1, 1.1.1.",
        })

    if standard_id == "abnt_14724":
        for label, kw in [
            ("Introdução", "introdu"),
            ("Conclusão", "conclus"),
            ("Referências", "referência"),
        ]:
            ok = any(k in tl for k in [kw, kw.replace("ã", "a")])
            checks.append({
                "name": label,
                "ok": ok,
                "message": f"Seção ou menção a {label.lower()} encontrada." if ok else f"Falta estrutura ou menção explícita de {label.lower()}.",
            })

    if standard_id == "eia_rima_conama":
        for label, patterns in [
            ("Diagnóstico ambiental", [r"meio físico", r"meio biótic", r"meio biotic", r"socioeconôm", r"socioeconom"]),
            ("Avaliação de impactos", [r"impacto ambiental", r"avaliação de impacto", r"avaliacao de impacto"]),
            ("Medidas de proteção", [r"mitiga", r"compensa", r"medida de controle", r"medidas de controle"]),
            ("Monitoramento", [r"monitoramento ambiental", r"programa de monitoramento"]),
            ("RIMA / sumário executivo", [r"sumário executivo", r"sumario executivo", r"rima"]),
        ]:
            ok = any(p in tl or re.search(p, tl) for p in patterns)
            checks.append({
                "name": label,
                "ok": ok,
                "message": f"{label} identificado no texto." if ok else f"Seção ou conteúdo típico de {label.lower()} não encontrado.",
            })

    keywords = standard.get("keywords") or []
    if keywords:
        hits = sum(1 for k in keywords if k in tl)
        ok = hits >= max(1, len(keywords) // 3)
        checks.append({
            "name": "Termos da norma",
            "ok": ok,
            "message": f"{hits} termo(s) típico(s) da norma no texto." if ok else "Poucos termos associados à norma no documento.",
        })

    if not checks:
        checks.append({
            "name": "Revisão manual",
            "ok": True,
            "message": "Norma aplicada — revise manualmente os requisitos listados.",
        })

    passed = sum(1 for c in checks if c["ok"])
    score = round((passed / len(checks)) * 100) if checks else None
    return {
        "standard_id": standard_id,
        "label": meta["label"],
        "stored_id": meta["stored_id"],
        "is_suggested": meta["is_suggested"],
        "score": score,
        "checks": checks,
        "pending": score is not None and score < 70,
    }
