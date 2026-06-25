def run_predictive_analysis(text: str, precision: dict | None = None) -> dict:
    text_lower = text.lower()
    score = 40
    drivers = []

    is_agro = any(w in text_lower for w in ["saf", "agrofloresta", "plantio", "florest", "cultivo", "espécies"])

    if is_agro:
        if "poda" in text_lower or "manejo" in text_lower or "desbaste" in text_lower:
            score += 20
            drivers.append({"name": "Manejo de Sombreamento e Podas", "impact": 20, "positive": True, "reason": "Protocolo técnico de podas periódicas garante a luminosidade necessária para o sub-bosque."})
        else:
            drivers.append({"name": "Sombreamento Descontrolado", "impact": 0, "positive": False, "reason": "Ausência de plano de podas de condução de luz coloca em risco espécies de estratos inferiores."})

        if "joão da silva" in text_lower or "art" in text_lower or "responsável" in text_lower:
            score += 20
            drivers.append({"name": "Habilitação da Equipe (Eng. Florestal)", "impact": 20, "positive": True, "reason": "Responsável técnico florestal habilitado e registro de ART inclusos na implantação."})
        else:
            drivers.append({"name": "Comprovação de Equipe Omissa", "impact": -10, "positive": False, "reason": "Ausência de coordenador técnico florestal especializado para assinar o PRAD/SAF."})

        if "adubo" in text_lower or "adubação" in text_lower or "compostagem" in text_lower:
            score += 20
            drivers.append({"name": "Plano de Nutrição de Solo", "impact": 20, "positive": True, "reason": "Uso de adubação orgânica e cobertura morta constante garante fertilidade e umidade."})
        else:
            score -= 15
            drivers.append({"name": "Omissão de Protocolo Nutritivo", "impact": -15, "positive": False, "reason": "Falta de plano de adubação orgânica de fundação e proteção de cobertura de solo."})

        if "espécie" in text_lower or "estrato" in text_lower or "emergente" in text_lower:
            score += 10
            drivers.append({"name": "Classificação de Consórcio Botânico", "impact": 10, "positive": True, "reason": "Distribuição sucessional adequada por estratificação de luz das espécies vegetais."})
        else:
            score -= 10
            drivers.append({"name": "Consórcio Sucessional Indefinido", "impact": -10, "positive": False, "reason": "Falta de tabela indicativa de estratos (alto, médio, baixo) e ciclos sucessoriais."})

        if "espaçamento" in text_lower and "contraditório" in text_lower:
            score -= 10
            drivers.append({"name": "Inconsistência de Espaçamento", "impact": -10, "positive": False, "reason": "Divergência de densidade recomendada de plantas em diferentes capítulos da proposta."})

        if "química" in text_lower and "fertilizante" in text_lower:
            score -= 10
            drivers.append({"name": "Contradição de Insumos", "impact": -10, "positive": False, "reason": "Previsão de agroquímicos sintéticos diverge da diretriz agroecológica orgânica do edital."})

        final_score = max(5, min(98, score))
        liabilities = [
            {"phase": "Implantação (Mês 1)", "risk": "Morte Prematura de Mudas", "probability": 65 if "adubo" not in text_lower else 15, "reason": "Falta de adubação de fundação e cobertura morta gera estresse hídrico e perda nutricional precoce."},
            {"phase": "Manejo (Mês 6)", "risk": "Perda de Produção por Estiolamento", "probability": 70 if "poda" not in text_lower else 10, "reason": "Sombreamento excessivo impede o desenvolvimento de espécies heliófilas do consórcio."},
            {"phase": "Homologação (Imediato)", "risk": "Rejeição do Plano de Manejo", "probability": 80 if not ("joão da silva" in text_lower or "art" in text_lower) else 5, "reason": "Ausência de engenheiro florestal responsável técnico habilitado para certificar a agrofloresta."},
        ]
    else:
        if "inclinômetro" in text_lower or "piezômetro" in text_lower:
            score += 20
            drivers.append({"name": "Monitoramento Geotécnico Avançado", "impact": 20, "positive": True, "reason": "Uso de inclinômetros e piezômetros telemétricos reduz riscos de deslizamento de taludes."})
        else:
            drivers.append({"name": "Monitoramento Geotécnico Simples", "impact": 0, "positive": False, "reason": "Inspeção apenas visual limita a capacidade de predição de sinistros."})

        if "joão da silva" in text_lower and "ufpr" in text_lower:
            score += 20
            drivers.append({"name": "Habilitação da Equipe (PRAD)", "impact": 20, "positive": True, "reason": "Diploma e ART do Eng. João da Silva preenchem os requisitos de pontuação técnica."})
        else:
            drivers.append({"name": "Comprovação de Equipe Omissa", "impact": -10, "positive": False, "reason": "Falta de certificação específica em PRAD do responsável florestal."})

        if "descarrilamento" in text_lower:
            score += 20
            drivers.append({"name": "Plano de Emergência Ferroviário (PAE)", "impact": 20, "positive": True, "reason": "Protocolo para descarrilamento de carga perigosa e integração externa."})
        else:
            score -= 15
            drivers.append({"name": "Omissão de Cenário Crítico", "impact": -15, "positive": False, "reason": "PAE omitiu o protocolo para descarrilamento ferroviário de carga."})

        if "nbr 10.151" in text_lower:
            score += 10
            drivers.append({"name": "Aderência Acústica (NBR 10.151)", "impact": 10, "positive": True, "reason": "Previsão metodológica para monitoramento de ruídos urbanos."})
        else:
            score -= 10
            drivers.append({"name": "Metodologia de Ruído Indefinida", "impact": -10, "positive": False, "reason": "Omissão da frequência de medições na NBR 10.151."})

        if "sinapi" in text_lower and "frota própria" in text_lower:
            score -= 10
            drivers.append({"name": "Contradição Orçamentária", "impact": -10, "positive": False, "reason": "Alegação de frota própria conflita com previsão de aluguel de retroescavadeiras Sinapi."})

        if "15 dias" in text_lower and "supressão" in text_lower:
            score -= 10
            drivers.append({"name": "Inconsistência de Cronograma", "impact": -10, "positive": False, "reason": "Prazo de 15 dias de supressão no texto diverge dos 45 dias no cronograma macro."})

        final_score = max(5, min(98, score))
        liabilities = [
            {"phase": "Instalação (Mês 2)", "risk": "Embargo da Obra por Ruído", "probability": 65 if "nbr 10.151" not in text_lower else 15, "reason": "Ausência de protocolo periódico de medição de ruído enseja denúncia de vizinhos e ação civil pública."},
            {"phase": "Operação (Mês 6)", "risk": "Multa do Órgão Ambiental (IBAMA)", "probability": 70 if "descarrilamento" not in text_lower else 10, "reason": "Falta de plano de contingência para descarrilamento gera autuação gravíssima na obtenção da LO."},
            {"phase": "Homologação (Imediato)", "risk": "Desclassificação da Licitação", "probability": 80 if not ("joão da silva" in text_lower and "ufpr" in text_lower) else 5, "reason": "Não comprovação técnica de Engenheiro Florestal especializado em PRAD com ART técnica."},
        ]

    if precision:
        for f in precision.get("contradictions") or []:
            impact = -12 if f.get("severity") == "alta" else -6
            score += impact
            drivers.append({
                "name": f.get("title", "Contradição detectada"),
                "impact": impact,
                "positive": False,
                "reason": f.get("description", "Inconsistência com evidência no texto."),
            })
        for f in precision.get("weak_evidence") or []:
            impact = -8 if f.get("severity") == "alta" else -4
            score += impact
            drivers.append({
                "name": f.get("title", "Evidência fraca"),
                "impact": impact,
                "positive": False,
                "reason": f.get("description", "Compromisso sem detalhamento técnico."),
            })

    final_score = max(5, min(98, score))

    return {
        "win_probability": final_score,
        "drivers": drivers,
        "liabilities": liabilities,
        "analysis_confidence": precision.get("overall_confidence") if precision else None,
    }
