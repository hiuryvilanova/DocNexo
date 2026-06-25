"""Sugestões de redação derivadas da análise automática do documento."""


def build_writing_suggestions(
    gaps: list | None = None,
    *,
    doc_type: str = "text",
    spreadsheet: dict | None = None,
) -> list:
    suggestions = []

    if doc_type == "spreadsheet" and spreadsheet and not spreadsheet.get("error"):
        for i, scenario in enumerate(spreadsheet.get("scenarios", [])[:5]):
            actions = scenario.get("acoes_emergenciais") or []
            actions_text = "; ".join(actions[:4]) if actions else ""
            suggestions.append(
                {
                    "id": f"ws-sheet-{i}",
                    "title": (scenario.get("cenario") or "Cenário de emergência")[:80],
                    "reason": "Identificado na análise da planilha de incidentes operacionais.",
                    "prompt": (
                        f"Redija um trecho técnico para o Plano de Atendimento a Emergências (PAE) "
                        f"descrevendo o cenário: {scenario.get('cenario', '')}. "
                        f"Inclua as ações de resposta: {actions_text}."
                    ),
                    "tone": "tecnico",
                    "severity": scenario.get("severidade", "Média"),
                }
            )
        if suggestions:
            return suggestions

    for i, gap in enumerate((gaps or [])[:6]):
        modulo = gap.get("modulo", "Correção técnica")
        suggestions.append(
            {
                "id": f"ws-{i}",
                "title": modulo,
                "reason": gap.get("descricao", ""),
                "prompt": (
                    f"Elabore um capítulo técnico completo para \"{modulo}\". "
                    f"Status no documento: {gap.get('status', 'Ausente')}. "
                    f"Diretriz: {gap.get('solucao', 'Fortalecer o atendimento normativo com linguagem clara.')}"
                ),
                "tone": "tecnico",
                "severity": gap.get("severidade", "Média"),
                "gap_status": gap.get("status"),
            }
        )

    if not suggestions:
        suggestions.append(
            {
                "id": "ws-default",
                "title": "Revisão e fortalecimento técnico",
                "reason": "Nenhuma lacuna crítica automática — revise clareza e conformidade normativa.",
                "prompt": (
                    "Revise o documento fortalecendo a linguagem técnica para licitação pública, "
                    "com metodologias explícitas, prazos coerentes e referências normativas quando aplicável."
                ),
                "tone": "tecnico",
                "severity": "Baixa",
            }
        )

    return suggestions
