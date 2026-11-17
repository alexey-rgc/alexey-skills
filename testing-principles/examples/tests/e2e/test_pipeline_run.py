"""Nightly stage: one thin run through the deployed system.

Starts the real task in the job runner's test environment, waits for it, and reads what it
stored in the test database. That environment holds no paid credentials, so the deployed task
answers paid calls with its fake.
"""

import time

import httpx

from support.env import require

API = "https://api.trigger.dev"
TASK = "score-products"


def test_a_tiny_order_goes_from_trigger_to_stored_scores(test_db, run_id):
    headers = {"Authorization": f"Bearer {require('TEST_TRIGGER_SECRET_KEY')}"}
    rows = [
        {"run_id": run_id, "product_id": f"p{i}", "name": f"Cola {i + 1} x 330ml"} for i in range(3)
    ]
    test_db.table("products").insert(rows).execute()
    try:
        started = httpx.post(
            f"{API}/api/v1/tasks/{TASK}/trigger",
            headers=headers,
            json={"payload": {"runId": run_id}},
            timeout=30,
        )
        started.raise_for_status()
        task_run = started.json()["id"]

        deadline = time.monotonic() + 600
        while True:
            state = httpx.get(f"{API}/api/v3/runs/{task_run}", headers=headers, timeout=30).json()
            if state.get("isCompleted"):
                break
            assert time.monotonic() < deadline, "the task did not finish in ten minutes"
            time.sleep(5)

        assert state.get("isSuccess"), f"the task ended as {state.get('status')}"
        scores = test_db.table("scores").select("product_id").eq("run_id", run_id).execute().data
        assert sorted(s["product_id"] for s in scores) == ["p0", "p1", "p2"]
    finally:
        test_db.table("scores").delete().eq("run_id", run_id).execute()
        test_db.table("products").delete().eq("run_id", run_id).execute()
