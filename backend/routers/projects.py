from typing import Optional

from fastapi import APIRouter, Header

import database as db
from dependencies import get_user_id_from_token
from schemas import ProjectCreate

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.post("")
def create_project(req: ProjectCreate, authorization: Optional[str] = Header(None)):
    user_id = get_user_id_from_token(authorization)
    return db.create_project(user_id, req.name, req.description)


@router.get("")
def list_projects(authorization: Optional[str] = Header(None)):
    user_id = get_user_id_from_token(authorization)
    return db.list_projects(user_id)
