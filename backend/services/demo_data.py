"""Documentos de demonstração para novos projetos."""

import io

import pandas as pd

DEMO_FILES = [
    {
        "filename": "Edital_Concessao_Ferroviaria_2026.pdf",
        "mime_type": "application/pdf",
        "text": """ESTADO DO BRASIL - MINISTÉRIO DOS TRANSPORTES
EDITAL DE LICITAÇÃO PÚBLICA Nº 04/2026 - CONCESSÃO FERROVIÁRIA TRANSNORDESTINA

9. DA QUALIFICAÇÃO TÉCNICA E CRITÉRIOS DE AVALIAÇÃO DA PROPOSTA
9.1. A Proponente deverá apresentar Metodologia Detalhada de Operação e Engenharia, descrevendo:
- Método de supervisão ambiental e monitoramento geotécnico de taludes de corte e aterro.
- Plano de controle de processos erosivos e assoreamento nas áreas de empréstimo.
9.2. Será pontuado o detalhamento de segurança operacional e a inclusão de equipe técnica com Engenheiro Florestal especializado em recuperação de áreas degradadas (PRAD).
9.3. A Proposta Técnica deverá obrigatoriamente conter uma Matriz de Riscos Operacionais detalhada com planos de contingência específicos para descarrilamento ferroviário.
9.4. Cronograma Físico-Financeiro de Implantação de 45 dias para as atividades de supressão vegetal.

12.8.2. A proponente deve demonstrar documentalmente a viabilidade e metodologia de monitoramento de ruídos e vibrações de acordo com a norma NBR 10.151.""",
    },
    {
        "filename": "Proposta_Tecnica_NexoEngenharia_v1.docx",
        "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text": """NEXO ENGENHARIA - PROPOSTA TÉCNICA v1

CAPÍTULO 1. METODOLOGIA OPERACIONAL
O monitoramento geotécnico será executado através de inspeções visuais quinzenais e leitura de marcos topográficos.

CAPÍTULO 2. SUPERVISÃO AMBIENTAL
Adotaremos o plantio de gramíneas hidrossemeadas para contenção de taludes. O monitoramento de ruído será executado nas proximidades de áreas urbanas.
A equipe técnica contará com o Engenheiro Florestal João da Silva (CREA-PR).

CAPÍTULO 3. PLANO DE EMERGÊNCIAS (PAE)
Prevê isolamento de áreas e combate a incêndios de pequenas proporções. O cronograma estima que a supressão de vegetação dure 15 dias.

CAPÍTULO 4. ORÇAMENTO
Toda a movimentação será realizada com frota própria da contratada.""",
    },
    {
        "filename": "Proposta_Tecnica_NexoEngenharia_v2_Revisada.docx",
        "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text": """NEXO ENGENHARIA - PROPOSTA TÉCNICA v2 REVISADA

CAPÍTULO 1. METODOLOGIA OPERACIONAL
Instalaremos inclinômetros digitais e piezômetros nas seções críticas de corte e aterro, permitindo medições telemétricas em tempo real.

CAPÍTULO 2. PLANO DE CONTROLE EROSIVO E PRAD
Adotaremos bacias de sedimentação dimensionadas para chuvas com tempo de retorno de 25 anos, com canaletas de drenagem em concreto.
O Engenheiro Florestal João da Silva, especialista em PRAD (UFPR 2021), assumirá a ART nº 2026/4412.

CAPÍTULO 3. PLANO DE EMERGÊNCIAS (PAE)
Protocolo específico para descarrilamento ferroviário: sinalização em 1km, trem de socorro, integração SAMU/Bombeiros.
O prazo de supressão vegetal está estimado em 45 dias no cronograma macro (Anexo IV).

CAPÍTULO 4. ORÇAMENTO
Movimentação com frota própria e locação complementar Sinapi 88316.""",
    },
]

DEMO_SPREADSHEET_FILENAME = "Planilha_Acidentes_Operacionais_2025.xlsx"

DEMO_INCIDENT_ROWS = [
    {"ID_Acidente": "AC-001", "Data": "2025-01-12", "Local_Patio": "Pátio Salgueiro", "Tipo_Acidente": "Descarrilamento", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 18, "Custo_Estimado_R$": 150000},
    {"ID_Acidente": "AC-002", "Data": "2025-02-05", "Local_Patio": "Trecho KM 42", "Tipo_Acidente": "Vazamento Combustível", "Severidade": "Média", "Tempo_Interrupcao_Horas": 4, "Custo_Estimado_R$": 35000},
    {"ID_Acidente": "AC-003", "Data": "2025-03-20", "Local_Patio": "Pátio Custódia", "Tipo_Acidente": "Colisão Pátio", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 30, "Custo_Estimado_R$": 280000},
    {"ID_Acidente": "AC-004", "Data": "2025-04-11", "Local_Patio": "Trecho KM 118", "Tipo_Acidente": "Atropelamento Fauna", "Severidade": "Baixa", "Tempo_Interrupcao_Horas": 0, "Custo_Estimado_R$": 5000},
    {"ID_Acidente": "AC-005", "Data": "2025-05-15", "Local_Patio": "Pátio Salgueiro", "Tipo_Acidente": "Descarrilamento", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 12, "Custo_Estimado_R$": 120000},
    {"ID_Acidente": "AC-006", "Data": "2025-06-02", "Local_Patio": "Pátio Salgueiro", "Tipo_Acidente": "Vazamento Combustível", "Severidade": "Média", "Tempo_Interrupcao_Horas": 6, "Custo_Estimado_R$": 40000},
    {"ID_Acidente": "AC-007", "Data": "2025-07-22", "Local_Patio": "Pátio Arcoverde", "Tipo_Acidente": "Colisão Pátio", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 8, "Custo_Estimado_R$": 90000},
    {"ID_Acidente": "AC-008", "Data": "2025-08-05", "Local_Patio": "Trecho KM 42", "Tipo_Acidente": "Descarrilamento", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 14, "Custo_Estimado_R$": 170000},
    {"ID_Acidente": "AC-009", "Data": "2025-09-18", "Local_Patio": "Pátio Custódia", "Tipo_Acidente": "Vazamento Combustível", "Severidade": "Média", "Tempo_Interrupcao_Horas": 2, "Custo_Estimado_R$": 28000},
    {"ID_Acidente": "AC-010", "Data": "2025-10-30", "Local_Patio": "Trecho KM 118", "Tipo_Acidente": "Atropelamento Fauna", "Severidade": "Baixa", "Tempo_Interrupcao_Horas": 0, "Custo_Estimado_R$": 4000},
    {"ID_Acidente": "AC-011", "Data": "2025-11-12", "Local_Patio": "Pátio Custódia", "Tipo_Acidente": "Colisão Pátio", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 24, "Custo_Estimado_R$": 210000},
    {"ID_Acidente": "AC-012", "Data": "2025-11-28", "Local_Patio": "Pátio Arcoverde", "Tipo_Acidente": "Descarrilamento", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 10, "Custo_Estimado_R$": 130000},
    {"ID_Acidente": "AC-013", "Data": "2025-12-05", "Local_Patio": "Trecho KM 42", "Tipo_Acidente": "Vazamento Combustível", "Severidade": "Média", "Tempo_Interrupcao_Horas": 5, "Custo_Estimado_R$": 45000},
    {"ID_Acidente": "AC-014", "Data": "2025-12-20", "Local_Patio": "Pátio Salgueiro", "Tipo_Acidente": "Descarrilamento", "Severidade": "Alta", "Tempo_Interrupcao_Horas": 16, "Custo_Estimado_R$": 160000},
]


def build_demo_spreadsheet_bytes() -> bytes:
    df = pd.DataFrame(DEMO_INCIDENT_ROWS)
    buffer = io.BytesIO()
    df.to_excel(buffer, index=False, sheet_name="Incidentes")
    return buffer.getvalue()
