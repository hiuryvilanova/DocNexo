import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from config import CORS_ORIGINS, DISABLE_OPENAPI, UPLOAD_DIR, validate_security_config
from routers import analysis, auth, chat, documents, export, filesystem, projects, research
from security import SECURITY_HEADERS
from services.sync import sync_initial_files_to_db


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        for header, value in SECURITY_HEADERS.items():
            response.headers[header] = value
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    import asyncio

    validate_security_config()
    await asyncio.to_thread(sync_initial_files_to_db)
    yield


app = FastAPI(
    title="DocNexo API",
    description="Inteligência documental para relatórios técnicos e licitações",
    lifespan=lifespan,
    docs_url=None if DISABLE_OPENAPI else "/docs",
    redoc_url=None if DISABLE_OPENAPI else "/redoc",
    openapi_url=None if DISABLE_OPENAPI else "/openapi.json",
)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Project-ID"],
)

os.makedirs(UPLOAD_DIR, exist_ok=True)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(documents.router)
app.include_router(analysis.router)
app.include_router(chat.router)
app.include_router(research.router)
app.include_router(export.router)
app.include_router(filesystem.router)


@app.get("/api/health")
def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
