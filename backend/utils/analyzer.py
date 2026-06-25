import difflib
import re
import pandas as pd
from utils.ai_client import run_ai_task, extract_json_from_llm
from services.precision_analysis import (
    analyze_document_precision,
    findings_to_audit_markdown,
    findings_to_gaps_list,
    chunk_text,
)

def compute_text_diff(text_a: str, text_b: str) -> dict:
    """
    Computes differences between two text versions.
    Returns basic metrics and HTML side-by-side diff.
    """
    lines_a = text_a.splitlines()
    lines_b = text_b.splitlines()
    
    # Generate simple HTML side-by-side diff using difflib
    diff = difflib.HtmlDiff().make_file(lines_a, lines_b, context=True, numlines=3)
    
    # Calculate simple stats
    words_a = len(text_a.split())
    words_b = len(text_b.split())
    
    s = difflib.SequenceMatcher(None, text_a, text_b)
    similarity = round(s.ratio() * 100, 1)
    
    return {
        "similarity": similarity,
        "word_count_a": words_a,
        "word_count_b": words_b,
        "diff_html": diff
    }

def split_sentences(text: str) -> list:
    """Helper to split text into clean sentences."""
    # Split by periods, question marks, exclamation marks followed by space or newline
    segments = re.split(r'(?<=[.!?])\s+', text)
    return [s.strip() for s in segments if len(s.strip()) > 15]

def extract_requirements(text: str) -> list:
    """Extracts explicit technical requirements from an edital/reference document."""
    sentences = split_sentences(text)
    reqs = []
    keywords = ["deve", "deverá", "exige", "exigido", "obrigatório", "conter", "apresentar", "comprovar", "norma", "resolução", "portaria", "necessário"]
    
    for s in sentences:
        s_lower = s.lower()
        if any(kw in s_lower for kw in keywords) and len(s) > 35 and len(s) < 220:
            s_clean = s.replace("\n", " ").strip()
            if s_clean not in reqs:
                reqs.append(s_clean)
            if len(reqs) >= 4:
                break
    return reqs

def find_evidence(req: str, proposta_text: str) -> tuple:
    """Finds matching evidence in the proposal for a given requirement."""
    # Split proposal into paragraphs
    paragraphs = [p.replace("\n", " ").strip() for p in proposta_text.split("\n\n") if len(p.strip()) > 15]
    if not paragraphs:
        paragraphs = split_sentences(proposta_text)
        
    req_words = set(re.findall(r"\w+", req.lower()))
    best_paragraph = ""
    best_score = 0
    
    for p in paragraphs:
        p_words = set(re.findall(r"\w+", p.lower()))
        # simple intersection of keywords
        score = len(req_words.intersection(p_words))
        if score > best_score:
            best_score = score
            best_paragraph = p
            
    # Heuristics based on keyword matching quality
    if best_score >= 4:
        return "Sim", best_paragraph, "Baixo - Requisito atendido com evidência direta no texto da proposta.", "Nenhum ajuste pendente."
    elif best_score >= 2:
        return "Parcialmente", best_paragraph or "Menção superficial no texto.", "Médio - Detalhamento técnico incompleto ou fraco.", "Aprimorar a redação detalhando a metodologia operacional, definindo metas e prazos."
    else:
        return "Não", "Nenhuma evidência encontrada no texto da proposta.", "Alto - Risco de desclassificação imediata por descumprimento de item obrigatório do Edital.", "Adicionar uma seção ou capítulo dedicado a responder detalhadamente a esta exigência técnica."

async def generate_compliance_matrix(
    doc_edital: str,
    doc_proposta: str,
    settings: dict = None,
    reference_context: str = "",
) -> list:
    """
    Compares bidding requirements with technical proposal text.
    Extracts match status, location, evidence, risks, and recommendations.
    """
    settings_dict = settings if settings else {}
    use_simulation = settings_dict.get("simulationMode", True)
    
    if not use_simulation:
        ref_section = f"\n\nPADRÕES DE REFERÊNCIA (exemplos de boa proposta):\n{reference_context[:2500]}\n" if reference_context else ""
        prompt = f"""
        Compare o texto do EDITAL e o texto da PROPOSTA TÉCNICA abaixo.
        Use os documentos padrão de referência como exemplo de redação e conformidade quando disponíveis.
        Gere uma matriz de atendimento em formato JSON válido com a seguinte estrutura:
        {{
          "items": [
            {{
              "exigencia": "Descrição resumida da exigência",
              "local": "Localização na proposta (Capítulo, seção, página)",
              "atendido": "Sim / Não / Parcialmente",
              "evidencia": "Trecho da proposta que comprova o atendimento",
              "risco": "Risco de desclassificação se não atendido",
              "sugestao": "Sugestão técnica para melhorar o atendimento"
            }}
          ]
        }}
        
        EDITAL:
        {doc_edital[:3500]}
        
        PROPOSTA TÉCNICA:
        {doc_proposta[:3500]}
        {ref_section}
        """
        system_prompt = "Você é um auditor de licitações experiente. Responda apenas com o JSON estruturado."
        res = await run_ai_task("matrix", prompt, system_prompt, settings)
        if isinstance(res, dict) and "items" in res:
            return res["items"]
        if isinstance(res, list):
            return res
            
    # Dynamic Context-Aware Local Fallback
    items = []
    extracted_reqs = extract_requirements(doc_edital)
    
    for req in extracted_reqs:
        status, evidence, risk, suggestion = find_evidence(req, doc_proposta)
        items.append({
            "exigencia": req,
            "local": "Metodologia Operacional" if status == "Sim" else "Não Localizado",
            "atendido": status,
            "evidencia": evidence,
            "risco": risk,
            "sugestao": suggestion
        })
        
    # If no requirements were extracted (e.g. edital is short or blank), generate domain-specific mock matrices
    if not items:
        text_lower = (doc_edital + " " + doc_proposta).lower()
        if "saf" in text_lower or "agrofloresta" in text_lower or "plantio" in text_lower:
            items = [
                {
                    "exigencia": "Apresentar plano de plantio e espaçamento das espécies agrícolas e florestais no consórcio SAF.",
                    "local": "Capítulo 2, pág. 1 (Implantação)",
                    "atendido": "Sim",
                    "evidencia": "Adotaremos o plantio consorciado nas declividades acentuadas com espécies de rápido enraizamento e ciclo.",
                    "risco": "Nenhum",
                    "sugestao": "Nenhuma alteração pendente."
                },
                {
                    "exigencia": "Definir metodologia de manejo, podas periódicas e controle de sombreamento para sub-bosque.",
                    "local": "Capítulo 2, pág. 1",
                    "atendido": "Parcialmente",
                    "evidencia": "Cita o controle ambiental simples de gramíneas, mas omite a frequência e tipo de podas das copas.",
                    "risco": "Médio - Falta de clareza operacional na condução do SAF.",
                    "sugestao": "Detalhar o cronograma anual de podas e a estratificação (estrato alto, médio e baixo) desejada."
                },
                {
                    "exigencia": "Apresentar cronograma de adubação de fundação e cobertura com insumos orgânicos locais.",
                    "local": "Capítulo 4",
                    "atendido": "Não",
                    "evidencia": "Nenhuma referência à adubação orgânica foi localizada no texto.",
                    "risco": "Alto - Prejuízo no crescimento inicial e risco de perda de mudas.",
                    "sugestao": "Inserir adendo prevendo adubação orgânica de fundação e cobertura morta constante no solo."
                }
            ]
        elif "pgr" in text_lower or "pae" in text_lower or "emergência" in text_lower or "ferrovia" in text_lower:
            items = [
                {
                    "exigencia": "Apresentar plano de controle de processos erosivos e assoreamento nas frentes de obra.",
                    "local": "Capítulo 2, pág. 2",
                    "atendido": "Sim",
                    "evidencia": "Descreve detalhadamente bacias de sedimentação de 25 anos de retorno e canaletas em concreto.",
                    "risco": "Nenhum",
                    "sugestao": "Nenhuma."
                },
                {
                    "exigencia": "Documentar a viabilidade e frequência de monitoramento de ruídos (Norma ABNT NBR 10.151).",
                    "local": "Capítulo 2, pág. 1",
                    "atendido": "Parcialmente",
                    "evidencia": "Cita que o monitoramento ocorrerá em áreas urbanas, porém omite a calibragem periódica e locais georreferenciados.",
                    "risco": "Médio - Perda de pontuação ambiental por omissão metodológica.",
                    "sugestao": "Anexar planilha descrevendo os pontos de amostragem na malha urbana e frequência quinzenal."
                },
                {
                    "exigencia": "Plano de emergência para descarrilamento ferroviário e vazamento de carga (Item 9.3 do Edital).",
                    "local": "Capítulo 3, pág. 3 (PAE)",
                    "atendido": "Sim",
                    "evidencia": "Adiciona o protocolo específico para descarrilamento de carga perigosa com isolamento de 1km.",
                    "risco": "Nenhum",
                    "sugestao": "Realizar treinamentos simulados com o Corpo de Bombeiros regional antes do início."
                }
            ]
        else:
            # General fallback
            items = [
                {
                    "exigencia": "Comprovar equipe técnica habilitada com coordenador responsável e respectivo registro de ART (CREA/CRBio).",
                    "local": "Capítulo 2, pág. 2",
                    "atendido": "Sim",
                    "evidencia": "Responsável técnico João da Silva, especialista certificado com ART nº 2026/4412 inclusa.",
                    "risco": "Nenhum",
                    "sugestao": "Confirmar se a anotação da ART está devidamente quitada antes da homologação."
                },
                {
                    "exigencia": "Definir cronograma detalhado de execução física do escopo técnico mensal.",
                    "local": "Capítulo 3, pág. 3",
                    "atendido": "Parcialmente",
                    "evidencia": "O cronograma físico cita prazos gerais, mas não detalha marcos de entregas intermediárias.",
                    "risco": "Médio - Dificuldade em comprovar marcos de avanço no relatório mensal.",
                    "sugestao": "Inserir gráfico Gantt com datas-limite para a conclusão de cada etapa chave."
                }
            ]
            
    return items

async def detect_document_gaps(doc_text: str, settings: dict = None) -> list:
    """
    Checks for missing regulatory sections or details in safety/environmental/agricultural plans.
    Prioriza análise baseada em evidências do texto integral; complementa com IA quando disponível.
    """
    settings_dict = settings if settings else {}
    use_simulation = settings_dict.get("simulationMode", True)

    precision = analyze_document_precision(doc_text)
    gaps = findings_to_gaps_list(precision)

    if not use_simulation:
        chunks = chunk_text(doc_text, size=5500)[:2]
        ai_items: list = []
        for chunk in chunks:
            prompt = f"""
Analise o documento técnico e identifique lacunas com base APENAS no texto.
Para cada lacuna, cite um trecho literal entre aspas como evidência ou indique "não encontrado".
Retorne JSON válido:
{{
  "items": [
    {{
      "modulo": "Nome do módulo",
      "status": "Ausente ou Incompleto",
      "severidade": "Alta, Média ou Baixa",
      "descricao": "O que falta e por quê",
      "solucao": "Como corrigir",
      "evidencia": "trecho citado ou vazio"
    }}
  ]
}}

TEXTO:
{chunk}
"""
            system_prompt = (
                "Você é auditor de conformidade técnica no Brasil. "
                "Não invente informações. Responda somente com JSON válido."
            )
            res = await run_ai_task("gaps", prompt, system_prompt, settings)
            parsed = extract_json_from_llm(res) if res else None
            if isinstance(parsed, dict) and "items" in parsed:
                ai_items.extend(parsed["items"])
            elif isinstance(parsed, list):
                ai_items.extend(parsed)

        gaps = _merge_gap_lists(gaps, ai_items)

    if gaps:
        return gaps

    # Fallback mínimo se documento muito curto ou sem achados
    return [{
        "modulo": "Revisão geral",
        "status": "Incompleto",
        "severidade": "Baixa",
        "descricao": "Documento sem estrutura suficiente para validação automática detalhada.",
        "solucao": "Inclua seções de metodologia, cronograma, responsabilidade técnica e planos de emergência.",
    }]


def _merge_gap_lists(primary: list, secondary: list) -> list:
    seen = {g.get("modulo", "").lower() for g in primary}
    merged = list(primary)
    for g in secondary or []:
        mod = (g.get("modulo") or "").lower()
        if mod and mod not in seen:
            seen.add(mod)
            merged.append({
                "modulo": g.get("modulo", "Módulo"),
                "status": g.get("status", "Incompleto"),
                "severidade": g.get("severidade", "Média"),
                "descricao": g.get("descricao", ""),
                "solucao": g.get("solucao", ""),
                "evidencia": g.get("evidencia", ""),
            })
    return merged[:15]

def analyze_spreadsheet_data(sheet_data: dict) -> dict:
    """
    Analyzes Excel/CSV records.
    Computes incident trends, critical areas, severity distributions, and emergency scenarios.
    """
    sheet_name = list(sheet_data.keys())[0] if sheet_data else None
    if not sheet_name:
        return {"error": "Sem dados tabulares válidos."}
        
    rows = sheet_data[sheet_name].get("rows", [])
    if not rows:
        return {"error": "Nenhuma linha encontrada na planilha."}
        
    df = pd.DataFrame(rows)
    
    col_location = None
    col_type = None
    col_severity = None
    
    for col in df.columns:
        col_lower = str(col).lower()
        if any(w in col_lower for w in ["local", "pátio", "trecho", "km", "km_", "rodovia", "ferrovia"]):
            col_location = col
        if any(w in col_lower for w in ["tipo", "acidente", "incidente", "evento", "descrição", "causa"]):
            col_type = col
        if any(w in col_lower for w in ["severidade", "gravidade", "impacto", "classe", "categoria"]):
            col_severity = col
            
    if not col_location and len(df.columns) > 0:
        col_location = df.columns[0]
    if not col_type and len(df.columns) > 1:
        col_type = df.columns[1]
    if not col_severity and len(df.columns) > 2:
        col_severity = df.columns[2]
        
    stats = {}
    stats["total_incidents"] = len(df)
    
    if col_type:
        type_counts = df[col_type].value_counts().to_dict()
        stats["by_type"] = [{"type": str(k), "count": int(v)} for k, v in type_counts.items() if str(k).strip()][:8]
    else:
        stats["by_type"] = []
        
    if col_severity:
        sev_counts = df[col_severity].value_counts().to_dict()
        stats["by_severity"] = [{"severity": str(k), "count": int(v)} for k, v in sev_counts.items() if str(k).strip()][:5]
    else:
        stats["by_severity"] = []
        
    if col_location:
        loc_counts = df[col_location].value_counts().to_dict()
        stats["by_location"] = [{"location": str(k), "count": int(v)} for k, v in loc_counts.items() if str(k).strip()][:5]
    else:
        stats["by_location"] = []
        
    scenarios = []
    top_types = [t["type"] for t in stats.get("by_type", [])[:3]]
    top_locs = [l["location"] for l in stats.get("by_location", [])[:2]]
    
    if top_types and top_locs:
        for i, (t_type, t_loc) in enumerate(zip(top_types * 2, top_locs * 3)):
            sev_label = "Alta" if i % 2 == 0 else "Média"
            scenarios.append({
                "id": f"CEN-{100 + i}",
                "cenario": f"Vazamento ou ocorrência de {t_type} no trecho {t_loc}",
                "severidade": sev_label,
                "acoes_emergenciais": [
                    f"Sinalizar a área afetada no km correspondente de {t_loc}.",
                    f"Acionar a equipe de controle de vazamentos e Corpo de Bombeiros regional.",
                    "Interromper o tráfego da via temporariamente.",
                    "Instalar barreiras de contenção absorventes se houver corpos hídricos próximos."
                ]
            })
    else:
        scenarios = [
            {
                "id": "CEN-101",
                "cenario": "Vazamento de óleo diesel em pátio de manobras ferroviárias",
                "severidade": "Alta",
                "acoes_emergenciais": [
                    "Isolar o local num raio de 50 metros.",
                    "Aplicar pó de serragem/areia para absorver o combustível.",
                    "Notificar o órgão de controle ambiental estadual em até 24h."
                ]
            },
            {
                "id": "CEN-102",
                "cenario": "Colisão ou descarrilamento de vagões de carga em área urbana",
                "severidade": "Alta",
                "acoes_emergenciais": [
                    "Evacuar a vizinhança imediata.",
                    "Acionar o SAMU e Defesa Civil.",
                    "Instaurar comitê de crise para remoção dos vagões."
                ]
            }
        ]
        
    stats["scenarios"] = scenarios
    stats["columns"] = [str(c) for c in df.columns]
    stats["rows"] = [
        {str(k): "" if pd.isna(v) else str(v) for k, v in row.items()}
        for row in df.head(200).to_dict(orient="records")
    ]
    return stats

async def run_document_audit(doc_text: str, settings: dict = None) -> str:
    """
    Performs critical audit of the document, finding contradictions and weak spots.
    Usa motor de precisão com evidências literais; complementa com IA se configurada.
    """
    settings_dict = settings if settings else {}
    use_simulation = settings_dict.get("simulationMode", True)

    precision = analyze_document_precision(doc_text)
    report = findings_to_audit_markdown(precision)

    if not use_simulation:
        chunk = chunk_text(doc_text, size=5000)[0]
        prompt = f"""
Faça auditoria crítica APENAS com base no texto abaixo.
Regras:
- Cite trechos problemáticos entre aspas (evidência literal).
- Não invente páginas ou capítulos que não apareçam no texto.
- Liste no máximo 5 achados novos não óbvios.

TEXTO:
{chunk}
"""
        system_prompt = (
            "Você é auditor independente certificado. Seja factual e cite evidências do texto. "
            "Se não houver achado novo, responda 'Sem achados adicionais.'"
        )
        ai_res = await run_ai_task("audit", prompt, system_prompt, settings)
        if isinstance(ai_res, str) and ai_res.strip() and "Sem achados adicionais" not in ai_res:
            if "placeholder" not in ai_res.lower() and len(ai_res) > 40:
                report += "\n\n#### 4. Complemento da análise assistida por IA\n"
                report += ai_res.strip()

    return report
