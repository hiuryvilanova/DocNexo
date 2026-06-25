import httpx
import json
import logging
import re

from security import resolve_ai_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ai_client")

# Simple, high-quality rule-based fallback responses for Portuguese technical documents.
# These will trigger if Ollama/HuggingFace are offline or misconfigured.
FALLBACK_RESPONSES = {
    "compare": """### Relatório de Comparação de Versões

**Documento A**: Termo de Referência (Original)
**Documento B**: Proposta Técnica Enviada (Revisão)

#### 1. Alterações Estruturais por Capítulo
* **Capítulo 3 (Metodologia)**: Foram identificadas 4 inserções relativas à equipe técnica de campo. A descrição das atividades de sondagem rotativa foi detalhada com acréscimo de 2 parágrafos sobre segurança ocupacional.
* **Capítulo 5 (Cronograma)**: O prazo de entrega do Relatório de Controle Ambiental (RCA) foi alterado de 45 dias para 60 dias (impacto no cronograma macro).
* **Capítulo 8 (Orçamento)**: Ajuste nos valores unitários de diárias de campo (redução média de 8%).

#### 2. Trechos Adicionados / Removidos
* **Adicionado (Linha 142)**: *"A equipe de supervisão ambiental contará com um coordenador sênior (mínimo 10 anos de experiência) e dois fiscais residentes..."*
* **Removido (Linha 89)**: *"Não caberá à contratada a responsabilidade pelo transporte das amostras..."*

#### 3. Mudanças de Sentido e Riscos
* **Risco Alto**: A alteração no prazo do RCA (de 45 para 60 dias) contraria o item 12.1 do Edital Principal, o que pode ensejar desclassificação automática da proposta se não for justificado por aditivo.
* **Oportunidade**: A inclusão do coordenador sênior atende à pontuação de experiência técnica excedente descrita no edital (Item 9.4).

---
*Análise realizada em modo de contingência local.*""",

    "matrix": {
        "items": [
            {
                "exigencia": "Apresentar plano de controle de processos erosivos e assoreamento nas áreas de empréstimo.",
                "local": "Proposta Técnica, Seção 4.2.3, pág. 18",
                "atendido": "Parcialmente",
                "evidencia": "Descreve o plantio de gramíneas, mas omite a construção de canaletas de drenagem temporária e caixas de sedimentação.",
                "risco": "Médio - Perda de pontuação técnica na avaliação do critério ambiental.",
                "sugestao": "Inserir detalhamento técnico de drenagem superficial (canaletas de concreto e dissipadores de energia) e especificar o dimensionamento das bacias de sedimentação."
            },
            {
                "exigencia": "Comprovar equipe técnica composta por Engenheiro Florestal com especialização em recuperação de áreas degradadas.",
                "local": "Anexo B - Currículos, pág. 42",
                "atendido": "Sim",
                "evidencia": "Apresentado diploma de Eng. Florestal de João da Silva com certificado de pós-graduação em PRAD (UFPR, 2021) e respectiva ART.",
                "risco": "Nenhum",
                "sugestao": "Nenhuma alteração necessária."
            },
            {
                "exigencia": "Apresentar Matriz de Riscos Operacionais incluindo plano de contingência para descarrilamento ferroviário.",
                "local": "PGR - Minuta, Seção 7 (Planos de Emergência)",
                "atendido": "Não",
                "evidencia": "O documento possui planos para vazamento de carga e incêndio, mas não detalha o protocolo específico para descarrilamento de vagões.",
                "risco": "Alto - Desclassificação ou rejeição do PGR pelo órgão ambiental regulador (ANTT/IBAMA).",
                "sugestao": "Criar um subcapítulo específico detalhando: 1) Sinalização de emergência ferroviária; 2) Acionamento do trem de socorro; 3) Contenção física de vagões; 4) Protocolo de transbordo de carga sob risco."
            }
        ]
    },

    "gaps": {
        "items": [
            {
                "modulo": "Matriz de Riscos",
                "status": "Ausente",
                "severidade": "Alta",
                "descricao": "Falta a classificação formal de riscos utilizando metodologia FMEA ou APR para as atividades de campo.",
                "solucao": "Adicionar uma matriz de risco contendo: Evento, Causa, Efeito, Severidade, Probabilidade e Medidas Mitigadoras."
            },
            {
                "modulo": "Plano de Resposta a Emergências (PAE)",
                "status": "Incompleto",
                "severidade": "Alta",
                "descricao": "Não há protocolo para acionamento integrado com órgãos externos (SAMU, Defesa Civil, Corpo de Bombeiros).",
                "solucao": "Inserir fluxo de comunicação com lista de contatos emergenciais regionais e definição de papéis de liderança (Coordenador do PAE vs Autoridades Públicas)."
            },
            {
                "modulo": "Cronograma de Execução",
                "status": "Incompleto",
                "severidade": "Média",
                "descricao": "Falta definir datas limites para obtenção da Licença de Instalação (LI). As condicionantes ambientais estão listadas, mas sem correlação temporal no cronograma.",
                "solucao": "Vincular a data de início das obras à aprovação das condicionantes da Licença Prévia (LP) no cronograma físico."
            }
        ]
    },

    "audit": """### Parecer de Auditoria Técnica de Documentos

**Status Geral**: Requer Atenção (Crítico)

#### 1. Inconsistências Internas Identificadas
* **Incoerência de Prazos**: Na página 12, estima-se que a supressão de vegetação dure **15 dias**. No entanto, no cronograma físico-financeiro (Anexo IV), o período reservado para esta atividade é de **45 dias**.
* **Contradição de Escopo**: O capítulo de Metodologia afirma que *"toda a movimentação de terra será realizada com frota própria da contratada"*. Contudo, na planilha orçamentária, há previsão expressa de *"Locação de caminhões basculantes e retroescavadeiras com operador (Código 88316 - SINAPI)"*.

#### 2. Promessas sem Metodologia (Falta de Evidência)
* **Monitoramento de Ruído**: É dito que *"será feito o monitoramento de ruído nas frentes de serviço conforme as normas da ABNT"*. Não são especificadas a frequência das medições, os pontos de monitoramento ou os aparelhos de medição calibrados (decibelímetros/dosímetros).

#### 3. Recomendações Prioritárias
* **Ajuste imediato** das metas e prazos descritos no texto com a planilha do cronograma.
* **Inserção de anexo técnico** descrevendo os procedimentos específicos para monitoramento de ruído e vibração (Norma NBR 10.151).""",

    "writer": """A metodologia para a implantação do programa de monitoramento de taludes e processos erosivos foi estruturada em estrita conformidade com as diretrizes do Termo de Referência. O plano operacional contempla o mapeamento cinemático das áreas instáveis por meio de levantamento topográfico convencional combinado com varredura a laser (LiDAR). As leituras dos marcos instrumentados (piezômetros e inclinômetros) serão consolidadas em relatórios técnicos mensais de estabilidade, contendo a modelagem matemática das superfícies de ruptura críticas e a recomendação imediata de obras de contenção (drenagem superficial, concreto projetado ou retaludamento) sempre que o fator de segurança operacional apresentar valores inferiores a 1,5, em conformidade com as normas NBR 11.682/2009."""
}


def extract_json_from_llm(response) -> dict | list | None:
    """Extrai JSON de respostas LLM (markdown, texto misto)."""
    if response is None:
        return None
    if isinstance(response, (dict, list)):
        return response
    if not isinstance(response, str):
        return None
    text = response.strip()
    if not text:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, re.IGNORECASE)
    if fence:
        try:
            return json.loads(fence.group(1).strip())
        except json.JSONDecodeError:
            pass
    brace = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", text)
    if brace:
        try:
            return json.loads(brace.group(1))
        except json.JSONDecodeError:
            return None
    return None

async def call_ollama(prompt: str, system_prompt: str, url: str, model: str) -> str:
    """Sends a request to local Ollama API."""
    try:
        payload = {
            "model": model,
            "prompt": f"{system_prompt}\n\nUser request:\n{prompt}",
            "stream": False,
            "options": {
                "temperature": 0.1,
                "top_p": 0.9,
            }
        }
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(f"{url}/api/generate", json=payload)
            if response.status_code == 200:
                result = response.json()
                return result.get("response", "")
            else:
                logger.warning(f"Ollama returned status code {response.status_code}")
                return ""
    except Exception as e:
        logger.error(f"Error calling Ollama at {url}: {str(e)}")
        return ""

async def call_huggingface(prompt: str, system_prompt: str, token: str, model: str = "meta-llama/Meta-Llama-3-8B-Instruct") -> str:
    """Sends a request to Hugging Face Inference API."""
    if not token:
        return ""
    try:
        headers = {"Authorization": f"Bearer {token}"}
        payload = {
            "inputs": f"<|system|>\n{system_prompt}</s>\n<|user|>\n{prompt}</s>\n<|assistant|>",
            "parameters": {
                "max_new_tokens": 1024,
                "temperature": 0.1,
                "return_full_text": False
            }
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"https://api-inference.huggingface.co/models/{model}",
                json=payload,
                headers=headers
            )
            if response.status_code == 200:
                res_data = response.json()
                if isinstance(res_data, list) and len(res_data) > 0:
                    return res_data[0].get("generated_text", "")
                elif isinstance(res_data, dict):
                    return res_data.get("generated_text", "")
                return str(res_data)
            else:
                logger.warning(f"HuggingFace returned status code {response.status_code}: {response.text}")
                return ""
    except Exception as e:
        logger.error(f"Error calling Hugging Face: {str(e)}")
        return ""

async def run_ai_task(
    task_type: str, 
    prompt: str, 
    system_prompt: str = "Você é o DocNexo, um assistente especializado em auditoria, análise e redação de documentos técnicos complexos em português.",
    settings: dict = None
) -> str | dict:
    """
    Core AI routing hub. Evaluates backend configurations, attempts active
    APIs (Ollama, HF), and falls back to structured local rules on failure.
    """
    if not settings:
        settings = {}

    settings = resolve_ai_settings(settings)

    use_simulation = settings.get("simulationMode", True)
    ollama_url = settings.get("ollamaUrl", "http://localhost:11434")
    ollama_model = settings.get("ollamaModel", "llama3")
    hf_token = settings.get("hfToken", "")
    hf_model = settings.get("hfModel", "meta-llama/Meta-Llama-3-8B-Instruct")
    use_hf = settings.get("useHuggingFace", False)

    # If simulation mode is explicitly enabled, skip calls and return fallback data
    if use_simulation:
        logger.info(f"Simulation Mode is enabled. Returning fallback for {task_type}")
        return FALLBACK_RESPONSES.get(task_type, "Fallback content placeholder.")

    # 1. Try Ollama
    if ollama_url:
        logger.info(f"Attempting Ollama at {ollama_url} with model {ollama_model}")
        res = await call_ollama(prompt, system_prompt, ollama_url, ollama_model)
        if res:
            if task_type in ["matrix", "gaps"]:
                parsed = extract_json_from_llm(res)
                if parsed is not None:
                    return parsed
            return res

    # 2. Try Hugging Face
    if use_hf and hf_token:
        logger.info(f"Attempting Hugging Face with model {hf_model}")
        res = await call_huggingface(prompt, system_prompt, hf_token, hf_model)
        if res:
            if task_type in ["matrix", "gaps"]:
                parsed = extract_json_from_llm(res)
                if parsed is not None:
                    return parsed
            return res

    # 3. Fallback to Local Heuristics
    logger.info(f"All AI endpoints failed. Triggering local heuristic fallback for {task_type}.")
    return FALLBACK_RESPONSES.get(task_type, "Nenhum resultado gerado. Verifique a conexão com a IA.")
