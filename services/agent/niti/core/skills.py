"""Skills as markdown (pattern from Hermes/OpenClaw): YAML frontmatter + body.

Only relevant skills are injected into the model's context. Selection is a
deterministic keyword match over name + description — no model calls.
"""

from __future__ import annotations

import re
from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict, Field

FRONTMATTER_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*\n?", re.DOTALL)


class Skill(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    description: str
    allowed_tools: list[str] = Field(default_factory=list)
    body: str


def load_skill(skill_dir: Path) -> Skill:
    """Parse one skills/<name>/SKILL.md directory."""
    path = skill_dir / "SKILL.md"
    text = path.read_text(encoding="utf-8")
    match = FRONTMATTER_RE.match(text)
    if match is None:
        raise ValueError(f"{path} is missing YAML frontmatter (--- name/description ---)")
    meta = yaml.safe_load(match.group(1)) or {}
    if not isinstance(meta, dict) or "name" not in meta or "description" not in meta:
        raise ValueError(f"{path} frontmatter needs at least name and description")
    return Skill(
        name=str(meta["name"]),
        description=str(meta["description"]),
        allowed_tools=[str(t) for t in meta.get("allowed_tools", [])],
        body=text[match.end() :].strip(),
    )


def load_skills(skills_dir: Path) -> list[Skill]:
    """Load every skills/<name>/SKILL.md under a directory, sorted by name."""
    skills = [
        load_skill(sub)
        for sub in sorted(skills_dir.iterdir())
        if sub.is_dir() and (sub / "SKILL.md").exists()
    ]
    return sorted(skills, key=lambda s: s.name)


def select_skills(instruction: str, skills: list[Skill]) -> list[Skill]:
    """Whole-word keyword match against name + description (case-insensitive)."""
    tokens = {t for t in re.findall(r"[a-z]{3,}", instruction.lower())}
    picked: list[Skill] = []
    for skill in skills:
        haystack = f"{skill.name} {skill.description}".lower()
        if any(re.search(rf"\b{re.escape(t)}\b", haystack) for t in tokens):
            picked.append(skill)
    return picked
