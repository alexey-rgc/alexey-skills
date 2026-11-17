"""The shape of a product record that crosses between parts."""

REQUIRED = {"product_id": str, "name": str, "price_pence": int}


def validate_product(record: dict) -> list[str]:
    """The reasons a record is invalid. An empty list means it is valid."""
    problems = []
    for field, kind in REQUIRED.items():
        if field not in record:
            problems.append(f"missing {field}")
        elif not isinstance(record[field], kind) or isinstance(record[field], bool):
            problems.append(f"{field} is not {kind.__name__}")
    if problems:
        return problems
    if record["price_pence"] < 0:
        problems.append("price_pence is negative")
    if not record["name"].strip():
        problems.append("name is empty")
    return problems
