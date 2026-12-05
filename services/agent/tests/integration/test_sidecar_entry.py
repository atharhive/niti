"""The real app factory builds cleanly: services, registry, ollama client."""

from __future__ import annotations


def test_build_default_app_constructs_the_full_sidecar() -> None:
    from niti.api.app import build_default_app

    app = build_default_app()
    assert app.title == "Niti sidecar"
    paths = {getattr(route, "path", "") for route in app.routes}
    assert {"/health", "/command", "/outbox/flush", "/audit", "/ws"} <= paths


def test_sidecar_entry_rejects_unknown_mode() -> None:
    from niti.sidecar_entry import main

    assert main(["banana"]) == 2
