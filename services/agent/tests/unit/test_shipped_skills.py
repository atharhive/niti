"""The shipped skills load from the package and select correctly."""

from __future__ import annotations

from pathlib import Path

from niti.core.skills import load_skills, select_skills

SKILLS_DIR = Path(__file__).resolve().parents[2] / "niti" / "skills"


def test_all_five_skills_ship_and_load() -> None:
    skills = load_skills(SKILLS_DIR)
    assert {s.name for s in skills} == {
        "client-followup",
        "itr-prep",
        "reconcile-ais",
        "tally-entry",
        "tracker-update",
    }
    for skill in skills:
        assert len(skill.body) > 50  # real instructions, not stubs
        assert skill.allowed_tools


def test_itr_instruction_picks_itr_prep() -> None:
    picked = select_skills("Sharma ji ka ITR ready karo", load_skills(SKILLS_DIR))
    assert [s.name for s in picked] == ["itr-prep"]


def test_tally_instruction_picks_tally_entry() -> None:
    picked = select_skills("Ab Tally mein Sharma ka ledger bana do", load_skills(SKILLS_DIR))
    assert [s.name for s in picked] == ["tally-entry"]


def test_every_skill_lists_only_registered_style_tool_names() -> None:
    for skill in load_skills(SKILLS_DIR):
        for tool in skill.allowed_tools:
            assert "." in tool or tool.startswith("vision"), f"{skill.name}: {tool}"
