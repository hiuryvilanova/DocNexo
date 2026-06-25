import os
import string
import subprocess
import sys
from pathlib import Path

from config import FS_ALLOWED_EXTENSIONS, FS_MAX_IMPORT_BYTES, UPLOAD_DIR

SUPPORTED_EXT = set(FS_ALLOWED_EXTENSIONS)


def _default_roots() -> list[str]:
    roots = []
    home = Path.home()
    candidates = [
        home,
        home / "Documents",
        home / "Documentos",
        home / "Desktop",
        home / "Área de Trabalho",
        home / "Downloads",
        Path(UPLOAD_DIR),
    ]
    if os.name == "nt":
        for letter in string.ascii_uppercase:
            drive = Path(f"{letter}:\\")
            if drive.exists():
                candidates.insert(0, drive)
    seen = set()
    for c in candidates:
        try:
            resolved = str(c.resolve())
            if os.path.isdir(resolved) and resolved not in seen:
                seen.add(resolved)
                roots.append(resolved)
        except OSError:
            continue
    return roots


def get_configured_roots() -> list[str]:
    env_roots = os.getenv("DOCNEXO_FS_ROOTS", "").strip()
    if env_roots:
        roots = []
        for part in env_roots.split(";"):
            part = part.strip()
            if part:
                try:
                    roots.append(str(Path(part).resolve()))
                except OSError:
                    pass
        return [r for r in roots if os.path.isdir(r)]
    return _default_roots()


def _is_within_roots(path: str, roots: list[str]) -> bool:
    try:
        real = os.path.realpath(path)
        for root in roots:
            root_real = os.path.realpath(root)
            if real == root_real or real.startswith(root_real + os.sep):
                return True
    except OSError:
        return False
    return False


def resolve_safe_path(path: str) -> str:
    roots = get_configured_roots()
    if not path or path in (".", "/"):
        return roots[0] if roots else str(Path.home())

    candidate = os.path.realpath(os.path.expanduser(path))
    if not _is_within_roots(candidate, roots):
        raise PermissionError("Acesso negado: caminho fora das pastas permitidas.")
    if not os.path.exists(candidate):
        raise FileNotFoundError("Caminho não encontrado.")
    return candidate


def list_roots() -> list[dict]:
    items = []
    for root in get_configured_roots():
        name = Path(root).name or root
        if os.name == "nt" and len(root) <= 3 and root.endswith(":\\"):
            name = f"Disco {root[0]}"
        items.append({"path": root, "name": name, "type": "root"})
    return items


def browse_directory(path: str) -> dict:
    safe = resolve_safe_path(path)
    if not os.path.isdir(safe):
        raise NotADirectoryError("O caminho informado não é uma pasta.")

    entries = []
    try:
        names = sorted(os.listdir(safe), key=lambda x: x.lower())
    except PermissionError:
        raise PermissionError("Sem permissão para listar esta pasta.")

    for name in names:
        if name.startswith("."):
            continue
        full = os.path.join(safe, name)
        try:
            is_dir = os.path.isdir(full)
            ext = Path(name).suffix.lower().lstrip(".")
            if is_dir:
                entries.append({
                    "name": name,
                    "path": full,
                    "type": "directory",
                    "size": None,
                    "importable": False,
                })
            else:
                importable = ext in SUPPORTED_EXT
                size = os.path.getsize(full) if importable else None
                entries.append({
                    "name": name,
                    "path": full,
                    "type": "file",
                    "size": size,
                    "importable": importable,
                    "extension": ext,
                })
        except OSError:
            continue

    parent = str(Path(safe).parent) if safe != Path(safe).anchor else None
    if parent and not _is_within_roots(parent, get_configured_roots()):
        parent = None

    dirs = [e for e in entries if e["type"] == "directory"]
    files = [e for e in entries if e["type"] == "file"]
    return {
        "path": safe,
        "parent": parent,
        "directories": dirs,
        "files": files,
        "total": len(entries),
    }


def collect_importable_files(path: str, recursive: bool) -> list[str]:
    safe = resolve_safe_path(path)
    collected = []

    if os.path.isfile(safe):
        ext = Path(safe).suffix.lower().lstrip(".")
        if ext in SUPPORTED_EXT:
            return [safe]
        return []

    if not os.path.isdir(safe):
        return []

    if recursive:
        for root, _dirs, files in os.walk(safe):
            for fname in files:
                if Path(fname).suffix.lower().lstrip(".") in SUPPORTED_EXT:
                    collected.append(os.path.join(root, fname))
    else:
        for name in os.listdir(safe):
            full = os.path.join(safe, name)
            if os.path.isfile(full) and Path(name).suffix.lower().lstrip(".") in SUPPORTED_EXT:
                collected.append(full)

    return collected


def read_file_for_import(path: str) -> tuple[str, bytes]:
    safe = resolve_safe_path(path)
    if not os.path.isfile(safe):
        raise FileNotFoundError("Arquivo não encontrado.")
    ext = Path(safe).suffix.lower().lstrip(".")
    if ext not in SUPPORTED_EXT:
        raise ValueError(f"Tipo de arquivo não suportado: .{ext}")
    size = os.path.getsize(safe)
    if size > FS_MAX_IMPORT_BYTES:
        raise ValueError(f"Arquivo excede o limite de {FS_MAX_IMPORT_BYTES // (1024*1024)}MB.")
    with open(safe, "rb") as f:
        return os.path.basename(safe), f.read()


def reveal_in_os(path: str) -> dict:
    """Abre o Explorer/Finder na pasta ou seleciona o arquivo no sistema local."""
    safe = resolve_safe_path(path)
    target = safe
    if os.path.isfile(safe):
        if os.name == "nt":
            subprocess.Popen(["explorer", "/select,", os.path.normpath(safe)])
        elif sys.platform == "darwin":
            subprocess.Popen(["open", "-R", safe])
        else:
            subprocess.Popen(["xdg-open", os.path.dirname(safe) or safe])
    elif os.path.isdir(safe):
        if os.name == "nt":
            subprocess.Popen(["explorer", os.path.normpath(safe)])
        elif sys.platform == "darwin":
            subprocess.Popen(["open", safe])
        else:
            subprocess.Popen(["xdg-open", safe])
    else:
        raise FileNotFoundError("Caminho não encontrado.")
    return {"path": target, "action": "reveal"}


def open_in_os(path: str) -> dict:
    """Abre o arquivo com o aplicativo padrão do sistema."""
    safe = resolve_safe_path(path)
    if not os.path.isfile(safe):
        raise FileNotFoundError("Arquivo não encontrado.")
    if os.name == "nt":
        os.startfile(safe)  # noqa: S606 — intencional no backend local
    elif sys.platform == "darwin":
        subprocess.Popen(["open", safe])
    else:
        subprocess.Popen(["xdg-open", safe])
    return {"path": safe, "action": "open"}
