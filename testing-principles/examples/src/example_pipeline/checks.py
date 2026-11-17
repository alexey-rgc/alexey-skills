"""The check a product file must pass before the pipeline accepts it."""

import duckdb

# Each query counts the rows that break one written expectation.
EXPECTATIONS = {
    "missing product id": "select count(*) from products where product_id is null",
    "duplicated product id": (
        "select coalesce(sum(n - 1), 0) from "
        "(select count(*) as n from products where product_id is not null group by product_id)"
    ),
    "negative price": "select count(*) from products where price_pence < 0",
}


def find_problems(parquet_path: str) -> dict[str, int]:
    """How many rows break each expectation. All zeros means the file is accepted."""
    con = duckdb.connect()
    con.execute(f"create view products as select * from read_parquet('{parquet_path}')")
    return {name: int(con.execute(sql).fetchone()[0]) for name, sql in EXPECTATIONS.items()}
