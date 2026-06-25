import os

import database as db
from config import UPLOAD_DIR
from services.demo_data import DEMO_FILES, DEMO_SPREADSHEET_FILENAME, build_demo_spreadsheet_bytes
from utils.doc_parser import extract_text_from_file


def seed_project_demo_documents(project_id: int) -> dict:
    """Carrega textos de demonstração + planilha XLSX no projeto."""
    seeded = []

    for doc in DEMO_FILES:
        content = doc["text"].encode("utf-8")
        fpath = os.path.join(UPLOAD_DIR, f"{project_id}_{doc['filename']}")
        with open(fpath, "wb") as f:
            f.write(content)
        db.add_document(project_id, doc["filename"], doc["mime_type"], len(content), fpath, doc["text"])
        seeded.append(doc["filename"])

    xlsx_bytes = build_demo_spreadsheet_bytes()
    xlsx_path = os.path.join(UPLOAD_DIR, f"{project_id}_{DEMO_SPREADSHEET_FILENAME}")
    with open(xlsx_path, "wb") as f:
        f.write(xlsx_bytes)
    text, mime, _data = extract_text_from_file(DEMO_SPREADSHEET_FILENAME, xlsx_bytes)
    db.add_document(project_id, DEMO_SPREADSHEET_FILENAME, mime, len(xlsx_bytes), xlsx_path, text)
    seeded.append(DEMO_SPREADSHEET_FILENAME)

    return {"status": "success", "seeded": seeded, "count": len(seeded)}
