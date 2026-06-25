import React, { useState, useEffect } from "react";
import { Settings, Shield, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { getSettings, saveSettings, checkBackendHealth } from "../utils/api";
import {
  getTaskNotifyPrefs,
  setTaskNotifyPrefs,
  ensureNotificationPermission,
  playTaskCompleteSound,
} from "../utils/taskCompleteNotify";

export default function SettingsPanel({ onSettingsChange }) {
  const [config, setConfig] = useState({
    simulationMode: true,
    ollamaUrl: "http://localhost:11434",
    ollamaModel: "llama3",
    useHuggingFace: false,
    hfToken: "",
    hfModel: "meta-llama/Meta-Llama-3-8B-Instruct"
  });

  const [backendStatus, setBackendStatus] = useState("unknown"); // "online", "offline", "checking"
  const [ollamaStatus, setOllamaStatus] = useState("unknown");
  const [notifyPrefs, setNotifyPrefs] = useState(() => getTaskNotifyPrefs());
  const [notifyPerm, setNotifyPerm] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  useEffect(() => {
    const active = getSettings();
    setConfig(active);
    testConnection(active);
  }, []);

  const testConnection = async (currentConfig) => {
    setBackendStatus("checking");
    setOllamaStatus("checking");
    
    // 1. Test FastAPI Backend
    const health = await checkBackendHealth();
    if (health.online) {
      setBackendStatus("online");
    } else {
      setBackendStatus("offline");
    }

    // 2. Test local Ollama
    if (currentConfig.ollamaUrl) {
      try {
        const res = await fetch(`${currentConfig.ollamaUrl}/api/tags`);
        if (res.ok) {
          setOllamaStatus("online");
        } else {
          setOllamaStatus("offline");
        }
      } catch (e) {
        setOllamaStatus("offline");
      }
    } else {
      setOllamaStatus("offline");
    }
  };

  const handleToggleSim = () => {
    const updated = { ...config, simulationMode: !config.simulationMode };
    setConfig(updated);
    saveSettings(updated);
    onSettingsChange();
  };

  const handleTextChange = (field, val) => {
    const updated = { ...config, [field]: val };
    setConfig(updated);
    saveSettings(updated);
    onSettingsChange();
  };

  const handleToggleHF = () => {
    const updated = { ...config, useHuggingFace: !config.useHuggingFace };
    setConfig(updated);
    saveSettings(updated);
    onSettingsChange();
  };

  const toggleNotifyPref = (key) => {
    const next = setTaskNotifyPrefs({ [key]: !notifyPrefs[key] });
    setNotifyPrefs(next);
  };

  const handleRequestNotifyPermission = async () => {
    const result = await ensureNotificationPermission();
    setNotifyPerm(typeof Notification !== "undefined" ? Notification.permission : result);
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Configurações do Sistema</h1>
        <p className="page-subtitle font-inter">Gerencie as conexões de inteligência artificial locais (Ollama), remotas (Hugging Face) e o modo de simulação.</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
        {/* Connection status panels */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div className="card">
            <h3 className="card-title"><Shield size={18} /> Status de Integração</h3>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "12px" }}>
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 600 }}>Backend DocNexo (FastAPI)</h4>
                  <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "2px" }}>Serviço de processamento de arquivos</p>
                </div>
                <div>
                  {backendStatus === "checking" && <span style={{ fontSize: "13px", color: "hsl(var(--text-muted))" }}>Testando...</span>}
                  {backendStatus === "online" && <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "hsl(var(--status-success))", fontWeight: 600, fontSize: "13px" }}><CheckCircle2 size={14} /> Conectado</span>}
                  {backendStatus === "offline" && <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "hsl(var(--status-warning))", fontWeight: 600, fontSize: "13px" }}><XCircle size={14} /> Offline</span>}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "12px" }}>
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 600 }}>Ollama Local (LLM)</h4>
                  <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "2px" }}>Modelo de IA rodando em sua máquina</p>
                </div>
                <div>
                  {ollamaStatus === "checking" && <span style={{ fontSize: "13px", color: "hsl(var(--text-muted))" }}>Testando...</span>}
                  {ollamaStatus === "online" && <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "hsl(var(--status-success))", fontWeight: 600, fontSize: "13px" }}><CheckCircle2 size={14} /> Conectado</span>}
                  {ollamaStatus === "offline" && <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "hsl(var(--text-muted))", fontWeight: 500, fontSize: "13px" }}><XCircle size={14} /> Não Detectado</span>}
                </div>
              </div>

              <button className="btn btn-secondary" style={{ width: "100%" }} onClick={() => testConnection(config)}>
                <RefreshCw size={14} /> Reavaliar Conexões
              </button>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Modo de Simulação (Offline)</h3>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "12px" }}>
              <div>
                <h4 style={{ fontSize: "14px", fontWeight: 600 }}>Ativar Modo Demonstrativo</h4>
                <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginTop: "4px", maxWidth: "260px" }}>
                  Utiliza dados pré-carregados estruturados para testar o sistema instantaneamente sem depender de APIs ou servidores externos ativos.
                </p>
              </div>
              <label className="switch">
                <input type="checkbox" checked={config.simulationMode} onChange={handleToggleSim} />
                <span className="slider"></span>
              </label>
            </div>
            <div style={{ marginTop: "16px", background: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "8px", border: "1px solid hsl(var(--border-light))" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "hsl(var(--accent-cyan))", textTransform: "uppercase" }}>Dica Técnica</span>
              <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "4px", lineHeight: "1.4" }}>
                Ao desativar a simulação, certifique-se de iniciar o backend local executando: <br />
                <code style={{ fontFamily: "monospace", color: "hsl(var(--text-primary))", background: "black", padding: "2px 4px", borderRadius: "3px", display: "inline-block", marginTop: "4px" }}>
                  python -m uvicorn main:app --reload
                </code>
              </p>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Notificações ao concluir tarefas</h3>
            <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginTop: "8px", lineHeight: 1.5 }}>
              Som, alerta na tela e notificação do sistema quando uploads, análises e outras operações terminarem.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginTop: "16px" }}>
              {[
                { key: "sound", label: "Som de conclusão", desc: "Toque curto ao finalizar" },
                { key: "toast", label: "Alerta na aplicação", desc: "Mensagem no canto da tela" },
                { key: "browser", label: "Notificação do sistema", desc: "Funciona com a aba em segundo plano" },
              ].map(({ key, label, desc }) => (
                <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <h4 style={{ fontSize: "14px", fontWeight: 600 }}>{label}</h4>
                    <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "2px" }}>{desc}</p>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(notifyPrefs[key])}
                      onChange={() => toggleNotifyPref(key)}
                    />
                    <span className="slider" />
                  </label>
                </div>
              ))}
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => playTaskCompleteSound()}>
                  Testar som
                </button>
                {notifyPerm !== "granted" && notifyPerm !== "unsupported" && (
                  <button type="button" className="btn btn-secondary btn-xs" onClick={handleRequestNotifyPermission}>
                    Permitir notificações do sistema
                  </button>
                )}
                {notifyPerm === "granted" && (
                  <span style={{ fontSize: "12px", color: "hsl(var(--status-success))", alignSelf: "center" }}>
                    Notificações do sistema ativas
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Configuration settings form */}
        <div className="card">
          <h3 className="card-title">Parâmetros das Modelagens</h3>
          <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", margin: "0 0 12px", lineHeight: 1.5 }}>
            <Shield size={12} style={{ display: "inline", marginRight: 4, verticalAlign: "-2px" }} />
            Por segurança, URL do Ollama e token Hugging Face são configurados no <strong>servidor</strong> (variáveis de ambiente).
            O navegador não envia credenciais de IA para endpoints públicos.
          </p>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                Endereço da API Ollama
              </label>
              <input
                type="text"
                className="form-input"
                value={config.ollamaUrl}
                onChange={(e) => handleTextChange("ollamaUrl", e.target.value)}
                placeholder="http://localhost:11434"
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                Modelo Local (Ollama)
              </label>
              <input
                type="text"
                className="form-input"
                value={config.ollamaModel}
                onChange={(e) => handleTextChange("ollamaModel", e.target.value)}
                placeholder="llama3"
              />
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                <span style={{ fontSize: "10px", color: "hsl(var(--text-muted))", alignSelf: "center" }}>Recomendados:</span>
                <span 
                  onClick={() => handleTextChange("ollamaModel", "llama3.2")} 
                  style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                >
                  Llama 3.2
                </span>
                <span 
                  onClick={() => handleTextChange("ollamaModel", "open-euro-llm-portuguese")} 
                  style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                >
                  OpenEuroLLM-PT
                </span>
                <span 
                  onClick={() => handleTextChange("ollamaModel", "qwen2.5:7b")} 
                  style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                >
                  Qwen 2.5
                </span>
              </div>
            </div>

            <div style={{ borderTop: "1px solid hsl(var(--border-light))", paddingTop: "16px", marginTop: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 600 }}>Hugging Face Inference API</h4>
                  <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "2px" }}>Utilizar APIs na nuvem como contingência</p>
                </div>
                <label className="switch">
                  <input type="checkbox" checked={config.useHuggingFace} onChange={handleToggleHF} />
                  <span className="slider"></span>
                </label>
              </div>

              {config.useHuggingFace && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                      Token de Acesso HF (Bearer Token)
                    </label>
                    <input
                      type="password"
                      className="form-input"
                      value={config.hfToken}
                      onChange={(e) => handleTextChange("hfToken", e.target.value)}
                      placeholder="hf_..."
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                      Modelo Hospedado (HF Repository)
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={config.hfModel}
                      onChange={(e) => handleTextChange("hfModel", e.target.value)}
                      placeholder="meta-llama/Meta-Llama-3-8B-Instruct"
                    />
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                      <span style={{ fontSize: "10px", color: "hsl(var(--text-muted))", alignSelf: "center" }}>Recomendados:</span>
                      <span 
                        onClick={() => handleTextChange("hfModel", "meta-llama/Meta-Llama-3-8B-Instruct")} 
                        style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                      >
                        Llama 3
                      </span>
                      <span 
                        onClick={() => handleTextChange("hfModel", "ruanchaves/bert-base-portuguese-cased-assin2-similarity")} 
                        style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                      >
                        Similarity PT
                      </span>
                      <span 
                        onClick={() => handleTextChange("hfModel", "stjiris/bert-large-portuguese-cased-legal-mlm-sts-v1.0")} 
                        style={{ fontSize: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid hsl(var(--border-light))", borderRadius: "4px", padding: "2px 6px", cursor: "pointer", color: "white" }}
                      >
                        Legal PT
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
