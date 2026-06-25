"""Detecção de tipos e modelos de texto em documentos (edital, PAE, ABNT, etc.)."""

from __future__ import annotations

import re
from typing import Any

# Cada modelo: sinais no nome do arquivo, palavras-chave e padrões de seção
TEXT_MODELS: dict[str, dict[str, Any]] = {
    "termo_referencia": {
        "id": "termo_referencia",
        "label": "Termo de Referência",
        "short_label": "TR",
        "category": "Licitação",
        "description": "Documento que define escopo, requisitos e critérios de uma contratação.",
        "related_standard": "licitacao_in",
        "filename_hints": [r"termo", r"referencia|referência", r"\btr\b"],
        "keywords": ["termo de referência", "objeto da contratação", "justificativa", "especificação", "critério de julgamento"],
        "sections": [r"objeto", r"justificativa", r"especifica", r"julgamento", r"obrigaç"],
    },
    "edital_licitacao": {
        "id": "edital_licitacao",
        "label": "Edital de licitação",
        "short_label": "Edital",
        "category": "Licitação",
        "description": "Aviso público com regras, prazos e condições da licitação (Lei 14.133).",
        "related_standard": "licitacao_in",
        "filename_hints": [r"edital", r"licita"],
        "keywords": ["edital", "licitação", "pregão", "concorrência", "habilitação", "proposta", "impugnação"],
        "sections": [r"edital", r"habilita", r"proposta", r"prazo", r"disposiç"],
    },
    "proposta_tecnica": {
        "id": "proposta_tecnica",
        "label": "Proposta técnica",
        "short_label": "Prop. técnica",
        "category": "Licitação",
        "description": "Resposta do proponente com metodologia, equipe e atendimento ao edital.",
        "related_standard": "abnt_14724",
        "filename_hints": [r"proposta", r"tecnica|técnica"],
        "keywords": ["proposta técnica", "metodologia", "equipe técnica", "cronograma", "atendimento ao edital", "proponente"],
        "sections": [r"metodologia", r"equipe", r"cronograma", r"experiência", r"qualifica"],
    },
    "proposta_comercial": {
        "id": "proposta_comercial",
        "label": "Proposta comercial / preços",
        "short_label": "Comercial",
        "category": "Licitação",
        "description": "Planilha ou texto com preços unitários, BDI e composição de custos.",
        "related_standard": "licitacao_in",
        "filename_hints": [r"comercial", r"preco|preço", r"orcamento|orçamento", r"bdi"],
        "keywords": ["preço unitário", "bdi", "composição de custos", "planilha de preços", "custo unitário"],
        "sections": [r"preço", r"bdi", r"unitário", r"orçamento"],
    },
    "contrato_administrativo": {
        "id": "contrato_administrativo",
        "label": "Contrato administrativo",
        "short_label": "Contrato",
        "category": "Licitação",
        "description": "Instrumento contratual com cláusulas, vigência e obrigações das partes.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"contrato", r"aditivo"],
        "keywords": ["contratante", "contratada", "cláusula", "vigência", "rescisão", "fiscal do contrato"],
        "sections": [r"cláusula", r"contratante", r"vigência", r"obrigaç"],
    },
    "relatorio_tecnico": {
        "id": "relatorio_tecnico",
        "label": "Relatório técnico",
        "short_label": "Relatório",
        "category": "Técnico",
        "description": "Documento estruturado com introdução, metodologia, resultados e conclusões.",
        "related_standard": "abnt_14724",
        "filename_hints": [r"relatorio|relatório", r"tecnico|técnico"],
        "keywords": ["relatório técnico", "introdução", "metodologia", "resultados", "conclusão", "recomendações"],
        "sections": [r"introdu", r"metodologia", r"resultado", r"conclus"],
    },
    "memorial_descritivo": {
        "id": "memorial_descritivo",
        "label": "Memorial descritivo",
        "short_label": "Memorial",
        "category": "Engenharia",
        "description": "Descrição detalhada de soluções, materiais e métodos construtivos.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"memorial"],
        "keywords": ["memorial descritivo", "especificação", "material", "execução", "dimensionamento"],
        "sections": [r"memorial", r"especifica", r"material", r"execuç"],
    },
    "especificacao_tecnica": {
        "id": "especificacao_tecnica",
        "label": "Especificação técnica",
        "short_label": "Especif.",
        "category": "Engenharia",
        "description": "Requisitos mensuráveis de produtos, serviços ou obras.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"especifica"],
        "keywords": ["especificação técnica", "requisito", "norma aplicável", "tolerância", "ensaio"],
        "sections": [r"especifica", r"requisito", r"ensaio", r"norma"],
    },
    "cronograma_fisico": {
        "id": "cronograma_fisico",
        "label": "Cronograma físico-financeiro",
        "short_label": "Cronograma",
        "category": "Engenharia",
        "description": "Planejamento temporal de etapas, marcos e recursos.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"cronograma", r"schedule"],
        "keywords": ["cronograma", "marco", "etapa", "prazo", "gantt", "físico-financeiro"],
        "sections": [r"cronograma", r"etapa", r"marco", r"prazo"],
    },
    "artigo_cientifico": {
        "id": "artigo_cientifico",
        "label": "Artigo científico",
        "short_label": "Artigo",
        "category": "ABNT acadêmico",
        "description": "Texto com resumo, palavras-chave, metodologia e referências bibliográficas.",
        "related_standard": "abnt_10520",
        "filename_hints": [r"artigo", r"paper"],
        "keywords": ["resumo", "abstract", "palavras-chave", "keywords", "referências", "doi", "metodologia"],
        "sections": [r"resumo", r"abstract", r"introdu", r"referência", r"bibliografia"],
    },
    "monografia_tcc": {
        "id": "monografia_tcc",
        "label": "Monografia / TCC",
        "short_label": "TCC",
        "category": "ABNT acadêmico",
        "description": "Trabalho de conclusão com estrutura ABNT completa.",
        "related_standard": "abnt_14724",
        "filename_hints": [r"tcc", r"monografia", r"disserta", r"tese"],
        "keywords": ["monografia", "trabalho de conclusão", "tcc", "agradecimentos", "dedicatória", "sumário"],
        "sections": [r"sumário", r"introdu", r"conclus", r"referência", r"agradec"],
    },
    "pae_plano_emergencia": {
        "id": "pae_plano_emergencia",
        "label": "PAE — Plano de Atendimento a Emergências",
        "short_label": "PAE",
        "category": "Ambiental",
        "description": "Plano operacional para cenários de emergência (CONAMA 398).",
        "related_standard": "pae_conama",
        "filename_hints": [r"pae", r"emergencia|emergência"],
        "keywords": ["plano de atendimento", "emergência", "cenário", "acionamento", "comunicação", "equipe de resposta"],
        "sections": [r"emergência", r"emergencia", r"cenário", r"acionamento", r"contingência"],
    },
    "prad_recuperacao": {
        "id": "prad_recuperacao",
        "label": "PRAD — Recuperação de áreas",
        "short_label": "PRAD",
        "category": "Ambiental",
        "description": "Plano de recuperação de áreas degradadas com metas e cronograma.",
        "related_standard": "prad_ibama",
        "filename_hints": [r"prad", r"recupera"],
        "keywords": ["recuperação de área", "prad", "reflorestamento", "vegetação", "degradação"],
        "sections": [r"recupera", r"vegeta", r"reflorest", r"diagnóstico"],
    },
    "pca_ambiental": {
        "id": "pca_ambiental",
        "label": "PCA — Plano de Controle Ambiental",
        "short_label": "PCA",
        "category": "Ambiental",
        "description": "Medidas de controle e monitoramento ambiental da obra ou operação.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"pca", r"controle.?ambiental"],
        "keywords": ["plano de controle ambiental", "pca", "monitoramento", "mitigação", "medida compensatória"],
        "sections": [r"monitoramento", r"mitiga", r"controle ambiental"],
    },
    "licenciamento_ambiental": {
        "id": "licenciamento_ambiental",
        "label": "Processo de licenciamento ambiental",
        "short_label": "Licenciamento",
        "category": "Ambiental",
        "description": (
            "Documentação integrante do licenciamento ambiental para obras ou empreendimentos "
            "com potencial de causar significativa degradação do meio ambiente."
        ),
        "related_standard": "eia_rima_conama",
        "filename_hints": [r"licenciamento", r"lo\b", r"lp\b", r"licença.?ambiental"],
        "keywords": [
            "licenciamento ambiental",
            "órgão ambiental",
            "condicionante",
            "licença de instalação",
            "licença de operação",
            "significativa degradação",
        ],
        "sections": [r"licenciamento", r"condicionante", r"órgão ambiental", r"orgao ambiental"],
    },
    "eia_estudo": {
        "id": "eia_estudo",
        "label": "EIA — Estudo de Impacto Ambiental",
        "short_label": "EIA",
        "category": "Ambiental",
        "description": (
            "Estudo técnico que identifica, prevê e avalia os impactos ambientais de obras ou "
            "empreendimentos passíveis de causar significativa degradação, integrando o processo de licenciamento."
        ),
        "related_standard": "eia_rima_conama",
        "filename_hints": [r"\beia\b", r"estudo.?impacto"],
        "keywords": [
            "estudo de impacto ambiental",
            "eia",
            "diagnóstico ambiental",
            "avaliação de impacto",
            "inventário ambiental",
            "equipe multidisciplinar",
            "metodologia",
            "meio físico",
            "meio biótico",
            "meio socioeconômico",
        ],
        "sections": [
            r"estudo de impacto",
            r"diagnóstico ambiental",
            r"avaliação de impacto",
            r"meio físico",
            r"meio biótic",
            r"socioeconôm",
        ],
    },
    "rima_relatorio": {
        "id": "rima_relatorio",
        "label": "RIMA — Relatório de Impacto Ambiental",
        "short_label": "RIMA",
        "category": "Ambiental",
        "description": (
            "Relatório que sintetiza o EIA para o órgão licenciador e o público: avalia os danos "
            "ambientais e apresenta medidas para proteger o meio ambiente."
        ),
        "related_standard": "eia_rima_conama",
        "filename_hints": [r"\brima\b", r"relatorio.?impacto|relatório.?impacto"],
        "keywords": [
            "relatório de impacto ambiental",
            "rima",
            "sumário executivo",
            "impacto ambiental",
            "medidas mitigadoras",
            "medidas compensatórias",
            "programa de monitoramento",
            "linguagem acessível",
        ],
        "sections": [
            r"relatório de impacto",
            r"sumário executivo",
            r"sumario executivo",
            r"medidas mitigadoras",
            r"monitoramento ambiental",
        ],
    },
    "eia_rima": {
        "id": "eia_rima",
        "label": "EIA / RIMA (conjunto)",
        "short_label": "EIA+RIMA",
        "category": "Ambiental",
        "description": (
            "Conjunto EIA e RIMA do licenciamento ambiental — avalia degradação ambiental "
            "e propõe medidas de mitigação, compensação e monitoramento."
        ),
        "related_standard": "eia_rima_conama",
        "filename_hints": [r"eia.*rima", r"rima.*eia", r"impacto.?ambiental"],
        "keywords": [
            "estudo de impacto ambiental",
            "relatório de impacto ambiental",
            "eia",
            "rima",
            "licenciamento ambiental",
            "significativa degradação",
            "medidas mitigadoras",
        ],
        "sections": [r"impacto ambiental", r"eia", r"rima", r"mitiga", r"monitoramento"],
    },
    "monitoramento_acustico": {
        "id": "monitoramento_acustico",
        "label": "Monitoramento acústico / ruído",
        "short_label": "Ruído",
        "category": "Ambiental",
        "description": "Relatório de medições de ruído conforme NBR 10.151.",
        "related_standard": "abnt_nbr_10151",
        "filename_hints": [r"ruido|ruído", r"acustic|acústic", r"10\.?151"],
        "keywords": ["ruído", "decibel", "db(a)", "monitoramento acústico", "nbr 10.151", "ponto de medição"],
        "sections": [r"ruído", r"ruido", r"decibel", r"medição"],
    },
    "parecer_tecnico": {
        "id": "parecer_tecnico",
        "label": "Parecer técnico",
        "short_label": "Parecer",
        "category": "Administrativo",
        "description": "Análise fundamentada com conclusão e recomendação.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"parecer"],
        "keywords": ["parecer técnico", "conclusão", "fundamentação", "recomenda", "parecerista"],
        "sections": [r"parecer", r"fundamenta", r"conclus", r"recomenda"],
    },
    "oficio_memorando": {
        "id": "oficio_memorando",
        "label": "Ofício / memorando",
        "short_label": "Ofício",
        "category": "Administrativo",
        "description": "Comunicação formal entre setores ou órgãos.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"oficio|ofício", r"memorando", r"circular"],
        "keywords": ["ofício", "memorando", "senhor", "senhora", "atenciosamente", "protocolo"],
        "sections": [r"ofício", r"oficio", r"memorando", r"assunto:"],
    },
    "ata_reuniao": {
        "id": "ata_reuniao",
        "label": "Ata de reunião",
        "short_label": "Ata",
        "category": "Administrativo",
        "description": "Registro formal de deliberações e participantes.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"ata"],
        "keywords": ["ata de reunião", "presentes", "deliberação", "encaminhamento", "quórum"],
        "sections": [r"ata", r"presentes", r"delibera", r"encaminhamento"],
    },
    "norma_legislacao": {
        "id": "norma_legislacao",
        "label": "Norma / legislação",
        "short_label": "Norma",
        "category": "Jurídico",
        "description": "Lei, decreto, resolução ou instrução normativa citável.",
        "related_standard": "redacao_tecnica",
        "filename_hints": [r"lei", r"decreto", r"resolu", r"instru"],
        "keywords": ["lei nº", "decreto", "resolução", "artigo", "parágrafo", "conama", "ibama"],
        "sections": [r"art\.?\s*\d", r"parágrafo", r"capítulo", r"anexo"],
    },
    "planilha_operacional": {
        "id": "planilha_operacional",
        "label": "Planilha operacional / dados",
        "short_label": "Planilha",
        "category": "Dados",
        "description": "Dados tabulares — incidentes, custos, indicadores.",
        "related_standard": "none",
        "filename_hints": [r"planilha", r"\.xlsx", r"\.csv", r"dados"],
        "keywords": [],
        "sections": [],
        "profile_only": "planilha",
    },
}


def list_text_models() -> list[dict]:
    return [
        {k: v for k, v in m.items() if k not in ("filename_hints", "keywords", "sections")}
        for m in TEXT_MODELS.values()
    ]


def _heading_lines(text: str) -> list[str]:
    lines = []
    for raw in (text or "").splitlines()[:200]:
        line = raw.strip()
        if not line or len(line) > 120:
            continue
        if re.match(r"^(\d+(\.\d+)*[\.\)]\s+)?[A-ZÁÉÍÓÚÂÊÔÃÕÇ]", line):
            lines.append(line.lower())
        elif re.match(r"^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w\s]{3,50}$", line):
            lines.append(line.lower())
    return lines


def _score_model(model: dict, text: str, filename: str, profile: str) -> dict | None:
    if model.get("profile_only") and model["profile_only"] != profile:
        return None

    tl = (text or "").lower()
    fn = (filename or "").lower()
    headings = _heading_lines(text)
    signals: list[str] = []
    score = 0.0

    for pat in model.get("filename_hints") or []:
        if re.search(pat, fn, re.I):
            score += 28
            signals.append(f"nome do arquivo: padrão «{pat}»")
            break

    keywords = model.get("keywords") or []
    kw_hits = [k for k in keywords if k in tl]
    if keywords:
        kw_score = min(40, len(kw_hits) * 8)
        score += kw_score
        if kw_hits:
            signals.append(f"{len(kw_hits)} termo(s): {', '.join(kw_hits[:3])}")

    section_hits = 0
    for pat in model.get("sections") or []:
        if re.search(pat, tl, re.I):
            section_hits += 1
        elif any(re.search(pat, h, re.I) for h in headings):
            section_hits += 1
    if section_hits:
        score += min(32, section_hits * 10)
        signals.append(f"{section_hits} seção(ões) típica(s) detectada(s)")

    related = model.get("related_standard")
    profile_bonus = {
        "edital": {"termo_referencia": 12, "edital_licitacao": 18},
        "termo_referencia": {"termo_referencia": 22, "edital_licitacao": 10},
        "proposta": {"proposta_tecnica": 15, "relatorio_tecnico": 10},
        "plano": {"pae_plano_emergencia": 15, "prad_recuperacao": 15, "pca_ambiental": 12},
        "licenciamento": {
            "eia_estudo": 22,
            "rima_relatorio": 22,
            "eia_rima": 20,
            "licenciamento_ambiental": 18,
        },
        "planilha": {"planilha_operacional": 25},
    }
    score += profile_bonus.get(profile, {}).get(model["id"], 0)

    if score < 18:
        return None

    confidence = min(100, round(score))
    return {
        "id": model["id"],
        "label": model["label"],
        "short_label": model["short_label"],
        "category": model["category"],
        "description": model["description"],
        "related_standard": related,
        "confidence": confidence,
        "signals": signals[:4],
    }


def detect_text_models(
    text: str,
    filename: str = "",
    profile: str = "texto",
    *,
    limit: int = 5,
    min_confidence: int = 22,
) -> dict:
    """Identifica múltiplos tipos/modelos de texto presentes no documento."""
    if profile == "planilha" and not (text or "").strip():
        model = TEXT_MODELS["planilha_operacional"]
        return {
            "primary": {
                "id": model["id"],
                "label": model["label"],
                "short_label": model["short_label"],
                "category": model["category"],
                "confidence": 90,
                "related_standard": model.get("related_standard"),
            },
            "models": [{
                "id": model["id"],
                "label": model["label"],
                "short_label": model["short_label"],
                "category": model["category"],
                "description": model["description"],
                "related_standard": model.get("related_standard"),
                "confidence": 90,
                "signals": ["tipo planilha pelo perfil do arquivo"],
            }],
            "categories": [model["category"]],
            "suggested_standard": model.get("related_standard"),
        }

    ranked: list[dict] = []
    for model in TEXT_MODELS.values():
        hit = _score_model(model, text, filename, profile)
        if hit and hit["confidence"] >= min_confidence:
            ranked.append(hit)

    ranked.sort(key=lambda x: (-x["confidence"], x["label"]))
    ranked = ranked[:limit]

    categories = list(dict.fromkeys(m["category"] for m in ranked))
    primary = ranked[0] if ranked else None
    suggested = primary.get("related_standard") if primary else None

    return {
        "primary": (
            {
                "id": primary["id"],
                "label": primary["label"],
                "short_label": primary["short_label"],
                "category": primary["category"],
                "confidence": primary["confidence"],
                "related_standard": primary.get("related_standard"),
            }
            if primary
            else None
        ),
        "models": ranked,
        "categories": categories,
        "suggested_standard": suggested,
    }


def build_text_models_prompt_block(detection: dict) -> str:
    if not detection or not detection.get("models"):
        return ""
    lines = ["=== TIPOS E MODELOS DE TEXTO IDENTIFICADOS ==="]
    for m in detection["models"][:4]:
        lines.append(f"- {m['label']} ({m['category']}) — confiança {m['confidence']}%")
    if detection.get("suggested_standard"):
        lines.append(f"Norma sugerida pelo conteúdo: {detection['suggested_standard']}")
    lines.append("=== FIM DOS TIPOS IDENTIFICADOS ===\n")
    return "\n".join(lines)
