"""Pull-request stage: did this change's migrations reach the test database, and do the
access rules refuse what they should?"""

from postgrest.exceptions import APIError
from supabase import create_client

from support.env import require


def test_the_columns_the_code_reads_exist(test_db):
    # Fails with a database error if the pull request's migrations were not applied.
    test_db.table("scores").select("run_id,product_id,score").limit(1).execute()
    test_db.table("products").select("run_id,product_id,name,price_pence").limit(1).execute()


def test_a_visitor_who_is_not_signed_in_reads_no_scores(test_db, run_id):
    # Write a row first: reading nothing from an empty table would prove nothing.
    test_db.table("scores").insert({"run_id": run_id, "product_id": "p1", "score": 0.5}).execute()
    visitor = create_client(require("TEST_SUPABASE_URL"), require("TEST_SUPABASE_PUBLISHABLE_KEY"))
    try:
        seen = visitor.table("scores").select("*").eq("run_id", run_id).execute().data
    except APIError:
        seen = []  # refused outright, which is also a refusal
    finally:
        test_db.table("scores").delete().eq("run_id", run_id).execute()
    assert seen == []
