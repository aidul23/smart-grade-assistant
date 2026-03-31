from __future__ import annotations

import io
import re
from typing import List


def extract_text_from_upload(filename: str, content_bytes: bytes) -> tuple[str, str]:
    name = filename or "uploaded_file"
    lowered = name.lower()

    if lowered.endswith((".txt", ".md", ".csv", ".json")):
        return _decode_text(content_bytes), _ext(lowered)

    if lowered.endswith(".pdf"):
        return _extract_pdf(content_bytes), "pdf"

    if lowered.endswith(".docx"):
        return _extract_docx(content_bytes), "docx"

    raise ValueError("unsupported_file_type")


def build_chunks(text: str, *, chunk_size: int = 800, overlap: int = 120) -> List[str]:
    clean = " ".join(text.split())
    if not clean:
        return []
    chunks: List[str] = []
    start = 0
    while start < len(clean):
        end = min(len(clean), start + chunk_size)
        chunks.append(clean[start:end].strip())
        if end == len(clean):
            break
        start = max(0, end - overlap)
    return chunks[:40]


def extract_keywords(text: str, *, limit: int = 40) -> List[str]:
    words = re.findall(r"[a-zA-Z][a-zA-Z0-9\-]{3,}", text.lower())
    stop = {
        "this", "that", "with", "from", "into", "their", "there", "about", "which", "when",
        "where", "what", "have", "been", "were", "will", "would", "should", "could", "each",
        "such", "than", "them", "then", "also", "because", "while", "using", "used", "very",
    }
    uniq: List[str] = []
    seen = set()
    for w in words:
        if w in stop or w in seen:
            continue
        seen.add(w)
        uniq.append(w)
        if len(uniq) >= limit:
            break
    return uniq


def _decode_text(content_bytes: bytes) -> str:
    for enc in ("utf-8", "latin-1"):
        try:
            return content_bytes.decode(enc)
        except Exception:
            continue
    return ""


def _ext(lowered_filename: str) -> str:
    return lowered_filename.rsplit(".", 1)[-1] if "." in lowered_filename else "unknown"


def _extract_pdf(content_bytes: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(content_bytes))
    pages = []
    for p in reader.pages:
        pages.append((p.extract_text() or "").strip())
    return "\n".join([p for p in pages if p]).strip()


def _extract_docx(content_bytes: bytes) -> str:
    from docx import Document

    doc = Document(io.BytesIO(content_bytes))
    paras = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
    return "\n".join(paras).strip()
