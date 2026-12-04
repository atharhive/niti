"""Skills as markdown: YAML frontmatter + body, lazy and selectively injected."""

from __future__ import annotations

from pathlib import Path

import pytest

from niti.core.skills import Skill, load_skill, load_skills, select_skills


def _write_skill(dir_path: Path, name: str, description: str, tools: list[str], body: str) -> None:
    d = dir_path / name
    d.mkdir(parents=True)
    frontmatter = (
        f"---\nname: {name}\ndescription: {description}\nallowed_tools: [{', '.join(tools)}]\n---\n"
    )
    (d / "SKILL.md").write_text(frontmatter + body, encoding="utf-8")


class TestLoading:
    def test_load_skill_parses_frontmatter_and_body(self, tmp_path: Path) -> None:
        _write_skill(
            tmp_path,
            "itr-prep",
            "Prepare an ITR from documents",
            ["mail.search", "pdf.extract"],
            "# ITR prep\n1. Find the client's documents.",
        )
        skill = load_skill(tmp_path / "itr-prep")
        assert skill.name == "itr-prep"
        assert skill.description == "Prepare an ITR from documents"
        assert skill.allowed_tools == ["mail.search", "pdf.extract"]
        assert "Find the client's documents" in skill.body

    def test_load_skills_from_a_directory(self, tmp_path: Path) -> None:
        _write_skill(tmp_path, "itr-prep", "Prepare an ITR", ["pdf.extract"], "body a")
        _write_skill(tmp_path, "tally-entry", "Drive Tally", ["vision.act"], "body b")
        skills = load_skills(tmp_path)
        assert {s.name for s in skills} == {"itr-prep", "tally-entry"}

    def test_missing_frontmatter_raises_helpfully(self, tmp_path: Path) -> None:
        d = tmp_path / "broken"
        d.mkdir()
        (d / "SKILL.md").write_text("no frontmatter here", encoding="utf-8")
        with pytest.raises(ValueError, match="frontmatter"):
            load_skill(d)


class TestSelection:
    def test_selects_matching_skills_only(self, tmp_path: Path) -> None:
        _write_skill(
            tmp_path,
            "itr-prep",
            "Prepare ITR filing from Form 16 and AIS",
            ["pdf.extract"],
            "itr body",
        )
        _write_skill(
            tmp_path,
            "tally-entry",
            "Enter ledgers in Tally by driving the screen",
            ["vision.act"],
            "tally body",
        )
        skills = load_skills(tmp_path)
        picked = select_skills("Sharma ji ka ITR ready karo", skills)
        assert [s.name for s in picked] == ["itr-prep"]

    def test_tally_instruction_picks_tally_skill(self, tmp_path: Path) -> None:
        _write_skill(tmp_path, "itr-prep", "Prepare ITR filing", ["pdf.extract"], "itr body")
        _write_skill(
            tmp_path,
            "tally-entry",
            "Enter ledgers in Tally by driving the screen",
            ["vision.act"],
            "tally body",
        )
        skills = load_skills(tmp_path)
        picked = select_skills("Ab Tally mein Sharma ka ledger bana do", skills)
        assert [s.name for s in picked] == ["tally-entry"]

    def test_no_match_returns_empty(self, tmp_path: Path) -> None:
        _write_skill(tmp_path, "itr-prep", "Prepare ITR filing", ["pdf.extract"], "itr body")
        picked = select_skills("whats the weather", load_skills(tmp_path))
        assert picked == []

    def test_skill_is_a_typed_model(self) -> None:
        skill = Skill(name="x", description="y", allowed_tools=["a"], body="b")
        assert Skill.model_validate(skill.model_dump()) == skill
