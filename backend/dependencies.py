from typing import Optional

from fastapi import Header, HTTPException

import database as db
from auth import decode_token


def get_user_id_from_token(authorization: Optional[str]) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Autenticação necessária.")

    token = authorization.split(" ", 1)[1]
    payload = decode_token(token)
    if payload and payload.get("sub"):
        try:
            return int(payload["sub"])
        except (TypeError, ValueError):
            pass

    raise HTTPException(status_code=401, detail="Token inválido ou expirado. Faça login novamente.")


def get_active_project(authorization: Optional[str], x_project_id: Optional[str]) -> int:
    user_id = get_user_id_from_token(authorization)

    proj_id = None
    if x_project_id:
        try:
            proj_id = int(x_project_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="ID de projeto inválido.")

    if proj_id is None:
        projects = db.list_projects(user_id)
        if not projects:
            created = db.create_project(user_id, "Meu Primeiro Projeto", "Projeto criado automaticamente.")
            return created["id"]
        return projects[0]["id"]

    project = db.get_project(user_id, proj_id)
    if not project:
        raise HTTPException(status_code=404, detail="Projeto não encontrado ou sem permissão de acesso.")

    return proj_id


def get_doc_text_or_raise(project_id: int, filename: str) -> str:
    doc = db.get_document(project_id, filename)
    if not doc:
        raise HTTPException(
            status_code=404,
            detail=f"Documento '{filename}' não localizado neste projeto.",
        )
    return doc["text_content"]
