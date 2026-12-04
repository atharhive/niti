"""The real laptop adapters fail soft without the [vision] extras.

On this box the extras are deliberately not installed (ADR-0002); every
constructor must say so clearly instead of crashing cryptically.
"""

from __future__ import annotations

import base64

import pytest


def test_screen_source_needs_vision_extras() -> None:
    from niti.operators.real import RealScreenSource

    with pytest.raises(ImportError, match="vision extras"):
        RealScreenSource()


def test_input_driver_needs_vision_extras() -> None:
    from niti.operators.real import PyAutoGuiDriver

    with pytest.raises(ImportError, match="vision extras"):
        PyAutoGuiDriver()


def test_template_checkpoint_needs_vision_extras() -> None:
    from niti.operators.real import TemplateCheckpoint

    with pytest.raises(ImportError, match="vision extras"):
        TemplateCheckpoint("gateway.png")


def test_screen_to_b64_is_pure() -> None:
    from niti.operators.real import screen_to_b64
    from niti.operators.driver import Screen

    screen = Screen(png=b"fakepng", width=10, height=10)
    assert screen_to_b64(screen) == base64.b64encode(b"fakepng").decode()
