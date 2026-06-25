"""Tipos de empreendimento para classificação de documentos (EIA/RIMA e licenciamento)."""

from __future__ import annotations

import re
from typing import Any

ENTERPRISE_SECTORS: dict[str, dict[str, Any]] = {
    "rodovia": {
        "id": "rodovia",
        "label": "Rodovia",
        "short_label": "Rodovia",
        "category": "Transporte",
        "description": "Obras e operação de rodovias, duplicações, restaurações e concessões.",
        "eia_focus": ["faixa de domínio", "desapropriação", "passagens de fauna", "drenagem", "supressão vegetal"],
        "filename_hints": [r"rodovia", r"br[\s\-_]?\d", r"concessao.*rodov", r"duplicacao", r"restauracao"],
        "keywords": [
            "rodovia", "faixa de domínio", "concessão rodoviária", "duplicação", "restauração",
            "passagem de fauna", "drenagem rodoviária", "acostamento", "trecho km",
        ],
        "sections": [r"rodovia", r"faixa de domínio", r"concessão", r"trecho"],
    },
    "ferrovia": {
        "id": "ferrovia",
        "label": "Ferrovias",
        "short_label": "Ferrovia",
        "category": "Transporte",
        "description": "Linhas férreas, corredores logísticos, pátios e concessões ferroviárias.",
        "eia_focus": ["corredor ferroviário", "descarrilamento", "cruzamentos", "pátio", "supressão"],
        "filename_hints": [r"ferrovi", r"ferrovia", r"trem", r"corredor.?logistico"],
        "keywords": [
            "ferrovia", "ferroviário", "linha férrea", "corredor logístico", "pátio ferroviário",
            "descarrilamento", "trilho", "concessão ferroviária", "bitola",
        ],
        "sections": [r"ferrovi", r"linha férrea", r"corredor", r"pátio"],
    },
    "ponte": {
        "id": "ponte",
        "label": "Pontes",
        "short_label": "Ponte",
        "category": "Transporte",
        "description": "Pontes, viadutos e estruturas de travessia sobre cursos d'água ou vales.",
        "eia_focus": ["travessia", "fundação", "hidrologia", "erosão", "interferência em curso d'água"],
        "filename_hints": [r"ponte", r"viaduto", r"travessia"],
        "keywords": [
            "ponte", "viaduto", "travessia", "tabuleiro", "estaca", "vão", "curso d'água",
            "fundação profunda", "estrutura de concreto",
        ],
        "sections": [r"ponte", r"viaduto", r"travessia", r"tabuleiro"],
    },
    "aeroporto": {
        "id": "aeroporto",
        "label": "Aeroportos",
        "short_label": "Aeroporto",
        "category": "Transporte",
        "description": "Terminais aeroportuários, pistas, ampliações e infraestrutura de aviação.",
        "eia_focus": ["ruído aeronáutico", "zona de proteção", "pista", "área de pouso"],
        "filename_hints": [r"aeroporto", r"avia", r"pista.?de.?pouso", r"terminal.?aereo"],
        "keywords": [
            "aeroporto", "aviação", "pista de pouso", "pista de decolagem", "terminal aéreo",
            "ruído aeronáutico", "zona de proteção aeroportuária", "infraero",
        ],
        "sections": [r"aeroporto", r"aviação", r"pista", r"terminal aéreo"],
    },
    "porto": {
        "id": "porto",
        "label": "Portos",
        "short_label": "Porto",
        "category": "Transporte",
        "description": "Portos, terminais marítimos, dragagem e infraestrutura portuária.",
        "eia_focus": ["dragagem", "ecossistema costeiro", "náutico", "berço", "emissões"],
        "filename_hints": [r"porto", r"maritim", r"marítim", r"terminal.?portu", r"dragagem"],
        "keywords": [
            "porto", "terminal portuário", "dragagem", "berço", "cais", "embarcação",
            "ecossistema costeiro", "zona portuária", "náutico",
        ],
        "sections": [r"porto", r"dragagem", r"terminal portuário", r"cais"],
    },
    "uhe": {
        "id": "uhe",
        "label": "Hidrelétrica — UHE",
        "short_label": "UHE",
        "category": "Energia",
        "description": "Usinas Hidrelétricas de grande porte — barragens, reservatórios e geração.",
        "eia_focus": ["reservatório", "área inundada", "migração de peixes", "vazão", "barragem"],
        "filename_hints": [r"\buhe\b", r"usina.?hidro", r"hidreletric", r"hidrelétric", r"barragem"],
        "keywords": [
            "usina hidrelétrica", "uhe", "barragem", "reservatório", "área inundada",
            "casa de força", "vertedouro", "migração de peixes", "vazão ecológica",
        ],
        "sections": [r"hidrelétric", r"uhe", r"barragem", r"reservatório"],
    },
    "pch": {
        "id": "pch",
        "label": "Pequena Central Hidrelétrica — PCH",
        "short_label": "PCH",
        "category": "Energia",
        "description": "Pequenas Centrais Hidrelétricas — geração em escala reduzida.",
        "eia_focus": ["pequeno reservatório", "curso d'água", "escala reduzida", "comunidades ribeirinhas"],
        "filename_hints": [r"\bpch\b", r"pequena.?central", r"pequena central hidro"],
        "keywords": [
            "pequena central hidrelétrica", "pch", "pequeno aproveitamento hidrelétrico",
            "casa de força pch", "barragem pch",
        ],
        "sections": [r"\bpch\b", r"pequena central", r"pequeno aproveitamento"],
    },
    "termoeletrica": {
        "id": "termoeletrica",
        "label": "Termoelétricas",
        "short_label": "UTE",
        "category": "Energia",
        "description": "Usinas termelétricas — geração a partir de combustíveis fósseis ou biomassa.",
        "eia_focus": ["emissões atmosféricas", "chaminé", "combustível", "qualidade do ar"],
        "filename_hints": [r"termoeletric", r"termoelétric", r"\bute\b", r"usina.?termo"],
        "keywords": [
            "termoelétrica", "usina termelétrica", "ute", "caldeira", "chaminé",
            "emissão atmosférica", "gás natural", "carvão", "ciclo combinado",
        ],
        "sections": [r"termoelétric", r"ute", r"caldeira", r"emissão atmosférica"],
    },
    "ufv": {
        "id": "ufv",
        "label": "Usina Fotovoltaica — UFV",
        "short_label": "UFV",
        "category": "Energia",
        "description": "Usinas Fotovoltaicas — geração solar em escala de central.",
        "eia_focus": ["painéis solares", "solo", "fauna local", "conexão à rede"],
        "filename_hints": [r"\bufv\b", r"fotovolt", r"solar", r"usina.?solar"],
        "keywords": [
            "usina fotovoltaica", "ufv", "energia solar", "painel fotovoltaico",
            "módulo solar", "inversor", "parque solar", "geração solar",
        ],
        "sections": [r"fotovolt", r"ufv", r"energia solar", r"parque solar"],
    },
    "lt_se": {
        "id": "lt_se",
        "label": "Linha de Transmissão — LT/SE",
        "short_label": "LT/SE",
        "category": "Energia",
        "description": "Linhas de transmissão de energia e subestações (LT-SE).",
        "eia_focus": ["torre", "faixa de servidão", "eletromagnetismo", "subestação", "interligação"],
        "filename_hints": [r"\blt\b", r"linha.?transmiss", r"subestacao|subestação", r"\bse\b"],
        "keywords": [
            "linha de transmissão", "subestação", "torre de transmissão", "faixa de servidão",
            "eletromagnetismo", "interligação", "kv", "condutor", "tramo",
        ],
        "sections": [r"linha de transmissão", r"subestação", r"torre", r"faixa de servidão"],
    },
    "datacenter": {
        "id": "datacenter",
        "label": "Datacenter",
        "short_label": "Datacenter",
        "category": "Infraestrutura digital",
        "description": "Centros de dados — infraestrutura de TI, energia e refrigeração.",
        "eia_focus": ["consumo energético", "refrigeração", "geradores", "ruído", "backup"],
        "filename_hints": [r"datacenter", r"data.?center", r"centro.?de.?dados", r"cdc"],
        "keywords": [
            "datacenter", "data center", "centro de dados", "servidor", "rack",
            "refrigeração", "ups", "gerador de backup", "tier", "colocation",
        ],
        "sections": [r"datacenter", r"data center", r"centro de dados", r"servidor"],
    },
    "componente_indigena": {
        "id": "componente_indigena",
        "label": "Componente Indígena",
        "short_label": "Indígena",
        "category": "Social",
        "description": "Estudos e medidas relativas a terras e comunidades indígenas (componente indígena do licenciamento).",
        "eia_focus": ["terra indígena", "FUNAI", "comunidade indígena", "consulta", "PCIB"],
        "filename_hints": [r"indigen", r"indígen", r"funai", r"componente.?indigen", r"pcib"],
        "keywords": [
            "componente indígena", "terra indígena", "comunidade indígena", "funai",
            "povo indígena", "aldeia", "consulta prévia", "pcib", "etnografia",
        ],
        "sections": [r"indígen", r"indigen", r"funai", r"componente indígena", r"terra indígena"],
    },
}


def list_enterprise_sectors() -> list[dict]:
    return [
        {k: v for k, v in s.items() if k not in ("filename_hints", "keywords", "sections")}
        for s in ENTERPRISE_SECTORS.values()
    ]


def _score_sector(sector: dict, text: str, filename: str) -> dict | None:
    tl = (text or "").lower()
    fn = (filename or "").lower()
    signals: list[str] = []
    score = 0.0

    for pat in sector.get("filename_hints") or []:
        if re.search(pat, fn, re.I):
            score += 30
            signals.append(f"nome do arquivo: «{pat}»")
            break

    keywords = sector.get("keywords") or []
    kw_hits = [k for k in keywords if k in tl]
    if keywords:
        score += min(42, len(kw_hits) * 9)
        if kw_hits:
            signals.append(f"{len(kw_hits)} termo(s): {', '.join(kw_hits[:3])}")

    section_hits = 0
    for pat in sector.get("sections") or []:
        if re.search(pat, tl, re.I):
            section_hits += 1
    if section_hits:
        score += min(28, section_hits * 9)
        signals.append(f"{section_hits} menção(ões) típica(s) no texto")

    if score < 18:
        return None

    return {
        "id": sector["id"],
        "label": sector["label"],
        "short_label": sector["short_label"],
        "category": sector["category"],
        "description": sector["description"],
        "eia_focus": sector.get("eia_focus") or [],
        "confidence": min(100, round(score)),
        "signals": signals[:4],
    }


def detect_enterprise_sectors(
    text: str,
    filename: str = "",
    *,
    limit: int = 6,
    min_confidence: int = 20,
) -> dict:
    """Identifica o(s) tipo(s) de empreendimento tratado(s) no documento."""
    ranked: list[dict] = []
    for sector in ENTERPRISE_SECTORS.values():
        hit = _score_sector(sector, text, filename)
        if hit and hit["confidence"] >= min_confidence:
            ranked.append(hit)

    ranked.sort(key=lambda x: (-x["confidence"], x["label"]))
    ranked = ranked[:limit]
    categories = list(dict.fromkeys(s["category"] for s in ranked))
    primary = ranked[0] if ranked else None

    return {
        "primary": (
            {
                "id": primary["id"],
                "label": primary["label"],
                "short_label": primary["short_label"],
                "category": primary["category"],
                "confidence": primary["confidence"],
            }
            if primary
            else None
        ),
        "sectors": ranked,
        "categories": categories,
    }


def build_enterprise_sectors_prompt_block(detection: dict) -> str:
    if not detection or not detection.get("sectors"):
        return ""
    lines = ["=== TIPO(S) DE EMPREENDIMENTO IDENTIFICADO(S) ==="]
    for s in detection["sectors"][:5]:
        focus = ", ".join(s.get("eia_focus") or [])[:120]
        lines.append(f"- {s['label']} ({s['category']}) — confiança {s['confidence']}%")
        if focus:
            lines.append(f"  Focos típicos EIA/RIMA: {focus}")
    lines.append("=== FIM DOS TIPOS DE EMPREENDIMENTO ===\n")
    return "\n".join(lines)
