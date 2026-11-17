"""The stage's store on Supabase. Used against the test project in the integration tests."""


class SupabaseStore:
    def __init__(self, client):
        self.client = client

    def unscored_products(self, run_id: str) -> list[dict]:
        products = (
            self.client.table("products").select("product_id,name").eq("run_id", run_id).execute()
        ).data
        done = (
            self.client.table("scores").select("product_id").eq("run_id", run_id).execute()
        ).data
        scored = {row["product_id"] for row in done}
        return [p for p in products if p["product_id"] not in scored]

    def save_score(self, run_id: str, product_id: str, score: float) -> None:
        row = {"run_id": run_id, "product_id": product_id, "score": score}
        self.client.table("scores").upsert(row, on_conflict="run_id,product_id").execute()
