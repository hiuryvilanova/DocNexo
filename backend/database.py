import sqlite3
import os
import json

from auth import hash_password as bcrypt_hash, verify_password
from utils.document_profiles import infer_document_profile

DB_PATH = os.path.join(os.path.dirname(__file__), "docnexo.db")

def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    _configure_connection(conn)
    return conn

def _configure_connection(conn):
    """PRAGMAs para melhor concorrência leitura/escrita com múltiplos usuários."""
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA cache_size = -16000;")
    conn.execute("PRAGMA temp_store = MEMORY;")

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    # Create Users Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    
    # Create Projects Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """)
    
    # Create Documents Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size INTEGER NOT NULL,
        filepath TEXT,
        text_content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        UNIQUE(project_id, filename)
    );
    """)
    
    # Create Document History Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        version INTEGER NOT NULL,
        text_content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id, filename) REFERENCES documents(project_id, filename) ON DELETE CASCADE
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_analyses (
        project_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        analysis_json TEXT NOT NULL,
        analyzed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (project_id, filename)
    );
    """)

    _migrate_schema(cursor)

    conn.commit()
    conn.close()
    print("Banco de dados SQLite inicializado com sucesso.")


def _migrate_schema(cursor):
    cursor.execute("PRAGMA table_info(documents)")
    doc_cols = {row[1] for row in cursor.fetchall()}
    if "source_path" not in doc_cols:
        cursor.execute("ALTER TABLE documents ADD COLUMN source_path TEXT;")
    if "is_reference_standard" not in doc_cols:
        cursor.execute("ALTER TABLE documents ADD COLUMN is_reference_standard INTEGER NOT NULL DEFAULT 0;")
    if "reference_note" not in doc_cols:
        cursor.execute("ALTER TABLE documents ADD COLUMN reference_note TEXT;")
    if "text_standard" not in doc_cols:
        cursor.execute("ALTER TABLE documents ADD COLUMN text_standard TEXT DEFAULT 'auto';")
    if "linked_exigencia" not in doc_cols:
        cursor.execute("ALTER TABLE documents ADD COLUMN linked_exigencia TEXT;")

    cursor.execute("PRAGMA table_info(projects)")
    proj_cols = {row[1] for row in cursor.fetchall()}
    if "default_exigencia" not in proj_cols:
        cursor.execute("ALTER TABLE projects ADD COLUMN default_exigencia TEXT;")

def hash_password(password: str) -> str:
    return bcrypt_hash(password)


def upgrade_password_hash(user_id: int, password: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?;",
        (hash_password(password), user_id),
    )
    conn.commit()
    conn.close()

# User operations
def create_user(username: str, password: str):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        pw_hash = hash_password(password)
        cursor.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?);", 
            (username, pw_hash)
        )
        conn.commit()
        user_id = cursor.lastrowid
        return {"id": user_id, "username": username}
    except sqlite3.IntegrityError:
        return None
    finally:
        conn.close()

def authenticate_user(username: str, password: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, username, password_hash FROM users WHERE username = ?;",
        (username,),
    )
    row = cursor.fetchone()
    conn.close()
    if row and verify_password(password, row["password_hash"]):
        if not row["password_hash"].startswith("$2"):
            upgrade_password_hash(row["id"], password)
        return {"id": row["id"], "username": row["username"]}
    return None

def ensure_offline_admin_user():
    """Garante usuário admin (id=1) para login offline de desenvolvimento."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username FROM users WHERE id = 1;")
    row = cursor.fetchone()
    if row:
        conn.close()
        return {"id": row["id"], "username": row["username"]}
    cursor.execute(
        "INSERT INTO users (id, username, password_hash) VALUES (1, 'admin', ?);",
        (hash_password("admin"),),
    )
    conn.commit()
    conn.close()
    return {"id": 1, "username": "admin"}

# Project operations
def create_project(user_id: int, name: str, description: str = ""):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO projects (user_id, name, description) VALUES (?, ?, ?);",
        (user_id, name, description)
    )
    conn.commit()
    proj_id = cursor.lastrowid
    conn.close()
    return {"id": proj_id, "user_id": user_id, "name": name, "description": description}

def list_projects(user_id: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, name, description, created_at FROM projects WHERE user_id = ? ORDER BY created_at DESC;",
        (user_id,)
    )
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_project(user_id: int, project_id: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, name, description FROM projects WHERE id = ? AND user_id = ?;",
        (project_id, user_id)
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

# Document operations
def add_document(
    project_id: int,
    filename: str,
    mime_type: str,
    size: int,
    filepath: str,
    text_content: str,
    source_path: str | None = None,
):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO documents (project_id, filename, mime_type, size, filepath, text_content, source_path)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id, filename) DO UPDATE SET
                mime_type=excluded.mime_type,
                size=excluded.size,
                filepath=excluded.filepath,
                text_content=excluded.text_content,
                source_path=COALESCE(excluded.source_path, documents.source_path);
            """,
            (project_id, filename, mime_type, size, filepath, text_content, source_path),
        )
        conn.commit()
        
        # Save current version to history
        add_document_version(project_id, filename, text_content)
        return True
    except Exception as e:
        print(f"Error adding document to DB: {e}")
        return False
    finally:
        conn.close()

def _is_spreadsheet(mime_type: str, filename: str) -> bool:
    mime = (mime_type or "").lower()
    name = (filename or "").lower()
    return (
        "sheet" in mime
        or "csv" in mime
        or "excel" in mime
        or "spreadsheet" in mime
        or name.endswith((".csv", ".xlsx", ".xls"))
    )


def list_documents(project_id: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT filename, mime_type, size, created_at, source_path,
               COALESCE(is_reference_standard, 0) AS is_reference_standard,
               reference_note,
               COALESCE(text_standard, 'auto') AS text_standard,
               linked_exigencia
        FROM documents WHERE project_id = ? ORDER BY filename ASC;
        """,
        (project_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    
    docs = []
    for r in rows:
        mime = r["mime_type"]
        docs.append({
            "filename": r["filename"],
            "mime_type": mime,
            "size": r["size"],
            "has_data": _is_spreadsheet(mime, r["filename"]),
            "profile": infer_document_profile(r["filename"], mime),
            "source_path": r["source_path"],
            "is_reference_standard": bool(r["is_reference_standard"]),
            "reference_note": r["reference_note"],
            "created_at": r["created_at"],
            "text_standard": r["text_standard"] or "auto",
            "linked_exigencia": r["linked_exigencia"],
        })
    return docs


def list_documents_activity(project_id: int) -> list[dict]:
    """Resumo de atividade por documento: versões, edições, análise e alertas."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT
            d.filename,
            d.mime_type,
            d.size,
            d.created_at,
            COALESCE(d.is_reference_standard, 0) AS is_reference_standard,
            d.reference_note,
            (
                SELECT COUNT(*) FROM document_history h
                WHERE h.project_id = d.project_id AND h.filename = d.filename
            ) AS version_count,
            (
                SELECT MAX(h.created_at) FROM document_history h
                WHERE h.project_id = d.project_id AND h.filename = d.filename
            ) AS last_edited_at,
            a.analyzed_at,
            a.analysis_json
        FROM documents d
        LEFT JOIN document_analyses a
            ON a.project_id = d.project_id AND a.filename = d.filename
        WHERE d.project_id = ?
        ORDER BY COALESCE(a.analyzed_at, d.created_at) DESC;
        """,
        (project_id,),
    )
    rows = cursor.fetchall()
    conn.close()

    items = []
    for r in rows:
        mime = r["mime_type"]
        profile = infer_document_profile(r["filename"], mime)
        version_count = int(r["version_count"] or 0)
        analysis = None
        if r["analysis_json"]:
            try:
                analysis = json.loads(r["analysis_json"])
            except json.JSONDecodeError:
                analysis = None

        gaps = (analysis or {}).get("gaps") or []
        marks = (analysis or {}).get("revision_marks") or []
        predictive = (analysis or {}).get("predictive") or {}
        alta_gaps = sum(1 for g in gaps if str(g.get("severidade", "")).lower().startswith("alta"))

        items.append({
            "filename": r["filename"],
            "mime_type": mime,
            "size": r["size"],
            "profile": profile,
            "created_at": r["created_at"],
            "last_edited_at": r["last_edited_at"],
            "analyzed_at": r["analyzed_at"] or (analysis or {}).get("analyzed_at"),
            "version_count": version_count,
            "is_altered": version_count > 1,
            "is_reference_standard": bool(r["is_reference_standard"]),
            "reference_note": r["reference_note"],
            "has_analysis": analysis is not None,
            "summary": (analysis or {}).get("summary"),
            "gaps_count": len(gaps),
            "gaps_alta_count": alta_gaps,
            "revision_marks_count": len(marks),
            "win_probability": predictive.get("win_probability"),
        })
    return items


def get_document(project_id: int, filename: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT filename, mime_type, size, filepath, text_content, source_path,
               COALESCE(is_reference_standard, 0) AS is_reference_standard,
               reference_note,
               COALESCE(text_standard, 'auto') AS text_standard,
               linked_exigencia
        FROM documents WHERE project_id = ? AND filename = ?;
        """,
        (project_id, filename),
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def set_document_reference_standard(
    project_id: int,
    filename: str,
    is_reference: bool,
    reference_note: str | None = None,
) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE documents
        SET is_reference_standard = ?, reference_note = ?
        WHERE project_id = ? AND filename = ?;
        """,
        (1 if is_reference else 0, reference_note if is_reference else None, project_id, filename),
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    return updated


def set_document_text_standard(project_id: int, filename: str, text_standard: str) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE documents SET text_standard = ?
        WHERE project_id = ? AND filename = ?;
        """,
        (text_standard or "auto", project_id, filename),
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    return updated


def set_document_linked_exigencia(project_id: int, filename: str, exigencia_filename: str | None) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE documents SET linked_exigencia = ?
        WHERE project_id = ? AND filename = ?;
        """,
        (exigencia_filename, project_id, filename),
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    return updated


def get_project_default_exigencia(project_id: int) -> str | None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT default_exigencia FROM projects WHERE id = ?;",
        (project_id,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    val = row["default_exigencia"]
    return val if val else None


def set_project_default_exigencia(project_id: int, exigencia_filename: str | None) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE projects SET default_exigencia = ? WHERE id = ?;",
        (exigencia_filename, project_id),
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    return updated


def update_document_text(project_id: int, filename: str, text: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE documents SET text_content = ?, size = ? WHERE project_id = ? AND filename = ?;",
        (text, len(text.encode("utf-8")), project_id, filename)
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    
    if updated:
        add_document_version(project_id, filename, text)
    return updated

def add_document_version(project_id: int, filename: str, text_content: str):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        # Get latest version number
        cursor.execute(
            "SELECT COALESCE(MAX(version), 0) FROM document_history WHERE project_id = ? AND filename = ?;",
            (project_id, filename)
        )
        max_v = cursor.fetchone()[0]
        
        # Insert new version
        cursor.execute(
            "INSERT INTO document_history (project_id, filename, version, text_content) VALUES (?, ?, ?, ?);",
            (project_id, filename, max_v + 1, text_content)
        )
        conn.commit()
    except Exception as e:
        print(f"Error adding document version: {e}")
    finally:
        conn.close()

def list_document_history(project_id: int, filename: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT version, created_at, length(text_content) as size FROM document_history WHERE project_id = ? AND filename = ? ORDER BY version DESC;",
        (project_id, filename)
    )
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_document_version(project_id: int, filename: str, version: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT version, created_at, text_content FROM document_history WHERE project_id = ? AND filename = ? AND version = ?;",
        (project_id, filename, version)
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def delete_document(project_id: int, filename: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM documents WHERE project_id = ? AND filename = ?;",
        (project_id, filename)
    )
    conn.commit()
    deleted = cursor.rowcount > 0
    conn.close()
    return deleted


def save_document_analysis(project_id: int, filename: str, analysis: dict) -> None:
    conn = get_connection()
    cursor = conn.cursor()
    payload = json.dumps(analysis, ensure_ascii=False)
    cursor.execute(
        """
        INSERT INTO document_analyses (project_id, filename, analysis_json, analyzed_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(project_id, filename) DO UPDATE SET
            analysis_json = excluded.analysis_json,
            analyzed_at = CURRENT_TIMESTAMP
        """,
        (project_id, filename, payload),
    )
    conn.commit()
    conn.close()


def get_document_analysis_record(project_id: int, filename: str) -> dict | None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT analysis_json, analyzed_at FROM document_analyses WHERE project_id = ? AND filename = ?;",
        (project_id, filename),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    data = json.loads(row["analysis_json"])
    data["analyzed_at"] = row["analyzed_at"]
    return data


def list_document_analyses(project_id: int) -> list:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT filename, analysis_json, analyzed_at FROM document_analyses WHERE project_id = ? ORDER BY analyzed_at DESC;",
        (project_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    result = []
    for row in rows:
        data = json.loads(row["analysis_json"])
        data["filename"] = row["filename"]
        data["analyzed_at"] = row["analyzed_at"]
        result.append(data)
    return result


def delete_document_analysis(project_id: int, filename: str) -> None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM document_analyses WHERE project_id = ? AND filename = ?;",
        (project_id, filename),
    )
    conn.commit()
    conn.close()

# Initialize database on import
init_db()
