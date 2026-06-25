from typing import Optional
import asyncio
import os

from fastapi import APIRouter, Header, HTTPException, Query

import database as db
from config import FS_OS_ACTIONS_ENABLED, UPLOAD_DIR
from dependencies import get_active_project
from schemas import FsImportRequest, FsPathRequest
from services import filesystem as fs
from services.auto_analyze import auto_analyze_document
from utils.doc_parser import extract_text_from_file
from utils.document_profiles import infer_document_profile

router = APIRouter(prefix="/api/fs", tags=["filesystem"])


def _require_os_actions() -> None:
    if not FS_OS_ACTIONS_ENABLED:
        raise HTTPException(
            status_code=403,
            detail="Ação desabilitada no servidor por segurança (abrir/revelar arquivos no sistema).",
        )


@router.get("/roots")
def get_filesystem_roots(authorization: Optional[str] = Header(None)):
    get_active_project(authorization, None)
    return {"roots": fs.list_roots()}


@router.get("/browse")
def browse_filesystem(
    path: str = Query("", description="Caminho absoluto da pasta"),
    authorization: Optional[str] = Header(None),
):
    get_active_project(authorization, None)
    try:
        return fs.browse_directory(path)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except NotADirectoryError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/preview")
async def preview_local_file(
    path: str = Query(..., description="Caminho absoluto do arquivo"),
    authorization: Optional[str] = Header(None),
):
    """Lê o arquivo diretamente do disco sem importar para o projeto."""
    get_active_project(authorization, None)

    def _read_preview():
        fname, content = fs.read_file_for_import(path)
        text, mime, _data = extract_text_from_file(fname, content)
        return fname, content, text, mime

    try:
        fname, content, text, mime = await asyncio.to_thread(_read_preview)
        return {
            "path": path,
            "filename": fname,
            "mime_type": mime,
            "size": len(content),
            "text": text,
            "profile": infer_document_profile(fname, mime),
        }
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except (FileNotFoundError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reveal")
def reveal_local_path(
    req: FsPathRequest,
    authorization: Optional[str] = Header(None),
):
    """Mostra o arquivo ou pasta no Explorer/Finder do sistema."""
    get_active_project(authorization, None)
    _require_os_actions()
    try:
        return fs.reveal_in_os(req.path)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/open")
def open_local_file(
    req: FsPathRequest,
    authorization: Optional[str] = Header(None),
):
    """Abre o arquivo com o aplicativo padrão do Windows/macOS/Linux."""
    get_active_project(authorization, None)
    _require_os_actions()
    try:
        return fs.open_in_os(req.path)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/import")
async def import_from_filesystem(
    req: FsImportRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    if not req.paths:
        raise HTTPException(status_code=400, detail="Informe ao menos um caminho.")

    all_files: list[str] = []
    seen = set()
    for raw_path in req.paths:
        try:
            for fpath in fs.collect_importable_files(raw_path, req.recursive):
                if fpath not in seen:
                    seen.add(fpath)
                    all_files.append(fpath)
        except (PermissionError, FileNotFoundError, NotADirectoryError) as e:
            raise HTTPException(status_code=400, detail=str(e))

    if not all_files:
        raise HTTPException(status_code=400, detail="Nenhum arquivo suportado encontrado nos caminhos informados.")

    imported = []
    errors = []

    def _import_one(fpath: str):
        fname = os.path.basename(fpath)
        _name, content = fs.read_file_for_import(fpath)
        text, mime, _data = extract_text_from_file(fname, content)
        dest = os.path.join(UPLOAD_DIR, f"{proj_id}_{fname}")
        with open(dest, "wb") as out:
            out.write(content)
        db.add_document(proj_id, fname, mime, len(content), dest, text, source_path=fpath)
        return {
            "filename": fname,
            "source_path": fpath,
            "size": len(content),
            "status": "success",
        }

    for fpath in all_files:
        try:
            row = await asyncio.to_thread(_import_one, fpath)
            imported.append(row)
        except Exception as e:
            errors.append({"path": fpath, "error": str(e)})

    sem = asyncio.Semaphore(2)

    async def _analyze_one(fname: str):
        async with sem:
            try:
                analysis = await auto_analyze_document(proj_id, fname, {})
                return {"filename": fname, "ok": True, "analysis": analysis}
            except Exception as exc:
                return {"filename": fname, "ok": False, "error": str(exc)}

    analyses = list(await asyncio.gather(*[_analyze_one(row["filename"]) for row in imported]))

    return {
        "imported": imported,
        "errors": errors,
        "analyses": analyses,
        "total_imported": len(imported),
        "total_errors": len(errors),
    }
