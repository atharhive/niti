"""Policy engine: every action is auto, needs_approval or forbidden.

Fail-safe: unknown actions default to needs_approval (config/policy.yaml).
No email ever leaves without approval; Niti never files a return.
"""

from __future__ import annotations

import pytest

from niti.approvals.policy import ActionClass, classify, load_policy


@pytest.fixture(scope="module")
def policy():
    from niti.config import config_dir

    return load_policy(config_dir() / "policy.yaml")


class TestDefaults:
    def test_unknown_action_needs_approval(self, policy) -> None:
        assert classify("weird.thing", policy) is ActionClass.NEEDS_APPROVAL

    def test_local_reads_are_auto(self, policy) -> None:
        assert classify("pdf.extract", policy) is ActionClass.AUTO
        assert classify("mail.search", policy) is ActionClass.AUTO

    def test_tax_math_is_auto(self, policy) -> None:
        assert classify("tax.compute", policy) is ActionClass.AUTO
        assert classify("tax.reconcile", policy) is ActionClass.AUTO


class TestApprovalGates:
    def test_email_never_leaves_without_approval(self, policy) -> None:
        assert classify("outbox.queue_email", policy) is ActionClass.NEEDS_APPROVAL

    def test_every_vision_action_needs_approval(self, policy) -> None:
        assert classify("vision.click", policy) is ActionClass.NEEDS_APPROVAL
        assert classify("vision.type", policy) is ActionClass.NEEDS_APPROVAL


class TestForbiddenActions:
    def test_filing_is_never_allowed(self, policy) -> None:
        assert classify("tax.file_return", policy) is ActionClass.FORBIDDEN

    def test_file_deletion_is_never_allowed(self, policy) -> None:
        assert classify("file.delete", policy) is ActionClass.FORBIDDEN

    def test_smtp_bypass_is_never_allowed(self, policy) -> None:
        assert classify("outbox.send_direct", policy) is ActionClass.FORBIDDEN


class TestRuleOrdering:
    def test_first_match_wins_over_default(self) -> None:
        from niti.approvals.policy import Policy, PolicyRule

        custom = Policy(
            default_class=ActionClass.NEEDS_APPROVAL,
            rules=[
                PolicyRule(tool="*", action="*", action_class=ActionClass.FORBIDDEN),
                PolicyRule(tool="pdf", action="*", action_class=ActionClass.AUTO),
            ],
        )
        assert classify("pdf.extract", custom) is ActionClass.FORBIDDEN

    def test_policy_loads_from_yaml_shape(self, tmp_path) -> None:
        import yaml as _yaml

        data = {
            "default_class": "needs_approval",
            "rules": [
                {"tool": "pdf", "action": "*", "class": "auto"},
                {"tool": "*", "action": "file.delete", "class": "forbidden"},
            ],
            "overrides": {"vision_flow_approval_scope": "flow"},
        }
        path = tmp_path / "policy.yaml"
        path.write_text(_yaml.safe_dump(data), encoding="utf-8")
        loaded = load_policy(path)
        assert classify("pdf.extract", loaded) is ActionClass.AUTO
        assert classify("file.delete", loaded) is ActionClass.FORBIDDEN
        assert loaded.overrides["vision_flow_approval_scope"] == "flow"
