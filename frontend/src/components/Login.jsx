import React, { useState } from "react";
import {
  User, Lock, ArrowRight, Shield, FileSearch,
  GitCompare, Sparkles, AlertCircle, CheckCircle2,
} from "lucide-react";
import { loginUser, registerUser } from "../utils/api";

const FEATURES = [
  {
    icon: FileSearch,
    tone: "purple",
    title: "Auditoria inteligente",
    desc: "Detecte lacunas e inconsistências em editais e propostas técnicas.",
  },
  {
    icon: GitCompare,
    tone: "cyan",
    title: "Comparação de versões",
    desc: "Acompanhe mudanças entre revisões com análise de impacto.",
  },
  {
    icon: Sparkles,
    tone: "blue",
    title: "Chat com documentos",
    desc: "Pergunte aos seus arquivos e receba respostas com evidências.",
  },
];

export default function Login({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const switchMode = (register) => {
    setIsRegister(register);
    setError("");
    setSuccessMsg("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!username.trim() || !password.trim()) {
      setError("Por favor, preencha todos os campos.");
      return;
    }

    if (isRegister && password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    if (isRegister && password.length < 8) {
      setError("A senha deve ter pelo menos 8 caracteres.");
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await registerUser(username, password);
        setSuccessMsg("Conta criada! Faça login para continuar.");
        setIsRegister(false);
        setPassword("");
        setConfirmPassword("");
      } else {
        const data = await loginUser(username, password);
        onLoginSuccess(data.token, data.user, data.projects);
      }
    } catch (err) {
      setError(err.message || "Ocorreu um erro. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Painel esquerdo — branding */}
      <aside className="login-hero" aria-hidden="false">
        <div className="login-orb login-orb--purple" />
        <div className="login-orb login-orb--cyan" />

        <div className="login-hero-content">
          <div className="login-hero-brand">
            <div className="logo-icon">D</div>
            <span className="logo-text" style={{ fontSize: "28px" }}>DocNexo</span>
          </div>

          <h1 className="login-hero-title">
            Inteligência documental para licitações e relatórios técnicos
          </h1>
          <p className="login-hero-subtitle">
            Compare editais, gere matrizes de conformidade e audite propostas com o apoio de IA — tudo em um só lugar.
          </p>

          <div className="login-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="login-feature">
                <div className={`login-feature-icon login-feature-icon--${f.tone}`}>
                  <f.icon size={18} />
                </div>
                <div>
                  <h4>{f.title}</h4>
                  <p>{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Painel direito — formulário */}
      <main className="login-panel">
        <div className="login-card">
          <div className="login-card-header">
            <h2>{isRegister ? "Criar conta" : "Bem-vindo de volta"}</h2>
            <p>
              {isRegister
                ? "Comece a auditar seus documentos em minutos"
                : "Entre para acessar seus projetos e documentos"}
            </p>
          </div>

          <div className="login-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              className={`login-tab ${!isRegister ? "active" : ""}`}
              onClick={() => switchMode(false)}
              aria-selected={!isRegister}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              className={`login-tab ${isRegister ? "active" : ""}`}
              onClick={() => switchMode(true)}
              aria-selected={isRegister}
            >
              Cadastrar
            </button>
          </div>

          {error && (
            <div className="login-alert login-alert--error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="login-alert login-alert--success" role="status">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="login-username">Usuário</label>
              <div className="login-input-wrap">
                <User size={17} />
                <input
                  id="login-username"
                  type="text"
                  placeholder="seu.usuario"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Senha</label>
              <div className="login-input-wrap">
                <Lock size={17} />
                <input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                />
              </div>
            </div>

            {isRegister && (
              <div className="login-field">
                <label htmlFor="login-confirm">Confirmar senha</label>
                <div className="login-input-wrap">
                  <Lock size={17} />
                  <input
                    id="login-confirm"
                    type="password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={loading}
                    autoComplete="new-password"
                  />
                </div>
              </div>
            )}

            <button type="submit" className="login-submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="login-spinner" />
                  Processando...
                </>
              ) : (
                <>
                  {isRegister ? "Criar minha conta" : "Entrar na plataforma"}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          <div className="login-footer">
            <Shield size={13} />
            <span>Dados protegidos · Conformidade LGPD</span>
          </div>
        </div>
      </main>
    </div>
  );
}
