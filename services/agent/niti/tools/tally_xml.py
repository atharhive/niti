"""TallyPrime local XML import & loopback HTTP gateway (ADR-0008).

Provides a deterministic, zero-vision-dependency path for creating ledgers in
TallyPrime:
1. Build a valid, properly escaped ``<ENVELOPE>`` XML payload using stdlib
   ``xml.etree.ElementTree`` strictly from tool-derived rupee figures (ADR-0004).
2. Either POST directly to TallyPrime's local loopback HTTP gateway
   (``http://127.0.0.1:9000`` — non-loopback URLs are rejected) OR export a
   ready-to-import ``.xml`` artifact under ``data/local/tally/``.
"""

from __future__ import annotations

import hashlib
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx
from pydantic import BaseModel, ConfigDict, Field

from niti.security.egress import validate_loopback_url

DEFAULT_TALLY_URL = "http://127.0.0.1:9000"


class TallyLedgerSpec(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    ledger_name: str = Field(min_length=1, max_length=120)
    parent_group: str = Field(default="Indirect Incomes", min_length=1, max_length=120)
    opening_balance: int = Field(ge=0)
    company_name: str = ""
    narration: str = ""


def build_ledger_envelope_xml(spec: TallyLedgerSpec) -> str:
    """Build a well-formed TallyPrime Import Data XML envelope."""
    envelope = ET.Element("ENVELOPE")

    header = ET.SubElement(envelope, "HEADER")
    ET.SubElement(header, "TALLYREQUEST").text = "Import Data"

    body = ET.SubElement(envelope, "BODY")
    import_data = ET.SubElement(body, "IMPORTDATA")

    req_desc = ET.SubElement(import_data, "REQUESTDESC")
    ET.SubElement(req_desc, "REPORTNAME").text = "All Masters"
    static_vars = ET.SubElement(req_desc, "STATICVARIABLES")
    if spec.company_name.strip():
        ET.SubElement(static_vars, "SVCURRENTCOMPANY").text = spec.company_name.strip()

    req_data = ET.SubElement(import_data, "REQUESTDATA")
    tally_msg = ET.SubElement(req_data, "TALLYMESSAGE", {"xmlns:UDF": "TallyUDF"})
    ledger = ET.SubElement(tally_msg, "LEDGER", {"NAME": spec.ledger_name, "ACTION": "Create"})
    ET.SubElement(ledger, "NAME").text = spec.ledger_name
    ET.SubElement(ledger, "PARENT").text = spec.parent_group
    ET.SubElement(ledger, "OPENINGBALANCE").text = str(spec.opening_balance)
    if spec.narration.strip():
        ET.SubElement(ledger, "NARRATION").text = spec.narration.strip()

    ET.indent(envelope, space="  ")
    return ET.tostring(envelope, encoding="unicode", xml_declaration=True)


def export_tally_xml(spec: TallyLedgerSpec, out_dir: Path, client_id: str) -> tuple[Path, str]:
    """Write the Tally XML envelope to disk and return ``(path, sha256)``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    xml_text = build_ledger_envelope_xml(spec)
    out_path = out_dir / f"{client_id}_tally_import.xml"
    data = xml_text.encode("utf-8")
    out_path.write_bytes(data)
    return out_path, hashlib.sha256(data).hexdigest()


def post_tally_xml(
    xml_text: str,
    *,
    endpoint: str = DEFAULT_TALLY_URL,
    timeout: float = 5.0,
) -> str:
    """POST XML strictly to a local loopback TallyPrime instance."""
    safe_url = validate_loopback_url(endpoint)
    with httpx.Client(timeout=timeout, trust_env=False) as client:
        response = client.post(
            safe_url,
            content=xml_text.encode("utf-8"),
            headers={"Content-Type": "text/xml; charset=utf-8"},
        )
        response.raise_for_status()
        return response.text
