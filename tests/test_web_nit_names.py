"""Freeze the hosted Quick Audit NIT set to real engine check names.

The NIT set in web/app.js is a JS literal; nothing fails if someone adds
a name that the engine never emits (e.g. robots_txt/sitemap were dropped
from SHOP_LINE in Round 6 because they are not F(url, "...") names).
This test reads web/app.js as text, extracts the NIT names, and asserts
each is a real ENGINE_CHECKS name from aafc_engine/services.py — plus
asserts the booking-pinning checks are never demoted to NIT.

No network. No JS runner.
"""

import re
from pathlib import Path

from aafc_engine.services import ENGINE_CHECKS

REPO = Path(__file__).resolve().parents[1]
APP_JS = REPO / "web" / "app.js"

# Booking-pinning checks: must stay main findings, never "Smaller items".
FORBIDDEN_IN_NIT = {
    "cta", "forms", "viewport", "https",
    "fetch", "http_status", "broken_links", "ttfb",
}


def _nit_names() -> set:
    text = APP_JS.read_text(encoding="utf-8")
    match = re.search(r"const NIT = new Set\(\[([^\]]*)\]\)", text)
    assert match, "NIT literal not found in web/app.js"
    return set(re.findall(r'"([^"]+)"', match.group(1)))


def test_nit_set_nonempty():
    assert _nit_names(), "NIT set must not be empty"


def test_nit_names_are_real_engine_checks():
    unknown = _nit_names() - ENGINE_CHECKS
    assert not unknown, f"NIT names not in ENGINE_CHECKS: {sorted(unknown)}"


def test_nit_never_hides_booking_pins():
    bad = _nit_names() & FORBIDDEN_IN_NIT
    assert not bad, f"booking-pinning checks must not be NIT: {sorted(bad)}"
