"""Respostas simuladas centralizadas — única fonte de verdade para modo demo."""

from typing import List


def simulate_chat_response(prompt: str) -> dict:
    query_lower = prompt.lower()
    if "supressão" in query_lower or "prazo" in query_lower:
        return {
            "answer": (
                "Foi detectada uma contradição de prazos para a supressão vegetal. "
                "O Capítulo 3 da proposta cita 15 dias, mas o Cronograma Geral aponta 45 dias, "
                "o que pode atrasar o plano de salvamento de fauna."
            ),
            "citations": [{
                "filename": "Proposta_Tecnica_NexoEngenharia_v1.docx",
                "snippet": "O cronograma previsto estima que as atividades de supressão de vegetação durem 15 dias...",
            }],
        }
    if "equipe" in query_lower or "engenheiro" in query_lower:
        return {
            "answer": (
                "A equipe técnica florestal é composta pelo Eng. Florestal João da Silva, "
                "formado pela UFPR (2021) com ART registrada de nº 2026/4412, atendendo ao item 9.2 do Edital."
            ),
            "citations": [{
                "filename": "Proposta_Tecnica_NexoEngenharia_v2_Revisada.docx",
                "snippet": (
                    "A qualificação técnica é comprovada pelo Engenheiro Florestal João da Silva, "
                    "especialista em PRAD (certificado pela UFPR em 2021)..."
                ),
            }],
        }
    if "descarrilamento" in query_lower or "emergência" in query_lower or "pae" in query_lower:
        return {
            "answer": (
                "Na versão v2 revisada, foi adicionado um protocolo detalhado para descarrilamento, "
                "contemplando sinalização de 1km, trem de socorro e acionamento integrado de SAMU/Bombeiros."
            ),
            "citations": [{
                "filename": "Proposta_Tecnica_NexoEngenharia_v2_Revisada.docx",
                "snippet": "Adiciona-se o protocolo específico de resposta para descarrilamento ferroviário de carga perigosa...",
            }],
        }
    return {
        "answer": (
            "Com base nos documentos carregados no DocNexo, a proposta atende a 82.5% dos requisitos do edital, "
            "restando apenas detalhar as medições de ruídos segundo a norma NBR 10.151 e corrigir a frota Sinapi."
        ),
        "citations": [{
            "filename": "Edital_Concessao_Ferroviaria_2026.pdf",
            "snippet": "A proponente deve demonstrar metodologias de ruídos de acordo com a NBR 10.151.",
        }],
    }


def _noise_research(query: str) -> tuple:
    analysis = """### Parecer Técnico de Ruídos - ABNT NBR 10.151:2019

**Quesito Pesquisado**: Parâmetros de ruído e limites residenciais.

#### 1. Limites Regulamentares de Emissão
De acordo com a norma **ABNT NBR 10.151**, os limites máximos permitidos para pressão sonora (ruído) em áreas residenciais são:
* **Área estritamente residencial urbana**: 50 dB(A) diurno / 45 dB(A) noturno.
* **Área mista (predominantemente residencial)**: 55 dB(A) diurno / 50 dB(A) noturno.
* **Área predominantemente comercial/administrativa**: 60 dB(A) diurno / 55 dB(A) noturno.

#### 2. O que deve ser alterado no seu documento:
1. **Definição de Parâmetros**: Substitua qualquer menção a ruídos genéricos pela especificação de medição em **LAeq (Nível de Pressão Sonora Equivalente)**.
2. **Pontos de Coleta**: Descreva os pontos de amostragem acústica nos receptores mais próximos de moradias (limites do canteiro).
3. **Calibragem**: Insira cláusula atestando o uso de decibelímetros Classe 1 com certificado de calibração RBC (Rede Brasileira de Calibração)."""
    results = [
        {"title": "ABNT NBR 10151:2019 - Acústica - Medição e avaliação", "snippet": "Norma técnica brasileira regulamentando limites de conforto acústico residencial diurno de 55 dB e noturno de 50 dB.", "link": "https://www.abnt.org.br"},
        {"title": "Medição de Ruídos conforme NBR 10.151 - Sinergia Engenharia", "snippet": "Orientações sobre equipamentos calibrados Classe 1 e relatórios de ruídos para canteiros de obra lindeiros.", "link": "https://sinergiaengenharia.com.br"},
    ]
    return analysis, results


def _saf_research(query: str) -> tuple:
    analysis = """### Parecer Técnico de Espaçamento - SAF (Sistemas Agroflorestais)

**Quesito Pesquisado**: Arranjo consorciado de Banana, Cacau e espécies florestais.

#### 1. Parâmetros de Espaçamento Recomendados
Para otimização da luz (estratificação) e ciclagens de biomassa, os modelos agroecológicos recomendam:
* **Cacau (Cultura Principal)**: Espaçamento de **3,0m x 3,0m** ou **4,0m x 4,0m** (estrato médio/baixo).
* **Banana (Placenta/Serviço)**: Plantada a **3,0m x 3,0m** nas entrelinhas para fornecer sombreamento rápido e potássio inicial. Deve ser manejada/removida após 4-5 anos.
* **Espécies Florestais (Eucalipto/Mogno)**: Dispostas a cada **6,0m a 12,0m** em linhas paralelas (estrato alto/emergente) para evitar competição de copas.

#### 2. O que deve ser alterado no seu documento:
1. **Ajuste de Densidade**: Eliminar ambiguidades textuais onde cita plantios excessivamente densos sem estratificação de altura.
2. **Definição de Estratos**: Incluir no texto a tabela com espécies divididas em estrato emergente, alto, médio e baixo.
3. **Plano de Podas**: Descrever os manejos de poda de copa das árvores madeireiras no mês 6 para liberar luminosidade ao cacau."""
    results = [
        {"title": "Embrapa - Sistemas Agroflorestais de Cacau e Banana", "snippet": "Recomendações técnicas para plantios de cacau consorciado com bananeiras como proteção e fonte de renda de curto prazo.", "link": "https://www.embrapa.br"},
        {"title": "Manejo de Sombreamento e Podas de SAF - Senar", "snippet": "Instruções de podas e espaçamento de árvores de estrato alto para desenvolvimento de culturas heliófilas do sub-bosque.", "link": "https://www.senar.org.br"},
    ]
    return analysis, results


def _general_research(query: str) -> tuple:
    analysis = f"""### Parecer de Conformidade Técnica Geral

**Quesito Pesquisado**: {query}

#### 1. Requisitos de Conformidade
Com base nos padrões regulatórios vigentes, toda metodologia de engenharia ou licenciamento ambiental no Brasil deve detalhar:
* Responsabilidade Técnica clara com identificação da ART (Anotação de Responsabilidade Técnica).
* Cronogramas físicos com metas e marcos mensais auditáveis.
* Plano de monitoramento preventivo baseado em indicadores mensuráveis.

#### 2. O que deve ser alterado no seu documento:
1. Adicionar o número de CREA/CRBio do profissional encarregado.
2. Detalhar as ferramentas, normas aplicadas (ABNT/IBAMA) e a frequência exata das medições de campo."""
    results = [
        {"title": "Legislação e Normas Técnicas Brasileiras - Portal Gov.br", "snippet": "Pesquisa geral de diretrizes obrigatórias para licenciamento ambiental e conformidade técnica.", "link": "https://www.gov.br"},
    ]
    return analysis, results


def simulate_research_response(query: str, offline_suffix: str = "") -> dict:
    q_lower = query.lower()
    suffix = f" {offline_suffix}".strip()
    if suffix:
        suffix = f" ({offline_suffix})"

    if any(w in q_lower for w in ["ruído", "10.151", "10151", "ruido"]):
        analysis, results = _noise_research(query)
        if suffix:
            analysis = analysis.replace("### Parecer", f"### Parecer{suffix} -", 1)
    elif any(w in q_lower for w in ["saf", "espaçamento", "espacamento", "banana", "cacau", "agroflorest"]):
        analysis, results = _saf_research(query)
        if suffix:
            analysis = analysis.replace("### Parecer", f"### Parecer{suffix} -", 1)
    else:
        analysis, results = _general_research(query)
        if suffix:
            analysis = analysis.replace("### Parecer", f"### Parecer{suffix} -", 1)

    return {"query": query, "results": results, "analysis": analysis}
