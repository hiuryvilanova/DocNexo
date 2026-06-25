import math
import re
from collections import Counter
from typing import List

import database as db
from services.reference_standards import reference_filenames_set

STOP_WORDS = {
    "a", "o", "e", "de", "da", "do", "em", "um", "uma", "os", "as", "dos", "das",
    "para", "com", "por", "que", "se", "na", "no", "ao", "à", "é", "ser", "como",
    "mais", "ou", "seu", "sua", "seus", "suas", "este", "esta", "isso", "qual",
    "quais", "onde", "quando", "sobre", "entre", "após", "antes", "também",
}


def _tokenize(text: str) -> List[str]:
    return [w for w in re.findall(r"\w+", text.lower()) if len(w) > 2 and w not in STOP_WORDS]


def _chunk_text(text: str, max_chars: int = 800) -> List[str]:
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    if not paragraphs:
        paragraphs = [p.strip() for p in text.split("\n") if len(p.strip()) > 30]

    chunks = []
    current = ""
    for para in paragraphs:
        if len(current) + len(para) + 2 <= max_chars:
            current = f"{current}\n\n{para}".strip() if current else para
        else:
            if current:
                chunks.append(current)
            if len(para) <= max_chars:
                current = para
            else:
                for i in range(0, len(para), max_chars):
                    chunks.append(para[i : i + max_chars])
                current = ""
    if current:
        chunks.append(current)
    return chunks


def _score_chunk(query_tokens: List[str], chunk_tokens: List[str]) -> float:
    if not query_tokens or not chunk_tokens:
        return 0.0
    query_set = set(query_tokens)
    chunk_set = set(chunk_tokens)
    overlap = len(query_set & chunk_set)
    if overlap == 0:
        return 0.0
    # TF-IDF simplificado: overlap ponderado + bônus por densidade
    chunk_counter = Counter(chunk_tokens)
    score = sum(1.0 + math.log1p(chunk_counter[t]) for t in query_set if t in chunk_set)
    score += overlap / max(len(query_set), 1) * 2
    return score


def retrieve_relevant_chunks(project_id: int, query: str, top_k: int = 5) -> List[dict]:
    query_tokens = _tokenize(query)
    project_docs = db.list_documents(project_id)
    ref_files = reference_filenames_set(project_id)
    scored = []

    for doc_info in project_docs:
        mime = doc_info["mime_type"]
        if "sheet" in mime or "csv" in mime:
            continue

        doc_details = db.get_document(project_id, doc_info["filename"])
        if not doc_details or not doc_details.get("text_content"):
            continue

        is_ref = doc_info["filename"] in ref_files
        for chunk in _chunk_text(doc_details["text_content"]):
            chunk_tokens = _tokenize(chunk)
            score = _score_chunk(query_tokens, chunk_tokens)
            if is_ref and score > 0:
                score *= 1.65
            elif is_ref:
                score = 0.35
            if score > 0:
                scored.append({
                    "score": score,
                    "text": chunk,
                    "filename": doc_info["filename"],
                    "is_reference_standard": is_ref,
                })

    scored.sort(key=lambda x: x["score"], reverse=True)
    top = scored[:top_k]

    if not top and project_docs:
        for doc_info in project_docs:
            if "sheet" not in doc_info["mime_type"] and "csv" not in doc_info["mime_type"]:
                doc_details = db.get_document(project_id, doc_info["filename"])
                if doc_details and doc_details.get("text_content"):
                    top = [{
                        "text": doc_details["text_content"][:800],
                        "filename": doc_info["filename"],
                        "score": 0,
                    }]
                    break

    return top
