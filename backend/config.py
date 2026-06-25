import os

DEFAULT_SECRET_KEY = "change-me-in-production-docnexo-dev-key"

SECRET_KEY = os.getenv("DOCNEXO_SECRET_KEY", DEFAULT_SECRET_KEY)
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("DOCNEXO_JWT_EXPIRE_HOURS", "72"))

APP_ENV = os.getenv("DOCNEXO_ENV", "development").lower()
IS_PRODUCTION = APP_ENV in ("production", "prod")

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "DOCNEXO_CORS_ORIGINS",
        "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
DEV_OFFLINE_LOGIN = os.getenv("DOCNEXO_DEV_OFFLINE_LOGIN", "false").lower() == "true"
DISABLE_OPENAPI = os.getenv("DOCNEXO_DISABLE_DOCS", "false").lower() == "true" or IS_PRODUCTION

FS_MAX_IMPORT_BYTES = int(os.getenv("DOCNEXO_FS_MAX_MB", "50")) * 1024 * 1024
FS_ALLOWED_EXTENSIONS = [
    ext.strip().lower()
    for ext in os.getenv(
        "DOCNEXO_FS_EXTENSIONS",
        "pdf,docx,doc,xlsx,xls,csv,txt",
    ).split(",")
    if ext.strip()
]

# IA — configuradas no servidor (não confiar no cliente por padrão)
OLLAMA_URL = os.getenv("DOCNEXO_OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("DOCNEXO_OLLAMA_MODEL", "llama3")
HF_TOKEN = os.getenv("DOCNEXO_HF_TOKEN", "")
ALLOW_CLIENT_AI_SETTINGS = os.getenv("DOCNEXO_ALLOW_CLIENT_AI_SETTINGS", "false").lower() == "true"

# Rate limiting (requisições por minuto por IP)
RATE_LIMIT_AUTH_PER_MIN = int(os.getenv("DOCNEXO_RATE_LIMIT_AUTH", "20"))
RATE_LIMIT_UPLOAD_PER_MIN = int(os.getenv("DOCNEXO_RATE_LIMIT_UPLOAD", "30"))

# Ações perigosas do filesystem (abrir/revelar no SO) — desligado em produção por padrão
FS_OS_ACTIONS_ENABLED = os.getenv(
    "DOCNEXO_FS_OS_ACTIONS",
    "false" if IS_PRODUCTION else "true",
).lower() == "true"


def validate_security_config() -> None:
    """Falha na inicialização se configuração insegura em produção."""
    if not IS_PRODUCTION:
        return
    if SECRET_KEY == DEFAULT_SECRET_KEY or len(SECRET_KEY) < 32:
        raise RuntimeError(
            "DOCNEXO_SECRET_KEY insegura ou ausente. Defina uma chave forte (≥32 caracteres) em produção."
        )
    if DEV_OFFLINE_LOGIN:
        raise RuntimeError("DOCNEXO_DEV_OFFLINE_LOGIN não pode estar ativo em produção.")
    if ALLOW_CLIENT_AI_SETTINGS:
        raise RuntimeError("DOCNEXO_ALLOW_CLIENT_AI_SETTINGS deve ser false em produção.")
