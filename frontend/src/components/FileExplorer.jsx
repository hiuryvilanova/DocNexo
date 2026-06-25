import React, { useEffect, useState } from "react";
import {
  Folder, FileText, FileSpreadsheet, ChevronRight, ArrowUp,
  HardDrive, CheckSquare, Square, FolderOpen, Import, Eye, ExternalLink,
  Search, FolderInput,
} from "lucide-react";
import {
  browseFilesystem,
  fetchFilesystemRoots,
  importFromFilesystem,
  previewLocalFile,
  revealLocalPath,
  openLocalFile,
} from "../utils/api";
import { useToast } from "./Toast";
import OperationProgress from "./OperationProgress";
import AnalysisProgressSteps from "./AnalysisProgressSteps";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";

function FileIcon({ name, importable }) {
  const ext = name.split(".").pop()?.toLowerCase();
  if (["xlsx", "xls", "csv"].includes(ext)) {
    return <FileSpreadsheet size={16} style={{ color: "hsl(var(--accent-cyan))", flexShrink: 0 }} />;
  }
  return (
    <FileText
      size={16}
      style={{ color: importable ? "hsl(var(--accent-purple))" : "hsl(var(--text-muted))", flexShrink: 0 }}
    />
  );
}

export default function FileExplorer({ onImportComplete }) {
  const { showToast } = useToast();
  const importOp = useTimedOperation(OPERATION_ESTIMATES.upload, { taskName: "Importação da máquina" });
  const previewOp = useTimedOperation(OPERATION_ESTIMATES.upload, { taskName: "Pré-visualização", notifyOnComplete: false });
  const [roots, setRoots] = useState([]);
  const [currentPath, setCurrentPath] = useState("");
  const [parentPath, setParentPath] = useState(null);
  const [directories, setDirectories] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [recursive, setRecursive] = useState(false);
  const [error, setError] = useState("");
  const [pathInput, setPathInput] = useState("");
  const [preview, setPreview] = useState(null);

  const loadBrowse = async (path) => {
    setLoading(true);
    setError("");
    try {
      const data = await browseFilesystem(path);
      setCurrentPath(data.path);
      setPathInput(data.path);
      setParentPath(data.parent);
      setDirectories(data.directories || []);
      setFiles(data.files || []);
      setSelected(new Set());
    } catch (err) {
      setError(err.message || "Erro ao acessar pasta.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchFilesystemRoots();
        setRoots(data.roots || []);
        if (data.roots?.length > 0) {
          await loadBrowse(data.roots[0].path);
        }
      } catch {
        setError("Explorador indisponível. O backend precisa rodar na mesma máquina para acessar seus arquivos.");
      }
    })();
  }, []);

  const toggleSelect = (path) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const selectAllImportable = () => {
    setSelected(new Set(files.filter((f) => f.importable).map((f) => f.path)));
  };

  const handleImport = async (pathsOverride) => {
    const paths = pathsOverride || [...selected];
    if (!paths.length) {
      showToast("Selecione arquivos ou pastas para importar.", "warning");
      return;
    }
    importOp.start();
    try {
      const result = await importFromFilesystem(paths, recursive);
      const n = result.total_imported || 0;
      if (n > 0) {
        const analyzed = result.analyses?.filter((a) => a.ok)?.length || 0;
        showToast(
          analyzed > 0
            ? `${n} arquivo(s) importado(s) da máquina e ${analyzed} analisado(s).`
            : `${n} arquivo(s) importado(s) da máquina.`,
          "success"
        );
        onImportComplete?.(result);
      }
      if (result.total_errors > 0) {
        showToast(`${result.total_errors} arquivo(s) com erro na importação.`, "warning");
      }
      setSelected(new Set());
    } catch (err) {
      showToast(err.message || "Falha na importação.", "error");
    } finally {
      importOp.finish({ silentToast: true });
    }
  };

  const handlePreview = async (filePath) => {
    previewOp.start();
    setPreview(null);
    try {
      const data = await previewLocalFile(filePath);
      setPreview(data);
    } catch (err) {
      showToast(err.message || "Não foi possível ler o arquivo.", "error");
    } finally {
      previewOp.finish();
    }
  };

  const handleReveal = async (filePath) => {
    try {
      await revealLocalPath(filePath);
      showToast("Abrindo local no Explorer/Finder...", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleOpen = async (filePath) => {
    try {
      await openLocalFile(filePath);
      showToast("Abrindo arquivo no aplicativo padrão...", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const goToPath = (e) => {
    e?.preventDefault();
    if (pathInput.trim()) loadBrowse(pathInput.trim());
  };

  return (
    <div className="card file-explorer-card">
      <div className="file-explorer-header">
        <h3 className="card-title" style={{ margin: 0 }}>
          <HardDrive size={18} /> Acessar Arquivos da Máquina
        </h3>
        <button
          type="button"
          className="btn btn-primary"
          style={{ fontSize: "12px", padding: "8px 14px" }}
          onClick={() => handleImport()}
          disabled={importOp.loading || selected.size === 0}
        >
          <Import size={14} />
          {importOp.loading ? "Importando..." : `Importar (${selected.size})`}
        </button>
      </div>

      <p className="file-explorer-hint">
        Navegue pelos discos e pastas do seu computador. Visualize, abra no sistema ou importe para o projeto.
      </p>

      <div className="file-explorer-roots">
        {roots.map((r) => (
          <button
            key={r.path}
            type="button"
            className="btn btn-secondary file-explorer-root-btn"
            onClick={() => loadBrowse(r.path)}
            title={r.path}
          >
            <HomeIcon /> {r.name}
          </button>
        ))}
      </div>

      <form className="file-explorer-pathbar" onSubmit={goToPath}>
        {parentPath && (
          <button type="button" className="btn btn-secondary" style={{ padding: "6px 8px" }} onClick={() => loadBrowse(parentPath)} title="Subir">
            <ArrowUp size={14} />
          </button>
        )}
        <FolderInput size={15} style={{ color: "hsl(var(--text-muted))", flexShrink: 0 }} />
        <input
          className="form-input"
          style={{ flex: 1, fontSize: "12px", padding: "8px 10px" }}
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          placeholder="Cole ou digite o caminho da pasta (ex: C:\Users\...\Documentos)"
        />
        <button type="submit" className="btn btn-secondary" style={{ fontSize: "12px" }}>
          <Search size={14} /> Ir
        </button>
      </form>

      <div className="file-explorer-toolbar">
        <button type="button" className="btn btn-secondary btn-xs" onClick={selectAllImportable}>
          Selecionar importáveis
        </button>
        <label className="file-explorer-recursive">
          <input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} />
          Incluir subpastas
        </label>
      </div>

      {error && <p className="file-explorer-error">{error}</p>}

      {(importOp.loading || importOp.elapsedMs != null) && (
        <>
        <OperationProgress
          variant="compact"
          loading={importOp.loading}
          elapsedMs={importOp.elapsedMs}
          remainingMs={importOp.remainingMs}
          elapsedSoFar={importOp.elapsedSoFar}
          progress={importOp.progress}
          message="Importando e analisando arquivos da máquina local..."
          onDismiss={importOp.clearElapsed}
          labelDone="Importação concluída em"
        />
        {importOp.loading && (
          <AnalysisProgressSteps progress={importOp.progress} loading={importOp.loading} />
        )}
        </>
      )}

      <div className="file-explorer-list">
        {loading ? (
          <p className="file-explorer-empty">Carregando pasta...</p>
        ) : (
          <>
            {directories.map((dir) => {
              const isSelected = selected.has(dir.path);
              return (
                <div key={dir.path} className={`file-explorer-row${isSelected ? " file-explorer-row--selected" : ""}`}>
                  <button type="button" className="file-explorer-check" onClick={() => toggleSelect(dir.path)} title="Selecionar pasta">
                    {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  <Folder size={16} style={{ color: "hsl(var(--accent-cyan))", flexShrink: 0 }} />
                  <button type="button" className="file-explorer-name" onClick={() => loadBrowse(dir.path)}>
                    {dir.name}
                  </button>
                  <button type="button" className="btn btn-secondary btn-xs" onClick={() => handleReveal(dir.path)} title="Abrir pasta no sistema">
                    <FolderOpen size={12} />
                  </button>
                  <ChevronRight size={14} className="file-explorer-chevron" onClick={() => loadBrowse(dir.path)} />
                </div>
              );
            })}
            {files.map((file) => {
              const isSelected = selected.has(file.path);
              return (
                <div
                  key={file.path}
                  className={`file-explorer-row${isSelected ? " file-explorer-row--selected" : ""}`}
                  style={{ opacity: file.importable ? 1 : 0.5 }}
                >
                  <button
                    type="button"
                    className="file-explorer-check"
                    onClick={() => file.importable && toggleSelect(file.path)}
                    disabled={!file.importable}
                  >
                    {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  <FileIcon name={file.name} importable={file.importable} />
                  <span className="file-explorer-name file-explorer-name--file" title={file.path}>
                    {file.name}
                  </span>
                  {file.size != null && (
                    <span className="file-explorer-size">{(file.size / 1024).toFixed(1)} KB</span>
                  )}
                  {file.importable && (
                    <div className="file-explorer-actions">
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => handlePreview(file.path)} title="Visualizar sem importar">
                        <Eye size={12} />
                      </button>
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => handleOpen(file.path)} title="Abrir no aplicativo padrão">
                        <ExternalLink size={12} />
                      </button>
                      <button type="button" className="btn btn-primary btn-xs" onClick={() => handleImport([file.path])} title="Importar para o projeto">
                        <Import size={12} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {directories.length === 0 && files.length === 0 && (
              <p className="file-explorer-empty">Pasta vazia ou sem permissão de leitura.</p>
            )}
          </>
        )}
      </div>

      {preview && (
        <div className="file-explorer-preview">
          <div className="file-explorer-preview-header">
            <strong>{preview.filename}</strong>
            <div style={{ display: "flex", gap: "6px" }}>
              <button type="button" className="btn btn-secondary btn-xs" onClick={() => handleReveal(preview.path)}>
                <FolderOpen size={12} /> Mostrar na pasta
              </button>
              <button type="button" className="btn btn-primary btn-xs" onClick={() => handleImport([preview.path])}>
                <Import size={12} /> Importar
              </button>
              <button type="button" className="btn btn-secondary btn-xs" onClick={() => setPreview(null)}>Fechar</button>
            </div>
          </div>
          {(previewOp.loading || previewOp.elapsedMs != null) && (
            <OperationProgress
              variant="compact"
              loading={previewOp.loading}
              elapsedMs={previewOp.elapsedMs}
              remainingMs={previewOp.remainingMs}
              elapsedSoFar={previewOp.elapsedSoFar}
              progress={previewOp.progress}
              message="Lendo arquivo direto do disco..."
              onDismiss={previewOp.clearElapsed}
            />
          )}
          {!previewOp.loading && (
            <pre className="file-explorer-preview-body">{preview.text?.slice(0, 12000) || "(sem texto extraível)"}</pre>
          )}
        </div>
      )}
    </div>
  );
}

function HomeIcon() {
  return <HardDrive size={11} />;
}
