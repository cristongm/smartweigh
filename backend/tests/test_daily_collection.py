import unittest
from datetime import date, timedelta
from types import SimpleNamespace

from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.app import models
from backend.app.database import get_db
from backend.app.main import app
from backend.app.security import can_write
from backend.app.seed import seed


class DailyCollectionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        models.Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            db.add_all([
                models.User(id=1, username="test", name="Test", hashed_password="unused"),
                models.Vehicle(id=1, plate="TEST-1", capacity_kg=10500),
                models.Vehicle(id=2, plate="TEST-2", capacity_kg=10500),
                models.Sector(id=1, name="Test"),
                models.Route(id=1, name="Ruta 1", sector_id=1),
                models.Route(id=2, name="Ruta 2", sector_id=1),
            ])
            db.commit()

        def db_override():
            with Session(self.engine) as db:
                yield db

        def user_override(db: Session = Depends(get_db)):
            self.assertIsNotNone(db.get(models.User, 1))
            return SimpleNamespace(id=1)

        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[can_write] = user_override
        self.client = TestClient(app)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        self.addCleanup(self.client.close)
        self.body = {
            "date": "2026-12-18", "vehicle_id": 1, "route_id": 1,
            "trips": [{"weight_kg": 6000}],
        }

    def test_one_trip_and_one_active_record_per_vehicle_day(self):
        created = self.client.post("/api/collections", json=self.body)
        self.assertEqual(created.status_code, 201, created.text)
        collection_id = created.json()["id"]
        two_trips = {**self.body, "trips": [{"weight_kg": 2000}, {"weight_kg": 3000}]}
        self.assertEqual(self.client.post("/api/collections", json=two_trips).status_code, 422)
        self.assertEqual(self.client.put(f"/api/collections/{collection_id}", json=two_trips).status_code, 422)
        duplicate = {**self.body, "route_id": 2}
        self.assertEqual(self.client.post("/api/collections?force=true", json=duplicate).status_code, 409)
        self.assertEqual(self.client.put(f"/api/collections/{collection_id}", json=self.body).status_code, 200)
        other = self.client.post("/api/collections", json={**self.body, "vehicle_id": 2})
        self.assertEqual(other.status_code, 201)
        self.assertEqual(self.client.put(f"/api/collections/{other.json()['id']}", json=self.body).status_code, 409)
        self.assertEqual(self.client.post("/api/collections", json={**self.body, "date": "2026-12-19"}).status_code, 201)
        invalid = {**self.body, "date": "2026-12-20", "trips": [{"weight_kg": 10501}]}
        self.assertEqual(self.client.post("/api/collections", json=invalid).status_code, 422)
        with Session(self.engine) as db:
            db.get(models.Collection, collection_id).status = "anulado"
            db.commit()
        self.assertEqual(self.client.post("/api/collections", json=self.body).status_code, 201)

    def test_seed_contains_one_trip_per_vehicle_per_day(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        models.Base.metadata.create_all(engine)
        with Session(engine) as db:
            seed(db)
            rows = list(db.scalars(select(models.Collection)).unique())
            self.assertTrue(rows)
            self.assertEqual(len(rows), len({(c.date, c.vehicle_id) for c in rows}))
            for collection in rows:
                self.assertEqual(len(collection.trips), 1)
                trip = collection.trips[0]
                self.assertTrue(trip.weight_kg is None or trip.weight_kg <= collection.vehicle.capacity_kg)
            self.assertTrue(any(c.date >= date.today() - timedelta(days=1) for c in rows))


if __name__ == "__main__":
    unittest.main()
