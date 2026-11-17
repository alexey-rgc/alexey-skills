"""Pull-request stage: the deployed preview of this change starts and answers."""

import httpx

from support.env import require


def test_the_preview_answers_its_health_check_at_this_commit():
    reply = httpx.get(f"{require('TEST_APP_URL')}/api/health", timeout=30)
    assert reply.status_code == 200
    assert reply.json()["commit"] == require("EXPECTED_COMMIT")
