export const MODULE_GUIDES = {
  documents: {
    title: "Como trabalhar no projeto",
    tip: "Primeira vez? Carregue a demonstração na lista de arquivos para testar com edital, propostas e planilha de exemplo.",
    steps: [
      { label: "Envie o edital / TR", detail: "É a referência para verificar se os demais documentos atendem às exigências" },
      { label: "Verifique conformidade", detail: "Vincule cada arquivo ao edital e veja o que falta ou não está de acordo" },
      { label: "Acompanhe por tema", detail: "Licitação, proposta, EIA/RIMA, PAE — o que já foi feito em cada área" },
      { label: "Normas e modelos", detail: "Formatação ABNT/licitação e exemplos aprovados de redação, quando necessário" },
    ],
  },
  compare: {
    title: "Comparar duas versões",
    tip: "Ideal para ver o que mudou entre proposta v1 e v2, ou entre minuta e versão final.",
    steps: [
      { label: "Escolha a versão original", detail: "Documento mais antigo ou base" },
      { label: "Escolha a versão revisada", detail: "Documento atualizado ou alterado" },
      { label: "Clique em Comparar", detail: "Veja semelhança, diff e análise de impacto" },
    ],
  },
  matrix: {
    title: "Gerar matriz de atendimento",
    tip: "Cruza cada exigência do termo de referência ou edital com trechos da proposta e indica se foi atendido.",
    steps: [
      { label: "Selecione o edital ou TR", detail: "Termo de referência ou edital — documento exigente" },
      { label: "Selecione a proposta", detail: "Resposta técnica da licitação" },
      { label: "Gere e exporte", detail: "Revise a tabela e exporte para Word ou CSV" },
    ],
  },
  gaps: {
    title: "Detectar lacunas técnicas",
    tip: "Encontra capítulos ausentes ou incompletos que podem reprovar a proposta.",
    steps: [
      { label: "Escolha o documento", detail: "Geralmente a proposta técnica" },
      { label: "Execute a análise", detail: "A IA mapeia módulos faltantes" },
      { label: "Corrija no Assistente", detail: "Gere texto para preencher cada lacuna" },
    ],
  },
  auditor: {
    title: "Auditar um documento",
    tip: "Busca contradições internas, promessas sem metodologia e pontos fracos para licitação.",
    steps: [
      { label: "Selecione o arquivo", detail: "Proposta, PAE ou relatório técnico" },
      { label: "Inicie a auditoria", detail: "O parecer é dividido em seções" },
      { label: "Priorize correções", detail: "Itens críticos aparecem primeiro" },
    ],
  },
  spreadsheets: {
    title: "Analisar planilha operacional",
    tip: "Use CSV ou XLSX com colunas de local, tipo de incidente e severidade para melhores resultados.",
    steps: [
      { label: "Selecione a planilha", detail: "Dados de acidentes, ocorrências ou riscos" },
      { label: "Execute a análise", detail: "Estatísticas e mapa de calor de risco" },
      { label: "Revise cenários", detail: "Copie ações de emergência para o PAE" },
    ],
  },
  chat: {
    title: "Perguntar aos documentos",
    tip: "Faça perguntas em linguagem natural. As respostas citam trechos dos arquivos do projeto.",
    steps: [
      { label: "Carregue documentos", detail: "Edital, proposta e anexos" },
      { label: "Digite sua pergunta", detail: "Ex.: «Qual o prazo de supressão vegetal?»" },
      { label: "Confira as citações", detail: "Clique nas referências para ver o trecho" },
    ],
  },
  predictive: {
    title: "Simular melhorias na proposta",
    tip: "Estima chance de aprovação e mostra o impacto de corrigir cada ponto fraco.",
    steps: [
      { label: "Escolha a proposta", detail: "Documento que será avaliado" },
      { label: "Veja o diagnóstico", detail: "Pontos fortes, fracos e probabilidade" },
      { label: "Simule correções", detail: "Ative melhorias e compare o resultado" },
    ],
  },
  writer: {
    title: "Redação assistida por IA",
    tip: "Após importar um documento, as sugestões de redação aparecem automaticamente com base nas lacunas e na auditoria.",
    steps: [
      { label: "Selecione o documento", detail: "Arquivo já analisado na importação" },
      { label: "Escolha uma sugestão", detail: "Cada card representa um trecho a redigir ou corrigir" },
      { label: "Gere e revise", detail: "Ajuste o tom e substitua no editor ou copie para a proposta" },
    ],
  },
};

export const MODULE_CARDS = [
  {
    id: "matrix",
    title: "Matriz de Atendimento",
    description: "Lista exigência por exigência do edital e diz se a proposta atende, com evidência e risco.",
    when: "Antes de enviar a proposta",
    minDocs: 2,
    needsText: true,
  },
  {
    id: "compare",
    title: "Comparar Versões",
    description: "Mostra diferenças entre duas versões do mesmo documento e o impacto das alterações.",
    when: "Após revisar uma minuta",
    minDocs: 2,
    needsText: true,
  },
  {
    id: "auditor",
    title: "Modo Auditor",
    description: "Encontra contradições, prazos conflitantes e trechos fracos que podem ser questionados.",
    when: "Revisão final antes do envio",
    minDocs: 1,
    needsText: true,
  },
  {
    id: "gaps",
    title: "Detector de Lacunas",
    description: "Identifica capítulos ou requisitos que faltam na proposta técnica.",
    when: "Montagem da proposta",
    minDocs: 1,
    needsText: true,
  },
  {
    id: "spreadsheets",
    title: "Análise de Planilhas",
    description: "Cruza dados operacionais e gera cenários de emergência para o PAE.",
    when: "Planos de resposta a incidentes",
    minDocs: 1,
    needsSheet: true,
  },
  {
    id: "chat",
    title: "Chat com Documentos",
    description: "Pergunte qualquer coisa sobre os arquivos e receba respostas com citações.",
    when: "Dúvidas rápidas durante a análise",
    minDocs: 1,
    needsText: true,
  },
];
