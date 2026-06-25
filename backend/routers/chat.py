from typing import Optional

from fastapi import APIRouter, Header

from dependencies import get_active_project
from schemas import ChatRequest
from services.rag import retrieve_relevant_chunks
from services.reference_standards import build_reference_prompt_block
from services.simulation import simulate_chat_response
from utils.ai_client import run_ai_task

router = APIRouter(prefix="/api", tags=["chat"])


@router.post("/chat")
async def chat_with_documents(
    req: ChatRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    settings_dict = req.settings.model_dump() if req.settings else {}
    use_simulation = settings_dict.get("simulationMode", True)

    if use_simulation:
        return simulate_chat_response(req.prompt)

    top_contexts = retrieve_relevant_chunks(proj_id, req.prompt, top_k=5)
    ref_block = build_reference_prompt_block(proj_id)
    context_str = "\n\n".join(f"[{c['filename']}]: {c['text']}" for c in top_contexts)

    prompt_str = f"""
    Responda à pergunta do usuário de forma concisa e técnica com base estritamente no contexto fornecido.
    Priorize trechos de documentos marcados como padrão de referência quando relevantes.
    Indique o nome do documento citado se possível.

    {ref_block}

    Contexto recuperado:
    {context_str}

    Pergunta:
    {req.prompt}
    """
    system_prompt = (
        "Você é o DocNexo Chatbot, um assistente RAG especializado em esclarecer dúvidas de propostas "
        "técnicas e editais baseando-se estritamente nas evidências dos textos anexados."
    )
    answer_text = await run_ai_task("writer", prompt_str, system_prompt, settings_dict)
    citations = [{"filename": c["filename"], "snippet": c["text"]} for c in top_contexts]
    return {"answer": answer_text, "citations": citations}
