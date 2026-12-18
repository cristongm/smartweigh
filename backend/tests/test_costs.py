import unittest

from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.app import models, schemas
from backend.app.database import get_db
from backend.app.main import app
from backend.app.security import admin_only, current_user


class CostAmountTests(unittest.TestCase):
    def test_accepts_nonnegative_integer_amounts(self):
        for amount in (0, 5200000, 12.0):
            with self.subTest(amount=amount):
                cost = schemas.CostIn(period="2026-11", concept="Combustible", amount=amount)
                self.assertEqual(cost.amount, amount)

    def test_rejects_fractional_and_comma_amounts(self):
        for amount in (12.5, "12,5", -1):
            with self.subTest(amount=amount), self.assertRaises(ValidationError):
                schemas.CostIn(period="2026-11", concept="Combustible", amount=amount)

    def test_existing_fractional_amount_remains_readable(self):
        cost = models.CostRecord(id=1, period="2026-11", concept="Combustible", amount=12.5, is_baseline=False)
        self.assertEqual(schemas.CostOut.model_validate(cost).amount, 12.5)


class CostApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool,
        )
        models.Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            db.add(models.CostRecord(period="2026-11", concept="Anterior", amount=12.5, is_baseline=False))
            db.commit()

        def db_override():
            with Session(self.engine) as db:
                yield db

        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[current_user] = lambda: None
        app.dependency_overrides[admin_only] = lambda: None
        self.client = TestClient(app)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        self.addCleanup(self.client.close)

    def test_create_update_and_list(self):
        body = {"period": "2026-11", "concept": "Combustible", "amount": 120, "is_baseline": False}
        self.assertEqual(self.client.get("/api/costs").json()[0]["amount"], 12.5)
        created = self.client.post("/api/costs", json=body)
        self.assertEqual(created.status_code, 201)
        cost_id = created.json()["id"]
        for invalid in (12.5, "12,5"):
            with self.subTest(amount=invalid):
                self.assertEqual(self.client.post("/api/costs", json={**body, "amount": invalid}).status_code, 422)
                self.assertEqual(self.client.put(f"/api/costs/{cost_id}", json={**body, "amount": invalid}).status_code, 422)
        self.assertEqual(self.client.put(f"/api/costs/{cost_id}", json={**body, "amount": 250}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
