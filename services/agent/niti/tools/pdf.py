"""PDF validation and text/table extraction (pdfplumber + pypdf, pure Python).

Supports password-protected PDFs (common for Indian Form 16, AIS, and bank
statements) and detects image-only scanned PDFs with a clear OCR_REQUIRED
error instead of silently returning empty strings.
"""

from __future__ import annotations

from pathlib import Path

import pdfplumber
from pypdf import PdfReader

MAX_PDF_BYTES = 25 * 1024 * 1024  # 25 MB


class PdfValidationError(ValueError):
    """Uploaded/referenced file is not a valid PDF within size bounds."""


class PdfEncryptedError(ValueError):
    """PDF requires a password or the provided password was incorrect."""


class PdfScannedError(ValueError):
    """Image-only scanned PDF detected; OCR or text-based PDF required."""


def validate_pdf_bytes(data: bytes, max_bytes: int = MAX_PDF_BYTES) -> None:
    if not data:
        raise PdfValidationError("PDF file is empty")
    if len(data) > max_bytes:
        raise PdfValidationError(f"PDF exceeds maximum size of {max_bytes // (1024 * 1024)} MB")
    if not data.startswith(b"%PDF-"):
        raise PdfValidationError("File does not start with %PDF- magic header")


def _check_encryption(path: Path, password: str | None) -> None:
    reader = PdfReader(str(path))
    if not reader.is_encrypted:
        return
    if not password:
        raise PdfEncryptedError(
            "PDF is password-protected; provide password via X-Niti-PDF-Password"
        )
    if reader.decrypt(password) == 0:
        raise PdfEncryptedError("Incorrect password for encrypted PDF")


def extract_text(path: Path, *, password: str | None = None) -> str:
    _check_encryption(path, password)
    with pdfplumber.open(path, password=password or "") as pdf:
        chunks = [page.extract_text() or "" for page in pdf.pages]
        joined = "\n".join(chunks)
        if not joined.strip() and any(page.images for page in pdf.pages):
            raise PdfScannedError(
                "Scanned image-only PDF detected (OCR_REQUIRED); upload a text-based PDF"
            )
        return joined


def extract_tables(path: Path, *, password: str | None = None) -> list[list[list[str | None]]]:
    _check_encryption(path, password)
    with pdfplumber.open(path, password=password or "") as pdf:
        tables: list[list[list[str | None]]] = []
        for page in pdf.pages:
            tables.extend(page.extract_tables())
        return tables
