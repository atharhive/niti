"""TallyPrime XML envelope generation & loopback-only egress enforcement."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from niti.operators.tally_flow import (
    TallyLedgerPayload,
    build_tally_ledger_flow,
    keyboard_ledger_fill_actions,
)
from niti.tools.tally_xml import (
    TallyLedgerSpec,
    build_ledger_envelope_xml,
    export_tally_xml,
    post_tally_xml,
)


def test_build_ledger_envelope_xml_escapes_special_chars() -> None:
    spec = TallyLedgerSpec(
        ledger_name="Sharma & Sons <Interest>",
        parent_group="Indirect Incomes",
        opening_balance=14_200,
        company_name="Demo Firm",
        narration="AIS gap Rs. 14,200",
    )
    xml_text = build_ledger_envelope_xml(spec)
    root = ET.fromstring(xml_text)
    assert root.tag == "ENVELOPE"
    assert root.findtext(".//TALLYREQUEST") == "Import Data"
    ledger = root.find(".//LEDGER")
    assert ledger is not None
    assert ledger.attrib["NAME"] == "Sharma & Sons <Interest>"
    assert ledger.attrib["ACTION"] == "Create"
    assert ledger.findtext("PARENT") == "Indirect Incomes"
    assert ledger.findtext("OPENINGBALANCE") == "14200"


def test_export_tally_xml_writes_file_and_sha256(tmp_path: Path) -> None:
    spec = TallyLedgerSpec(ledger_name="Sharma", opening_balance=14_200)
    out_path, digest = export_tally_xml(spec, tmp_path, "client_01")
    assert out_path.is_file()
    assert len(digest) == 64
    assert "<OPENINGBALANCE>14200</OPENINGBALANCE>" in out_path.read_text(encoding="utf-8")


def test_post_tally_xml_blocks_non_loopback_host() -> None:
    xml_text = build_ledger_envelope_xml(TallyLedgerSpec(ledger_name="Sharma", opening_balance=100))
    with pytest.raises(ValueError, match="Non-loopback"):
        post_tally_xml(xml_text, endpoint="http://evil.example.com:9000")


def test_full_tally_flow_includes_fill_save_actions() -> None:
    payload = TallyLedgerPayload(
        client_id="client_01",
        ledger_name="Sharma Savings Interest",
        parent_group="Indirect Incomes",
        opening_balance=14_200,
    )
    flow = build_tally_ledger_flow(payload)
    assert [sg.name for sg in flow.subgoals] == ["gateway", "create-ledger", "fill-save"]
    actions = keyboard_ledger_fill_actions(payload)
    typed = [a.text for a in actions if a.action == "type"]
    hotkeys = [a.text for a in actions if a.action == "hotkey"]
    assert "Sharma Savings Interest" in typed
    assert "Indirect Incomes" in typed
    assert "14200" in typed
    assert "ctrl+a" in hotkeys
    assert "y" in hotkeys
