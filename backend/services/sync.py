import os

import database as db
from config import UPLOAD_DIR
from utils.doc_parser import extract_text_from_file


def _ensure_default_user_project():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM users WHERE id = 1;")
    if not cursor.fetchone():
        cursor.execute(
            "INSERT OR IGNORE INTO users (id, username, password_hash) VALUES (1, 'sistema', ?);",
            (db.hash_password("sistema"),),
        )
    cursor.execute("SELECT id FROM projects WHERE id = 1 AND user_id = 1;")
    if not cursor.fetchone():
        cursor.execute(
            "INSERT OR IGNORE INTO projects (id, user_id, name, description) VALUES (1, 1, 'Projeto Padrão', 'Sincronização local');"
        )
    conn.commit()
    conn.close()


def sync_initial_files_to_db():
    conn = db.get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM documents;")
    count = cursor.fetchone()[0]
    conn.close()

    if count == 0:
        print("Sincronizando uploads locais com o banco de dados...")
        _ensure_default_user_project()

        for fname in os.listdir(UPLOAD_DIR):
            fpath = os.path.join(UPLOAD_DIR, fname)
            if os.path.isfile(fpath) and "_" not in fname:
                try:
                    with open(fpath, "rb") as f:
                        content = f.read()
                    text, mime, _data = extract_text_from_file(fname, content)
                    db.add_document(1, fname, mime, len(content), fpath, text)
                except Exception as e:
                    print(f"Erro ao sincronizar {fname} no banco: {e}")
