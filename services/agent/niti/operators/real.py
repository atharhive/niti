"""Real laptop adapters: screen capture, input driving, template checkpoints.

Heavy libraries (mss, pynput/pyautogui, OpenCV) import lazily inside the
constructors/methods, so this module is importable on the CI/VPS while the
[vision] extra stays uninstalled there (ADR-0002). Everything here runs only
on the demo laptop, per docs/DEMO.md.
"""

from __future__ import annotations

import base64

from niti.operators.driver import Screen


class RealScreenSource:
    """mss capture normalized to logical pixels (UI-TARS pattern A)."""

    def __init__(self) -> None:
        try:
            import mss  # type: ignore[import-not-found]
        except ImportError as err:
            raise ImportError(
                "mss is not installed; install the vision extras on the laptop: "
                "pip install -e '.[vision]'"
            ) from err
        import ctypes

        scale = 1.0
        try:  # Windows HiDPI: report the true logical resolution
            ctypes.windll.user32.SetProcessDPIAware()  # type: ignore[attr-defined]
            scale = ctypes.windll.shcore.GetScaleFactorForDevice(0) / 100.0  # type: ignore[attr-defined]
        except (AttributeError, OSError):
            pass
        self._scale = scale
        self._mss = mss

    async def capture(self) -> Screen:
        import asyncio

        def grab() -> Screen:
            import mss.tools

            with self._mss.mss() as sct:
                monitor = sct.monitors[1]
                raw = sct.grab(monitor)
                png = mss.tools.to_png(raw.bgra, raw.size)
            return Screen(
                png=png,
                width=int(raw.width / self._scale),
                height=int(raw.height / self._scale),
            )

        return await asyncio.to_thread(grab)


class PyAutoGuiDriver:
    """pyautogui/pynput input driver. Keyboard-first: hotkeys beat pixel clicks."""

    def __init__(self) -> None:
        try:
            import pyautogui  # type: ignore[import-not-found]
        except ImportError as err:
            raise ImportError(
                "pyautogui is not installed; install the vision extras on the "
                "laptop: pip install -e '.[vision]'"
            ) from err
        pyautogui.FAILSAFE = True  # slam the mouse to a corner to abort
        self._gui = pyautogui

    def click(self, x: int, y: int) -> None:
        self._gui.moveTo(x, y, duration=0.15)  # visible, human-pace cursor
        self._gui.click()

    def double_click(self, x: int, y: int) -> None:
        self._gui.moveTo(x, y, duration=0.15)
        self._gui.doubleClick()

    def type_text(self, text: str) -> None:
        # natural speed so the overlay shows the entry being typed
        self._gui.write(text.strip(), interval=0.05)

    def hotkey(self, keys: str) -> None:
        parts = [k.strip().lower() for k in keys.replace("+", " ").split()]
        self._gui.hotkey(*parts)

    def scroll(self, dy: int) -> None:
        self._gui.scroll(dy)


class TemplateCheckpoint:
    """OpenCV template match against a saved reference crop of a key screen."""

    def __init__(self, reference_png: str, threshold: float = 0.75) -> None:
        try:
            import cv2  # type: ignore[import-not-found]  # noqa: F401
            import numpy as np  # type: ignore[import-not-found]  # noqa: F401
        except ImportError as err:
            raise ImportError(
                "opencv is not installed; install the vision extras on the "
                "laptop: pip install -e '.[vision]'"
            ) from err
        self._reference_png = reference_png
        self.threshold = threshold

    def check(self, screen: Screen) -> bool:
        import cv2
        import numpy as np

        reference = cv2.imread(self._reference_png, cv2.IMREAD_GRAYSCALE)
        if reference is None:
            raise FileNotFoundError(
                f"checkpoint reference {self._reference_png} missing — capture it "
                "on the laptop (docs/DEMO.md step 3)"
            )
        frame = np.frombuffer(screen.png, dtype=np.uint8)
        gray = cv2.imdecode(frame, cv2.IMREAD_GRAYSCALE)
        if gray is None:
            return False
        result = cv2.matchTemplate(gray, reference, cv2.TM_CCOEFF_NORMED)
        _, max_val, _, _ = cv2.minMaxLoc(result)
        return bool(max_val >= self.threshold)


def screen_to_b64(screen: Screen) -> str:
    """The VLM payload format for Ollama images."""
    return base64.b64encode(screen.png).decode()
