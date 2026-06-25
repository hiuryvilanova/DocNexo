from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request

import database as db
from auth import create_access_token
from config import DEV_OFFLINE_LOGIN
from dependencies import get_user_id_from_token
from schemas import UserLogin, UserRegister
from security import rate_limit_auth
from services.demo_seed import seed_project_demo_documents

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register")
def register_user(req: UserRegister, request: Request):
    rate_limit_auth(request)
    user = db.create_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=400, detail="Usuário já cadastrado.")
    project = db.create_project(user["id"], "Minha Primeira Licitação", "Projeto criado automaticamente no cadastro.")
    seed_project_demo_documents(project["id"])
    return {"message": "Cadastro realizado com sucesso", "user": user}


@router.post("/login")
def login_user(req: UserLogin, request: Request):
    rate_limit_auth(request)
    user = db.authenticate_user(req.username, req.password)
    if not user:
        if DEV_OFFLINE_LOGIN and req.username == "admin" and req.password == "admin":
            user = db.ensure_offline_admin_user()
        else:
            raise HTTPException(status_code=401, detail="Usuário ou senha incorretos.")

    projects = db.list_projects(user["id"])
    if not projects:
        default_proj = db.create_project(user["id"], "Licitação Geral", "Projeto de auditoria padrão.")
        projects = [default_proj]

    token = create_access_token(user["id"], user["username"])
    return {
        "message": "Login realizado com sucesso",
        "token": token,
        "user": user,
        "projects": projects,
    }


@router.get("/me")
def get_current_user(authorization: Optional[str] = Header(None)):
    user_id = get_user_id_from_token(authorization)
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username FROM users WHERE id = ?;", (user_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Usuário não encontrado.")
    return {"id": row["id"], "username": row["username"]}
