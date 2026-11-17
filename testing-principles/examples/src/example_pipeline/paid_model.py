"""The real, paid model. Only the paid tests reach this, and only in an approved run."""

import httpx

URL = "https://openrouter.ai/api/v1/chat/completions"


class PaidModel:
    def __init__(self, api_key: str, model: str) -> None:
        self.api_key = api_key
        self.model = model

    def same_product(self, a: str, b: str) -> bool:
        question = f"Are these two listings the same product? Answer yes or no.\nA: {a}\nB: {b}"
        reply = httpx.post(
            URL,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={"model": self.model, "messages": [{"role": "user", "content": question}]},
            timeout=60,
        )
        reply.raise_for_status()
        answer = reply.json()["choices"][0]["message"]["content"]
        return answer.strip().lower().startswith("yes")
