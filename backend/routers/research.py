from typing import Optional

from fastapi import APIRouter, Header

from dependencies import get_active_project
from schemas import ResearchRequest
from services.research_search import search_duckduckgo
from services.simulation import simulate_research_response
from utils.ai_client import run_ai_task

router = APIRouter(prefix="/api", tags=["research"])


@router.post("/research")
async def technical_research(
    req: ResearchRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    get_active_project(authorization, x_project_id)
    query = req.query
    settings_dict = req.settings.model_dump() if req.settings else {}
    use_simulation = settings_dict.get("simulationMode", True)

    if use_simulation:
        return simulate_research_response(query)

    results = search_duckduckgo(query)
    if not results:
        return simulate_research_response(query, offline_suffix="Pesquisa Off-line")

    context = ""
    for idx, r in enumerate(results[:5]):
        context += f"Fonte [{idx+1}]: {r['title']}\nLink: {r['link']}\nTrecho: {r['snippet']}\n\n"

    prompt = f"""
    Com base nas fontes de pesquisa na internet abaixo, elabore um parecer técnico de conformidade detalhado sobre o seguinte quesito:
    Quesito: "{query}"

    Fontes localizadas:
    {context}

    O parecer técnico deve ser escrito em português e estruturado exatamente da seguinte forma:
    ### Parecer Técnico - [Nome da Norma ou Assunto]

    **Quesito Pesquisado**: {query}

    #### 1. Requisitos de Conformidade / Limites Regulamentares
    [Explique de forma técnica e objetiva as regras vigentes descritas nas fontes]

    #### 2. O que deve ser alterado no seu documento:
    [Escreva de forma extremamente detalhada e acionável o que deve ser alterado no documento técnico do usuário]
    """
    system_prompt = (
        "Você é um consultor técnico especialista em auditoria documental e conformidade socioambiental. "
        "Escreva um parecer técnico sênior em português, fundamentado e em markdown."
    )
    analysis_text = await run_ai_task("writer", prompt, system_prompt, settings_dict)

    if not analysis_text or "Nenhum resultado gerado" in analysis_text:
        return simulate_research_response(query, offline_suffix="Simulação")

    return {"query": query, "results": results[:5], "analysis": analysis_text}
