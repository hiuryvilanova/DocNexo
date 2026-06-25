import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle, 
  CheckCircle, 
  ShieldAlert,
  FileText, 
  Play, 
  Wrench,
  HelpCircle,
  Clock,
  Sparkles,
  Info
} from "lucide-react";
import { fetchPredictiveAnalysis, saveDocumentText, fetchDocumentText } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";

export default function PredictiveAnalyzer({ documents, setTab, setWritingContext, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const loadOp = useTimedOperation(OPERATION_ESTIMATES.predictive, { taskName: "Análise preditiva" });
  const saveOp = useTimedOperation(OPERATION_ESTIMATES.applyFixes, { taskName: "Aplicação de correções" });
  const [selectedFile, setSelectedFile] = useState("");
  const [baselineData, setBaselineData] = useState(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Simulator toggle states
  const [simulations, setSimulations] = useState({
    geotechnical: false,
    team: false,
    emergency: false,
    noise: false,
    schedule: false,
    budget: false
  });

  // Filter text-based documents
  const textDocs = documents.filter(isTextDocument);

  useEffect(() => {
    const fromNav = location.state?.filename;
    if (fromNav && textDocs.some((d) => d.filename === fromNav)) {
      setSelectedFile(fromNav);
      return;
    }
    if (textDocs.length > 0 && !selectedFile) {
      setSelectedFile(textDocs[0].filename);
    }
  }, [documents, textDocs, selectedFile, location.state]);

  // Determine if the selected file is in the Agroforestry/SAF domain
  const isAgro = selectedFile && (
    selectedFile.toLowerCase().includes("saf") || 
    selectedFile.toLowerCase().includes("agrofloresta") || 
    selectedFile.toLowerCase().includes("croqui") || 
    selectedFile.toLowerCase().includes("plantio") || 
    selectedFile.toLowerCase().includes("flora")
  );

  const loadAnalysis = async (filename) => {
    if (!filename) return;
    loadOp.start();
    setError("");
    setSaveSuccess(false);
    try {
      const data = await fetchPredictiveAnalysis(filename);
      setBaselineData(data);
      
      const text = await fetchDocumentText(filename);
      const text_lower = text.toLowerCase();
      
      setSimulations({
        geotechnical: text_lower.includes("inclinômetro") || text_lower.includes("piezômetro") || text_lower.includes("poda") || text_lower.includes("manejo"),
        team: text_lower.includes("joão da silva") || text_lower.includes("art") || text_lower.includes("responsável"),
        emergency: text_lower.includes("descarrilamento") || text_lower.includes("adubo") || text_lower.includes("adubação"),
        noise: text_lower.includes("nbr 10.151") || text_lower.includes("estrato") || text_lower.includes("emergente"),
        schedule: !text_lower.includes("15 dias") || !text_lower.includes("supressão"),
        budget: !(text_lower.includes("sinapi") && text_lower.includes("frota própria")) && !text_lower.includes("química")
      });
    } catch (e) {
      console.error(e);
      setError("Erro ao carregar análise preditiva do documento.");
    } finally {
      loadOp.finish();
    }
  };

  useEffect(() => {
    if (selectedFile) {
      const cached = getDocumentAnalysis(selectedFile);
      if (cached?.predictive) {
        setBaselineData(cached.predictive);
        return;
      }
      loadAnalysis(selectedFile);
    }
  }, [selectedFile]);

  if (textDocs.length === 0) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Análise Preditiva</h1>
          <p className="page-subtitle">Simule impactos de melhorias na proposta e estime probabilidade de aprovação.</p>
        </div>
        <EmptyState
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  // Check if a feature is naturally in the document (already compliant)
  const isDocCompliant = (key) => {
    if (!baselineData) return false;
    
    // Scan drivers from baseline API response
    const driverMap = isAgro ? {
      geotechnical: "Manejo de Sombreamento e Podas",
      team: "Habilitação da Equipe (Eng. Florestal)",
      emergency: "Plano de Nutrição de Solo",
      noise: "Classificação de Consórcio Botânico",
      schedule: "Inconsistência de Espaçamento",
      budget: "Contradição de Insumos"
    } : {
      geotechnical: "Monitoramento Geotécnico Avançado",
      team: "Habilitação da Equipe (PRAD)",
      emergency: "Plano de Emergência Ferroviário (PAE)",
      noise: "Aderência Acústica (NBR 10.151)",
      schedule: "Inconsistência de Cronograma",
      budget: "Contradição Orçamentária"
    };

    const targetName = driverMap[key];
    const foundDriver = baselineData.drivers.find(d => d.name === targetName);
    
    if (key === "schedule" || key === "budget") {
      return !foundDriver;
    }
    return foundDriver ? foundDriver.positive : false;
  };

  // Re-calculate local state on checkbox toggles
  const calculateCurrentState = () => {
    if (!baselineData) return { score: 0, drivers: [], liabilities: [] };

    let score = 40;
    const drivers = [];

    if (isAgro) {
      // 1. Shade / Pruning
      if (simulations.geotechnical) {
        score += 20;
        drivers.push({
          name: "Manejo de Sombreamento e Podas",
          impact: 20,
          positive: true,
          reason: "Protocolo técnico de podas periódicas garante a luminosidade necessária para o sub-bosque."
        });
      } else {
        drivers.push({
          name: "Sombreamento Descontrolado",
          impact: 0,
          positive: false,
          reason: "Ausência de plano de podas de condução de luz coloca em risco espécies de estratos inferiores."
        });
      }

      // 2. Team experience
      if (simulations.team) {
        score += 20;
        drivers.push({
          name: "Habilitação da Equipe (Eng. Florestal)",
          impact: 20,
          positive: true,
          reason: "Responsável técnico florestal habilitado e registro de ART inclusos na implantação."
        });
      } else {
        drivers.push({
          name: "Comprovação de Equipe Omissa",
          impact: -10,
          positive: false,
          reason: "Ausência de coordenador técnico florestal especializado para assinar o PRAD/SAF."
        });
      }

      // 3. Nutrition
      if (simulations.emergency) {
        score += 20;
        drivers.push({
          name: "Plano de Nutrição de Solo",
          impact: 20,
          positive: true,
          reason: "Uso de adubação orgânica e cobertura morta constante garante fertilidade e umidade."
        });
      } else {
        score -= 15;
        drivers.push({
          name: "Omissão de Protocolo Nutritivo",
          impact: -15,
          positive: false,
          reason: "Falta de plano de adubação orgânica de fundação e proteção de cobertura de solo."
        });
      }

      // 4. Consórcio
      if (simulations.noise) {
        score += 10;
        drivers.push({
          name: "Classificação de Consórcio Botânico",
          impact: 10,
          positive: true,
          reason: "Distribuição sucessional adequada por estratificação de luz das espécies vegetais."
        });
      } else {
        score -= 10;
        drivers.push({
          name: "Consórcio Sucessional Indefinido",
          impact: -10,
          positive: false,
          reason: "Falta de tabela indicativa de estratos (alto, médio, baixo) e ciclos sucessoriais."
        });
      }

      // 5. Spacing contradiction
      if (!simulations.schedule) {
        score -= 10;
        drivers.push({
          name: "Inconsistência de Espaçamento",
          impact: -10,
          positive: false,
          reason: "Divergência de densidade recomendada de plantas em diferentes capítulos da proposta."
        });
      }

      // 6. Insumos contradiction
      if (!simulations.budget) {
        score -= 10;
        drivers.push({
          name: "Contradição de Insumos",
          impact: -10,
          positive: false,
          reason: "Previsão de agroquímicos sintéticos diverge da diretriz agroecológica orgânica do edital."
        });
      }
    } else {
      // Standard industrial / PGR
      if (simulations.geotechnical) {
        score += 20;
        drivers.push({
          name: "Monitoramento Geotécnico Avançado",
          impact: 20,
          positive: true,
          reason: "Uso de inclinômetros e piezômetros telemétricos reduz riscos de deslizamento de taludes."
        });
      } else {
        drivers.push({
          name: "Monitoramento Geotécnico Simples",
          impact: 0,
          positive: false,
          reason: "Inspeção apenas visual limita a capacidade de predição de sinistros."
        });
      }

      if (simulations.team) {
        score += 20;
        drivers.push({
          name: "Habilitação da Equipe (PRAD)",
          impact: 20,
          positive: true,
          reason: "Diploma e ART do Eng. João da Silva preenchem os requisitos de pontuação técnica."
        });
      } else {
        drivers.push({
          name: "Comprovação de Equipe Omissa",
          impact: -10,
          positive: false,
          reason: "Falta de certificação específica em PRAD do responsável florestal."
        });
      }

      if (simulations.emergency) {
        score += 20;
        drivers.push({
          name: "Plano de Emergência Ferroviário (PAE)",
          impact: 20,
          positive: true,
          reason: "Protocolo para descarrilamento de carga perigosa e integração externa."
        });
      } else {
        score -= 15;
        drivers.push({
          name: "Omissão de Cenário Crítico",
          impact: -15,
          positive: false,
          reason: "PAE omitiu o protocolo para descarrilamento ferroviário de carga."
        });
      }

      if (simulations.noise) {
        score += 10;
        drivers.push({
          name: "Aderência Acústica (NBR 10.151)",
          impact: 10,
          positive: true,
          reason: "Previsão metodológica para monitoramento de ruídos urbanos."
        });
      } else {
        score -= 10;
        drivers.push({
          name: "Metodologia de Ruído Indefinida",
          impact: -10,
          positive: false,
          reason: "Omissão da frequência de medições na NBR 10.151."
        });
      }

      if (!simulations.budget) {
        score -= 10;
        drivers.push({
          name: "Contradição Orçamentária",
          impact: -10,
          positive: false,
          reason: "Alegação de frota própria conflita com previsão de aluguel de retroescavadeiras Sinapi."
        });
      }

      if (!simulations.schedule) {
        score -= 10;
        drivers.push({
          name: "Inconsistência de Cronograma",
          impact: -10,
          positive: false,
          reason: "Prazo de 15 dias de supressão no texto diverge dos 45 dias no cronograma macro."
        });
      }
    }

    const final_score = Math.max(5, Math.min(98, score));

    // Dynamic liabilities probabilities
    const liabilities = isAgro ? [
      {
        phase: "Implantação (Mês 1)",
        risk: "Morte Prematura de Mudas",
        probability: !simulations.emergency ? 65 : 15,
        reason: "Falta de adubação de fundação e cobertura morta gera estresse hídrico e perda nutricional precoce."
      },
      {
        phase: "Manejo (Mês 6)",
        risk: "Perda de Produção por Estiolamento",
        probability: !simulations.geotechnical ? 70 : 10,
        reason: "Sombreamento excessivo impede o desenvolvimento de espécies heliófilas do consórcio."
      },
      {
        phase: "Homologação (Imediato)",
        risk: "Rejeição do Plano de Manejo",
        probability: !simulations.team ? 80 : 5,
        reason: "Ausência de engenheiro florestal responsável técnico habilitado para certificar a agrofloresta."
      }
    ] : [
      {
        phase: "Instalação (Mês 2)",
        risk: "Embargo da Obra por Ruído",
        probability: !simulations.noise ? 65 : 15,
        reason: "Ausência de protocolo periódico de medição de ruído enseja denúncia de vizinhos e ação civil pública."
      },
      {
        phase: "Operação (Mês 6)",
        risk: "Multa do Órgão Ambiental (IBAMA)",
        probability: !simulations.emergency ? 70 : 10,
        reason: "Falta de plano de contingência para descarrilamento gera autuação gravíssima na obtenção da LO."
      },
      {
        phase: "Homologação (Imediato)",
        risk: "Desclassificação da Licitação",
        probability: !simulations.team ? 80 : 5,
        reason: "Não comprovação técnica de Engenheiro Florestal especializado em PRAD com ART técnica."
      }
    ];

    return {
      score: final_score,
      drivers,
      liabilities
    };
  };

  const current = calculateCurrentState();
  const baselineScore = baselineData ? baselineData.win_probability : 0;
  const scoreDiff = current.score - baselineScore;

  const buildWriterPrompt = () => {
    const topics = [];
    if (simulations.geotechnical && !isDocCompliant("geotechnical")) {
      topics.push(isAgro
        ? "capítulo de manejo de sombreamento e podas semestrais no consórcio agroflorestal"
        : "capítulo de instrumentação geotécnica com inclinômetros e piezômetros em taludes críticos");
    }
    if (simulations.team && !isDocCompliant("team")) {
      topics.push("capítulo de qualificação técnica com engenheiro florestal responsável, formação e ART");
    }
    if (simulations.emergency && !isDocCompliant("emergency")) {
      topics.push(isAgro
        ? "capítulo de nutrição vegetal e adubação orgânica no SAF"
        : "capítulo de plano de emergência ferroviário para descarrilamento com carga perigosa");
    }
    if (simulations.noise && !isDocCompliant("noise")) {
      topics.push(isAgro
        ? "capítulo de classificação botânica por estratos sucessionais"
        : "capítulo de metodologia acústica conforme ABNT NBR 10.151");
    }
    if (simulations.schedule && !isDocCompliant("schedule")) {
      topics.push(isAgro
        ? "harmonização de espaçamento de plantio no SAF"
        : "harmonização de prazos de supressão vegetal entre capítulos e cronograma");
    }
    if (simulations.budget && !isDocCompliant("budget")) {
      topics.push(isAgro
        ? "compatibilização de custos de insumos agrícolas"
        : "esclarecimento de frota própria versus locação complementar com referência Sinapi");
    }
    if (!topics.length) return null;
    return `Com base no documento atual, redija os seguintes adendos técnicos integrados ao texto existente, em linguagem formal para licitação pública: ${topics.join("; ")}. Mantenha coerência com o restante da proposta e cite normas quando aplicável.`;
  };

  const handleOpenInWriter = async () => {
    const prompt = buildWriterPrompt();
    if (!prompt) {
      showToast("Ative melhorias pendentes no simulador para gerar texto com IA.", "warning");
      return;
    }
    if (!setWritingContext || !setTab) {
      showToast("Assistente de redação indisponível nesta tela.", "error");
      return;
    }
    try {
      const text = await fetchDocumentText(selectedFile);
      setWritingContext({ filename: selectedFile, text, prompt, tone: "tecnico" });
      setTab("writer");
    } catch (e) {
      showToast("Não foi possível carregar o documento: " + e.message, "error");
    }
  };

  // Apply fixes physically to the document
  const handleApplyFixes = async () => {
    saveOp.start();
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      let text = await fetchDocumentText(selectedFile);
      let updatedText = text;
      
      if (simulations.geotechnical && !isDocCompliant("geotechnical")) {
        if (isAgro) {
          updatedText += "\n\nCAPÍTULO 1 (ADENDO DE MANEJO): O manejo do consórcio agroflorestal (SAF) contemplará podas semestrais seletivas da copa das árvores de rápido crescimento (estrato alto e emergente) para garantir a incidência de luminosidade solar adequada às plantas do sub-bosque.";
        } else {
          updatedText += "\n\nCAPÍTULO 1 (ADENDO DE INSTRUMENTAÇÃO GEOTÉCNICA):\nPara fins de aprimoramento operacional e conformidade, a metodologia de monitoramento geotécnico de taludes incluirá a instalação de inclinômetros digitais e piezômetros nas seções críticas de corte e aterro, possibilitando leituras e monitoramento telemétrico contínuo em tempo real.";
        }
      }
      
      if (simulations.team && !isDocCompliant("team")) {
        updatedText += "\n\nCAPÍTULO 2 (ADENDO DE QUALIFICAÇÃO TÉCNICA):\nA qualificação técnica e coordenação da implantação está sob a responsabilidade do Engenheiro Florestal João da Silva, formado pela UFPR (2021), devidamente credenciado junto ao conselho profissional e registrado sob a guia de recolhimento de ART número 2026/4412.";
      }
      
      if (simulations.emergency && !isDocCompliant("emergency")) {
        if (isAgro) {
          updatedText += "\n\nCAPÍTULO 3 (ADENDO DE NUTRIÇÃO VEGETAL): O plano de implantação prevê a adubação orgânica de fundação utilizando adubo curtido e biofertilizante foliar. Adicionalmente, será mantida cobertura morta permanente nas linhas de plantio para retenção de umidade e aporte de matéria orgânica.";
        } else {
          updatedText += "\n\nCAPÍTULO 3 (ADENDO DE PLANO DE EMERGÊNCIA):\nFica estabelecido o protocolo específico de resposta rápida para descarrilamento ferroviário de carga perigosa, contemplando: 1) Sinalização de emergência em raio de 1km; 2) Acionamento imediato do trem de socorro da ferrovia; 3) Contenção física de vagões com barreiras mecânicas; 4) Integração operacional direta com SAMU, Corpo de Bombeiros e Defesa Civil local.";
        }
      }
      
      if (simulations.noise && !isDocCompliant("noise")) {
        if (isAgro) {
          updatedText += "\n\nCAPÍTULO 2 (ADENDO DE CLASSIFICAÇÃO BOTÂNICA): Anexa-se a tabela sucessional de consórcio contendo a especificação botânica de mudas por estratos: 1) Emergente (eucalipto/pinus); 2) Alto (ingá/frutíferas); 3) Médio (café/cacau); 4) Baixo (hortaliças/leguminosas), alinhando seus ciclos de vida.";
        } else {
          updatedText += "\n\nCAPÍTULO 2 (ADENDO DE METODOLOGIA ACÚSTICA):\nO monitoramento acústico das frentes de obra lindeiras a áreas urbanas seguirá as diretrizes e parâmetros de ensaio preconizados pela norma ABNT NBR 10.151, com relatórios quinzenais e aferições periódicas por decibelímetros do tipo 1 devidamente aferidos.";
        }
      }
      
      if (simulations.schedule && !isDocCompliant("schedule")) {
        if (isAgro) {
          updatedText += "\n\nCAPÍTULO 2 (ADENDO DE ESPAÇAMENTO): Fica harmonizado o espaçamento de plantio do SAF em fileiras duplas de 4m x 2m x 1m, eliminando as ambiguidades de densidade encontradas nas seções de implantação e financeiro.";
        } else {
          updatedText = updatedText.replace(/15 dias nas frentes pioneiras/g, "45 dias nas frentes pioneiras (alinhando-se aos ciclos de supressão ambiental)");
        }
      }
      
      if (simulations.budget && !isDocCompliant("budget")) {
        if (isAgro) {
          updatedText += "\n\nCAPÍTULO 4 (ADENDO DE CUSTOS): Todos os custos de fertilização orgânica foram unificados e compatibilizados com o cronograma de insumos agrícolas da planilha.";
        } else {
          updatedText = updatedText.replace(/toda a movimentação será realizada com frota própria da contratada/g, "a movimentação será realizada prioritariamente com frota própria, contando com aluguel e locação complementar regulados sob parâmetros Sinapi (Código 88316)");
        }
      }

      await saveDocumentText(selectedFile, updatedText);
      setSaveSuccess(true);
      saveOp.finish();
      await loadAnalysis(selectedFile);
    } catch (e) {
      console.error(e);
      setError("Erro ao aplicar as correções físicas no documento.");
      saveOp.finish();
    } finally {
      setIsSaving(false);
    }
  };

  const getScoreColor = (scoreVal) => {
    if (scoreVal < 50) return "hsl(var(--status-error))";
    if (scoreVal < 80) return "hsl(var(--status-warning))";
    return "hsl(var(--status-success))";
  };

  const getScoreText = (scoreVal) => {
    if (scoreVal < 50) return "Aderência Crítica";
    if (scoreVal < 80) return "Aderência Parcial";
    return "Aderência Elevada";
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Análise Preditiva</h1>
        <p className="page-subtitle">
          {isAgro 
            ? "Veja a chance de aprovação do SAF e simule melhorias agroecológicas." 
            : "Estime a chance de aprovação da proposta e teste o efeito de cada correção."}
        </p>
      </div>

      <PageGuide
        {...MODULE_GUIDES.predictive}
        activeStep={baselineData ? 2 : selectedFile ? 1 : 0}
      />

      <div className="doc-select-bar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexGrow: 1 }}>
          <FileText style={{ color: "hsl(var(--accent-purple))" }} size={20} />
          <span style={{ fontSize: "14px", fontWeight: 600 }}>Proposta Técnica / Edital:</span>
          <select 
            className="form-select" 
            style={{ maxWidth: "320px" }}
            value={selectedFile}
            onChange={(e) => setSelectedFile(e.target.value)}
            disabled={loadOp.loading || isSaving}
          >
            {textDocs.map((doc) => (
              <option key={doc.filename} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>
        <div style={{ fontSize: "12px", color: "hsl(var(--text-muted))" }}>
          {isAgro ? "Mapeado Domínio: SAF / Agroflorestal" : "Mapeado Domínio: PGR / Ferroviário"}
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderLeft: "4px solid hsl(var(--status-error))", marginBottom: "20px", padding: "12px 20px" }}>
          <p style={{ color: "hsl(var(--status-error))", fontSize: "14px", fontWeight: 500 }}>{error}</p>
        </div>
      )}

      {(loadOp.loading || loadOp.elapsedMs != null) && (
        <OperationProgress
          loading={loadOp.loading}
          elapsedMs={loadOp.elapsedMs}
          remainingMs={loadOp.remainingMs}
          elapsedSoFar={loadOp.elapsedSoFar}
          progress={loadOp.progress}
          message="Calculando matriz de riscos preditivos..."
          onDismiss={loadOp.clearElapsed}
          labelDone="Análise carregada em"
        />
      )}

      {(saveOp.loading || saveOp.elapsedMs != null) && (
        <OperationProgress
          variant="compact"
          loading={saveOp.loading}
          elapsedMs={saveOp.elapsedMs}
          remainingMs={saveOp.remainingMs}
          elapsedSoFar={saveOp.elapsedSoFar}
          progress={saveOp.progress}
          message="Aplicando correções no documento..."
          onDismiss={saveOp.clearElapsed}
          labelDone="Correções aplicadas em"
        />
      )}

      {baselineData ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: "24px" }}>
          
          {/* LEFT SIDE: Score Gauge and Simulator */}
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            
            {/* Probability Score Card */}
            <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative", overflow: "hidden" }}>
              <div style={{ position: "absolute", top: 12, right: 12 }}>
                <HelpCircle size={16} style={{ color: "hsl(var(--text-muted))", cursor: "help" }} title="A probabilidade de habilitação é estimada com base na conformidade de requisitos, adequação de equipe técnica e penalidades por contradições textuais encontradas." />
              </div>
              
              <h3 className="card-title" style={{ width: "100%", justifyContent: "center", marginBottom: "24px" }}>
                Probabilidade de Habilitação
              </h3>

              {/* SVG Gauge */}
              <div className="svg-chart-container" style={{ width: "200px", height: "200px" }}>
                <svg width="200" height="200" viewBox="0 0 200 200">
                  <circle 
                    cx="100" 
                    cy="100" 
                    r="80" 
                    fill="none" 
                    stroke="rgba(255,255,255,0.05)" 
                    strokeWidth="12" 
                  />
                  <circle 
                    cx="100" 
                    cy="100" 
                    r="80" 
                    fill="none" 
                    stroke={getScoreColor(current.score)} 
                    strokeWidth="12" 
                    strokeDasharray="502"
                    strokeDashoffset={502 - (502 * current.score) / 100}
                    strokeLinecap="round"
                    style={{ transition: "stroke-dashoffset 0.8s ease, stroke 0.8s ease" }}
                    transform="rotate(-90 100 100)"
                  />
                </svg>
                <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <span style={{ fontSize: "38px", fontWeight: 800, fontFamily: "Outfit", color: "hsl(var(--text-primary))", textShadow: "0 0 10px rgba(255,255,255,0.1)" }}>
                    {current.score}%
                  </span>
                  <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", color: getScoreColor(current.score), marginTop: "2px" }}>
                    {getScoreText(current.score)}
                  </span>
                </div>
              </div>

              {scoreDiff !== 0 && (
                <div style={{ marginTop: "16px", background: scoreDiff > 0 ? "hsla(142, 70%, 45%, 0.1)" : "hsla(0, 84%, 60%, 0.1)", border: `1px solid ${scoreDiff > 0 ? "hsla(142, 70%, 45%, 0.2)" : "hsla(0, 84%, 60%, 0.2)"}`, padding: "6px 12px", borderRadius: "20px", display: "flex", alignItems: "center", gap: "6px" }}>
                  {scoreDiff > 0 ? (
                    <>
                      <TrendingUp size={14} style={{ color: "hsl(var(--status-success))" }} />
                      <span style={{ fontSize: "12px", fontWeight: 600, color: "hsl(var(--status-success))" }}>
                        +{scoreDiff}% em relação ao texto original ({baselineScore}%)
                      </span>
                    </>
                  ) : (
                    <>
                      <TrendingDown size={14} style={{ color: "hsl(var(--status-error))" }} />
                      <span style={{ fontSize: "12px", fontWeight: 600, color: "hsl(var(--status-error))" }}>
                        {scoreDiff}% em relação ao texto original ({baselineScore}%)
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Simulator Card */}
            <div className="card">
              <h3 className="card-title">
                <Wrench size={18} style={{ color: "hsl(var(--accent-cyan))" }} />
                Simulador de Melhoria Contínua
              </h3>
              <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", marginBottom: "20px" }}>
                Habilite as correções sugeridas para estimar a melhoria na probabilidade técnica da proposta.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                {/* 1. Geotechnical / Shade Pruning */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Manejo de Sombreamento e Podas" : "Instrumentação Geotécnica Ativa"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      {isAgro ? "Previsão de podas periódicas para entrada de luz (+20%)" : "Previsão de inclinômetros digitais e piezômetros (+20%)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("geotechnical") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.geotechnical}
                        disabled={isDocCompliant("geotechnical")}
                        onChange={(e) => setSimulations({ ...simulations, geotechnical: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                {/* 2. Team */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Habilitação da Equipe (Eng. Florestal)" : "Qualificação da Equipe em PRAD"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      Diploma e ART de responsável técnico formado pela UFPR (+20%)
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("team") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.team}
                        disabled={isDocCompliant("team")}
                        onChange={(e) => setSimulations({ ...simulations, team: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                {/* 3. Emergency / Nutrition */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Plano de Nutrição de Solo" : "Protocolo de Descarrilamento"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      {isAgro ? "Protocolo de adubação orgânica e cobertura morta (+20%)" : "Procedimentos críticos e integração no PAE (+20%)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("emergency") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.emergency}
                        disabled={isDocCompliant("emergency")}
                        onChange={(e) => setSimulations({ ...simulations, emergency: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                {/* 4. Noise / Consórcio */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Classificação de Consórcio Botânico" : "Metodologia Acústica (NBR 10.151)"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      {isAgro ? "Tabela sucessional e estratificação de espécies (+10%)" : "Frequência e pontos de ruído georreferenciados (+10%)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("noise") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.noise}
                        disabled={isDocCompliant("noise")}
                        onChange={(e) => setSimulations({ ...simulations, noise: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                {/* 5. Schedule */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Correção do Cronograma Geral" : "Correção do Cronograma de Supressão"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      {isAgro ? "Sincronizar datas de plantio e fases operacionais (+10%)" : "Unificar prazo de 15 vs 45 dias no texto (+10%)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("schedule") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.schedule}
                        disabled={isDocCompliant("schedule")}
                        onChange={(e) => setSimulations({ ...simulations, schedule: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                {/* 6. Budget */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "10px 14px", borderRadius: "8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", maxWidth: "80%" }}>
                    <span style={{ fontSize: "13px", fontWeight: 600 }}>
                      {isAgro ? "Resolução de Custos de Insumos" : "Resolução de Ambiguidade de Frota"}
                    </span>
                    <span style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>
                      {isAgro ? "Evitar contradição de fertilizantes na planilha (+10%)" : "Esclarecer frota própria vs aluguel complementar (+10%)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isDocCompliant("budget") && <span style={{ fontSize: "10px", color: "hsl(var(--status-success))", fontWeight: 600 }}>Original</span>}
                    <label className="switch">
                      <input 
                        type="checkbox"
                        checked={simulations.budget}
                        disabled={isDocCompliant("budget")}
                        onChange={(e) => setSimulations({ ...simulations, budget: e.target.checked })}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>
              </div>

              {scoreDiff > 0 && (
                <div style={{ marginTop: "20px", borderTop: "1px solid hsl(var(--border-light))", paddingTop: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  <button 
                    className="btn btn-primary" 
                    style={{ width: "100%", gap: "8px" }}
                    onClick={handleApplyFixes}
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <span>Gravando alterações...</span>
                    ) : (
                      <>
                        <Sparkles size={16} />
                        Aplicar correções no documento
                      </>
                    )}
                  </button>
                  {setWritingContext && setTab && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ width: "100%", gap: "8px" }}
                      onClick={handleOpenInWriter}
                    >
                      <FileText size={16} />
                      Redigir correções com IA
                    </button>
                  )}
                  {saveSuccess && (
                    <p style={{ color: "hsl(var(--status-success))", fontSize: "12px", fontWeight: 500, marginTop: "8px", textAlign: "center" }}>
                      ✔ Texto do documento atualizado e reanalisado com sucesso!
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: Drivers and Liabilities Timeline */}
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            
            {/* Drivers list */}
            <div className="card">
              <h3 className="card-title">
                <TrendingUp size={18} style={{ color: "hsl(var(--accent-purple))" }} />
                Fatores e Drivers de Avaliação
              </h3>
              <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", marginBottom: "20px" }}>
                Identificação de vetores positivos e desqualificadores que determinam a probabilidade final.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {current.drivers.map((drv, idx) => (
                  <div 
                    key={idx} 
                    style={{ 
                      display: "flex", 
                      alignItems: "start", 
                      gap: "12px", 
                      paddingBottom: idx === current.drivers.length - 1 ? 0 : "16px",
                      borderBottom: idx === current.drivers.length - 1 ? "none" : "1px solid hsl(var(--border-light))" 
                    }}
                  >
                    <div style={{ 
                      background: drv.positive ? "hsla(142, 70%, 45%, 0.1)" : "hsla(0, 84%, 60%, 0.1)", 
                      padding: "8px", 
                      borderRadius: "8px", 
                      color: drv.positive ? "hsl(var(--status-success))" : "hsl(var(--status-error))",
                      marginTop: "2px" 
                    }}>
                      {drv.positive ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                    </div>
                    <div style={{ flexGrow: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <h4 style={{ fontSize: "14px", fontWeight: 600 }}>{drv.name}</h4>
                        <span 
                          style={{ 
                            fontSize: "12px", 
                            fontWeight: 700, 
                            color: drv.positive ? "hsl(var(--status-success))" : "hsl(var(--status-error))"
                          }}
                        >
                          {drv.impact > 0 ? `+${drv.impact}%` : `${drv.impact}%`}
                        </span>
                      </div>
                      <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", marginTop: "4px" }}>
                        {drv.reason}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Projected Liabilities Timeline */}
            <div className="card">
              <h3 className="card-title">
                <Clock size={18} style={{ color: "hsl(var(--status-warning))" }} />
                Projeção de Passivos Futuros e Riscos
              </h3>
              <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", marginBottom: "20px" }}>
                Eventos e passivos potenciais previstos em fases subsequentes caso os requisitos não sejam adequadamente descritos.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "16px", position: "relative" }}>
                <div style={{ 
                  position: "absolute", 
                  left: "7px", 
                  top: "10px", 
                  bottom: "10px", 
                  width: "2px", 
                  background: "rgba(255,255,255,0.05)" 
                }}></div>

                {current.liabilities.map((liab, idx) => (
                  <div key={idx} style={{ display: "flex", gap: "16px", position: "relative", zIndex: 1 }}>
                    <div style={{ 
                      width: "16px", 
                      height: "16px", 
                      borderRadius: "50%", 
                      background: liab.probability > 50 ? "hsl(var(--status-error))" : liab.probability > 20 ? "hsl(var(--status-warning))" : "hsl(var(--status-success))",
                      border: "3px solid hsl(var(--bg-card))",
                      marginTop: "2px",
                      flexShrink: 0
                    }}></div>
                    
                    <div style={{ flexGrow: 1, background: "rgba(255,255,255,0.01)", border: "1px solid hsl(var(--border-light))", padding: "14px", borderRadius: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 700, color: "hsl(var(--accent-cyan))", textTransform: "uppercase" }}>
                          {liab.phase}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <span style={{ fontSize: "12px", fontWeight: 700, color: liab.probability > 50 ? "hsl(var(--status-error))" : "hsl(var(--status-warning))" }}>
                            {liab.probability}% de probabilidade
                          </span>
                        </div>
                      </div>
                      <h4 style={{ fontSize: "13px", fontWeight: 600, color: "hsl(var(--text-primary))" }}>
                        {liab.risk}
                      </h4>
                      <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginTop: "4px", lineHeight: "1.4" }}>
                        {liab.reason}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: "40px", textAlign: "center" }}>
          <Info size={32} style={{ color: "hsl(var(--text-muted))", margin: "0 auto 16px" }} />
          <p style={{ color: "hsl(var(--text-secondary))" }}>Selecione um documento acima para exibir a estimativa preditiva.</p>
        </div>
      )}
    </div>
  );
}
