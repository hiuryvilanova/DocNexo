import React from "react";
import { FileText, Sparkles } from "lucide-react";
import { getSuggestionSourceLabel, splitSuggestionHighlight } from "../utils/chatTypeahead";

export default function ChatTypingSuggestions({
  suggestions,
  query,
  highlightIndex,
  onSelect,
  onHighlight,
  visible,
}) {
  if (!visible || !suggestions?.length) return null;

  return (
    <div className="chat-typeahead" role="listbox" id="chat-typeahead-list" aria-label="Sugestões de pergunta">
      <div className="chat-typeahead-header">
        <Sparkles size={12} aria-hidden />
        <span>
          {query.trim()
            ? "Sugestões com base nos seus documentos"
            : "Perguntas sugeridas para este projeto"}
        </span>
      </div>
      <ul className="chat-typeahead-list">
        {suggestions.map((item, index) => {
          const active = index === highlightIndex;
          const parts = splitSuggestionHighlight(item.text, query);
          return (
            <li key={`${item.text}-${index}`}>
              <button
                type="button"
                role="option"
                aria-selected={active}
                className={`chat-typeahead-item${active ? " chat-typeahead-item--active" : ""}`}
                onMouseEnter={() => onHighlight(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(item);
                }}
              >
                <span className="chat-typeahead-text">
                  {parts.map((p, i) =>
                    p.match ? (
                      <mark key={i} className="chat-typeahead-mark">
                        {p.part}
                      </mark>
                    ) : (
                      <span key={i}>{p.part}</span>
                    )
                  )}
                </span>
                <span className="chat-typeahead-meta">
                  {item.filename && (
                    <span className="chat-typeahead-file" title={item.filename}>
                      <FileText size={10} aria-hidden />
                      {item.filename}
                    </span>
                  )}
                  <span className="chat-typeahead-source">{getSuggestionSourceLabel(item.source)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="chat-typeahead-hint">
        <kbd>↑</kbd><kbd>↓</kbd> navegar · <kbd>Tab</kbd> ou clique preenche · <kbd>Enter</kbd> envia a selecionada
      </p>
    </div>
  );
}
