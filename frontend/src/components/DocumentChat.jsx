import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Send,
  FileText,
  Bot,
  User,
  Sparkles,
  Trash2,
  BookOpen,
  ChevronLeft,
  MessageCircle,
} from "lucide-react";
import { chatWithDocuments } from "../utils/api";
import EmptyState from "./EmptyState";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { isTextDocument } from "../utils/docHelpers";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { buildChatSuggestions, summarizeChatContext } from "../utils/chatSuggestions";
import { buildChatQuestionCorpus, filterChatTypingSuggestions } from "../utils/chatTypeahead";
import ChatTypingSuggestions from "./ChatTypingSuggestions";

const CHAT_STORAGE_KEY = "docnexo_chat_messages";

const defaultMessages = [
  {
    role: "assistant",
    content:
      "Olá! Sou o assistente do DocNexo. Faça uma pergunta em português simples e eu busco a resposta nos documentos do projeto, citando os trechos encontrados.",
    citations: [],
  },
];

function loadStoredMessages() {
  try {
    const stored = sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {
    /* ignore */
  }
  return defaultMessages;
}

function TypingIndicator() {
  return (
    <div className="chat-typing" aria-label="Gerando resposta">
      <span />
      <span />
      <span />
    </div>
  );
}

export default function DocumentChat({ documents = [], onGoDocuments, onSeedDemo, seedingDemo }) {
  const [messages, setMessages] = useState(loadStoredMessages);
  const [input, setInput] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [selectedCitation, setSelectedCitation] = useState(null);
  const chatOp = useTimedOperation(OPERATION_ESTIMATES.chat, { taskName: "Chat com documento" });
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const textDocs = useMemo(() => documents.filter(isTextDocument), [documents]);
  const suggestions = useMemo(() => buildChatSuggestions(documents), [documents]);
  const context = useMemo(() => summarizeChatContext(documents), [documents]);
  const isWelcome = messages.length === 1 && messages[0]?.role === "assistant";

  const analysisFingerprint = useMemo(
    () =>
      documents
        .map((d) => {
          const a = getDocumentAnalysis(d.filename);
          return `${d.filename}:${a?.analyzed_at || ""}:${a?.gaps?.length || 0}:${a?.revision_marks?.length || 0}`;
        })
        .join("|"),
    [documents]
  );

  const questionCorpus = useMemo(
    () => buildChatQuestionCorpus(documents),
    [documents, analysisFingerprint]
  );

  const typingSuggestions = useMemo(
    () => filterChatTypingSuggestions(questionCorpus, input, 6),
    [questionCorpus, input]
  );

  const showTypeahead =
    inputFocused && !chatOp.loading && typingSuggestions.length > 0;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, chatOp.loading, scrollToBottom]);

  useEffect(() => {
    sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const sendMessage = useCallback(
    async (rawPrompt) => {
      const prompt = (rawPrompt ?? input).trim();
      if (!prompt || chatOp.loading) return;

      setMessages((prev) => [...prev, { role: "user", content: prompt }]);
      setInput("");
      setSelectedCitation(null);
      chatOp.start();

      try {
        const res = await chatWithDocuments(prompt);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: res.answer,
            citations: res.citations || [],
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Não consegui consultar os documentos agora. Tente novamente em instantes.\n\nDetalhe: ${err.message}`,
            citations: [],
          },
        ]);
      } finally {
        chatOp.finish();
      }
    },
    [input, chatOp]
  );

  useEffect(() => {
    setHighlightIndex(0);
  }, [input, typingSuggestions.length]);

  const applySuggestion = useCallback((item, send = false) => {
    if (!item?.text) return;
    setInput(item.text);
    if (send) {
      sendMessage(item.text);
    } else {
      inputRef.current?.focus();
    }
  }, [sendMessage]);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  const handleKeyDown = (e) => {
    if (showTypeahead && typingSuggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, typingSuggestions.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setInputFocused(false);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        applySuggestion(typingSuggestions[highlightIndex], false);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (showTypeahead && typingSuggestions[highlightIndex]) {
        applySuggestion(typingSuggestions[highlightIndex], true);
      } else {
        sendMessage();
      }
    }
  };

  const handleClear = () => {
    if (messages.length <= 1) return;
    if (!window.confirm("Limpar toda a conversa? O histórico desta sessão será apagado.")) return;
    setMessages(defaultMessages);
    setSelectedCitation(null);
    sessionStorage.removeItem(CHAT_STORAGE_KEY);
    inputRef.current?.focus();
  };

  if (textDocs.length === 0) {
    return (
      <div className="chat-page">
        <header className="page-header">
          <h1 className="page-title">Chat com os Documentos</h1>
          <p className="page-subtitle">
            Pergunte em linguagem natural e receba respostas com citações dos arquivos do projeto.
          </p>
        </header>
        <EmptyState
          title="Nenhum documento para consultar"
          description="Importe edital, proposta e anexos antes de usar o chat. As respostas citam trechos reais dos arquivos."
          steps={MODULE_GUIDES.chat.steps.map((s) => `${s.label}: ${s.detail}`)}
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  return (
    <div className="chat-page">
      <header className="page-header chat-page-header">
        <div>
          <h1 className="page-title">Chat com os Documentos</h1>
          <p className="page-subtitle">
            {context.total} arquivo{context.total !== 1 ? "s" : ""} indexado
            {context.total !== 1 ? "s" : ""} · respostas com evidências dos textos do projeto
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={handleClear}
          disabled={messages.length <= 1}
          title="Limpar conversa"
        >
          <Trash2 size={12} /> Limpar conversa
        </button>
      </header>

      <div className="chat-layout">
        <section className="card chat-main" aria-label="Conversa">
          <div className="chat-context-bar">
            <BookOpen size={14} aria-hidden />
            <span>
              Consultando:{" "}
              {context.files.slice(0, 3).map((f) => f.filename).join(", ")}
              {context.files.length > 3 ? ` e mais ${context.files.length - 3}` : ""}
            </span>
          </div>

          <div className="chat-messages">
            {messages.map((msg, index) => {
              const isUser = msg.role === "user";
              return (
                <article
                  key={`${index}-${msg.role}`}
                  className={`chat-message ${isUser ? "chat-message--user" : "chat-message--bot"}`}
                >
                  <div className={`chat-avatar ${isUser ? "chat-avatar--user" : "chat-avatar--bot"}`}>
                    {isUser ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div className="chat-bubble-wrap">
                    <div className={`chat-bubble ${isUser ? "chat-bubble--user" : "chat-bubble--bot"}`}>
                      {msg.content}
                    </div>
                    {msg.citations?.length > 0 && (
                      <div className="chat-citations">
                        <span className="chat-citations-label">Fontes:</span>
                        {msg.citations.map((cit, cidx) => (
                          <button
                            key={`${cit.filename}-${cidx}`}
                            type="button"
                            className={`chat-citation-pill${selectedCitation === cit ? " chat-citation-pill--active" : ""}`}
                            onClick={() => setSelectedCitation(cit)}
                            title="Ver trecho citado"
                          >
                            <FileText size={10} aria-hidden />
                            [{cidx + 1}] {cit.filename}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {isWelcome && !chatOp.loading && suggestions.length > 0 && (
              <div className="chat-welcome-chips">
                <p className="chat-welcome-chips-label">
                  <Sparkles size={13} aria-hidden /> Comece por aqui — clique para enviar:
                </p>
                <div className="chat-welcome-chips-row">
                  {suggestions.slice(0, 3).map((sug) => (
                    <button
                      key={sug.text}
                      type="button"
                      className="chat-chip"
                      onClick={() => sendMessage(sug.text)}
                    >
                      {sug.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chatOp.loading && (
              <article className="chat-message chat-message--bot">
                <div className="chat-avatar chat-avatar--bot">
                  <Bot size={16} />
                </div>
                <div className="chat-bubble chat-bubble--bot chat-bubble--typing">
                  <TypingIndicator />
                  <span className="chat-typing-label">Buscando nos documentos…</span>
                </div>
              </article>
            )}

            {!chatOp.loading && chatOp.elapsedMs != null && (
              <p className="chat-elapsed">
                Resposta em {(chatOp.elapsedMs / 1000).toFixed(1)}s
                <button type="button" className="chat-elapsed-dismiss" onClick={chatOp.clearElapsed}>
                  ocultar
                </button>
              </p>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form className="chat-composer" onSubmit={handleSubmit}>
            <div className="chat-composer-wrap">
              <ChatTypingSuggestions
                suggestions={typingSuggestions}
                query={input}
                highlightIndex={highlightIndex}
                onSelect={(item) => applySuggestion(item, true)}
                onHighlight={setHighlightIndex}
                visible={showTypeahead}
              />
              <div className="chat-composer-inner">
                <textarea
                  ref={inputRef}
                  className="form-input chat-input"
                  rows={1}
                  placeholder="Digite sua pergunta — sugestões aparecem conforme você escreve…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => {
                    window.setTimeout(() => setInputFocused(false), 150);
                  }}
                  disabled={chatOp.loading}
                  aria-label="Sua pergunta"
                  aria-expanded={showTypeahead}
                  aria-autocomplete="list"
                  aria-controls="chat-typeahead-list"
                  autoComplete="off"
                />
              <button
                className="btn btn-primary chat-send"
                type="submit"
                disabled={chatOp.loading || !input.trim()}
                aria-label="Enviar pergunta"
              >
                <Send size={16} />
              </button>
              </div>
            </div>
            <p className="chat-composer-hint">
              <kbd>Enter</kbd> envia · <kbd>Shift</kbd>+<kbd>Enter</kbd> nova linha · sugestões contextuais enquanto digita
            </p>
          </form>
        </section>

        <aside className="chat-sidebar" aria-label="Ajuda e contexto">
          {selectedCitation ? (
            <div className="card chat-side-panel">
              <button
                type="button"
                className="chat-side-back"
                onClick={() => setSelectedCitation(null)}
              >
                <ChevronLeft size={14} /> Voltar às sugestões
              </button>
              <h3 className="card-title">
                <FileText size={16} /> Trecho citado
              </h3>
              <p className="chat-citation-file">{selectedCitation.filename}</p>
              <blockquote className="chat-citation-snippet">"{selectedCitation.snippet}"</blockquote>
              <p className="chat-side-tip">
                Este trecho foi usado como evidência na resposta. Volte ao chat e refine a pergunta se precisar de mais detalhes.
              </p>
            </div>
          ) : (
            <>
              <div className="card chat-side-panel">
                <h3 className="card-title">
                  <MessageCircle size={16} /> Como usar
                </h3>
                <ol className="chat-how-steps">
                  {MODULE_GUIDES.chat.steps.map((step) => (
                    <li key={step.label}>
                      <strong>{step.label}</strong>
                      <span>{step.detail}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="card chat-side-panel">
                <h3 className="card-title">
                  <Sparkles size={16} /> Perguntas sugeridas
                </h3>
                <p className="chat-side-desc">Clique para enviar direto ao chat.</p>
                <div className="chat-suggestion-list">
                  {suggestions.map((sug) => (
                    <button
                      key={sug.text}
                      type="button"
                      className="chat-suggestion-btn"
                      onClick={() => sendMessage(sug.text)}
                      disabled={chatOp.loading}
                    >
                      <span className="chat-suggestion-cat">{sug.category}</span>
                      <span className="chat-suggestion-text">{sug.text}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="card chat-side-panel chat-docs-panel">
                <h3 className="card-title">
                  <FileText size={16} /> Documentos indexados
                </h3>
                <ul className="chat-doc-list">
                  {context.files.map((f) => (
                    <li key={f.filename} className="chat-doc-item">
                      <span className={`badge ${f.badgeClass}`}>{f.label}</span>
                      <span className="chat-doc-name" title={f.filename}>
                        {f.filename}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
