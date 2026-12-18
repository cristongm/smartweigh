import random
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .security import hash_password


def seed(db: Session):
    capacity_migration = "demo_vehicle_capacity_10500"
    if db.get(models.Setting, capacity_migration) is None:
        seed_capacities = {"AB-1234": 2000, "CD-5678": 2500, "EF-9012": 1800}
        vehicles = db.scalars(
            select(models.Vehicle).where(models.Vehicle.plate.in_(seed_capacities))
        )
        for vehicle in vehicles:
            if vehicle.capacity_kg == seed_capacities[vehicle.plate]:
                vehicle.capacity_kg = 10500
        db.add(models.Setting(key=capacity_migration, value="true"))
        db.commit()

    limit_migration = "vehicle_capacity_max_10500"
    if db.get(models.Setting, limit_migration) is None:
        for vehicle in db.scalars(
            select(models.Vehicle).where(models.Vehicle.capacity_kg > 10500)
        ):
            vehicle.capacity_kg = 10500
        db.add(models.Setting(key=limit_migration, value="true"))
        db.commit()

    type_migration = "vehicle_type_compactor_only"
    if db.get(models.Setting, type_migration) is None:
        for vehicle in db.scalars(select(models.Vehicle)):
            vehicle.type = "Compactador"
        db.add(models.Setting(key=type_migration, value="true"))
        db.commit()

    if db.scalar(select(models.User.id).limit(1)):
        return
    rnd = random.Random(7)

    db.add_all([
        models.User(username="admin", name="Administrador", role="admin", hashed_password=hash_password("admin123")),
        models.User(username="operador", name="Operador", role="operador", hashed_password=hash_password("operador123")),
        models.User(username="consulta", name="Consulta", role="consulta", hashed_password=hash_password("consulta123")),
    ])
    vehicles = [
        models.Vehicle(plate="AB-1234", name="Camión 01", type="Compactador", capacity_kg=10500),
        models.Vehicle(plate="CD-5678", name="Camión 02", type="Compactador", capacity_kg=10500),
        models.Vehicle(plate="EF-9012", name="Camión 03", type="Compactador", capacity_kg=10500),
    ]
    drivers = [
        models.Driver(name="Juan Pérez", identifier="11.111.111-1"),
        models.Driver(name="María Soto", identifier="22.222.222-2"),
        models.Driver(name="Carlos Rojas", identifier="33.333.333-3"),
    ]
    sectors = [models.Sector(name=n, description=f"Sector {n}") for n in ("Norte", "Centro", "Sur")]
    db.add_all(vehicles + drivers + sectors)
    db.flush()
    routes = [
        models.Route(name="Ruta N1", sector_id=sectors[0].id),
        models.Route(name="Ruta N2", sector_id=sectors[0].id),
        models.Route(name="Ruta C1", sector_id=sectors[1].id),
        models.Route(name="Ruta S1", sector_id=sectors[2].id),
        models.Route(name="Ruta S2", sector_id=sectors[2].id),
    ]
    db.add_all(routes)
    db.flush()

    today = date.today()
    admin = db.scalar(select(models.User).where(models.User.username == "admin"))
    for back in range(60, -1, -1):
        d = today - timedelta(days=back)
        if d.weekday() == 6:
            continue
        for v in rnd.sample(vehicles, rnd.randint(2, 3)):
            n = rnd.randint(2, 4)
            weighed_all = rnd.random() > 0.05
            weighed_count = n if weighed_all else n - 1
            daily_weight = round(rnd.uniform(0.55, 0.95) * v.capacity_kg, 0)
            trip_weights = [round(daily_weight / weighed_count, 0)] * weighed_count
            trip_weights[-1] += daily_weight - sum(trip_weights)
            total_h = 8.0
            c = models.Collection(
                date=d, vehicle_id=v.id, driver_id=rnd.choice(drivers).id, route_id=rnd.choice(routes).id,
                effective_hours=round(rnd.uniform(5.5, 7.5), 1), total_hours=total_h,
                reviewed=back > 10 and rnd.random() > 0.1,
                created_by_id=admin.id,
            )
            if c.reviewed:
                c.reviewed_by_id, c.reviewed_at = admin.id, datetime.utcnow()
            c.trips = [
                models.Trip(
                    number=i + 1,
                    weight_kg=None if (not weighed_all and i == n - 1) else trip_weights[i],
                    time=f"{8 + i * 2:02d}:00",
                )
                for i in range(n)
            ]
            db.add(c)

    base_month = (today.replace(day=1) - timedelta(days=90))
    for k, (concept, amount) in enumerate([("Combustible", 5200000), ("Mantenimiento", 1800000), ("Otros", 700000)]):
        db.add(models.CostRecord(period=base_month.strftime("%Y-%m"), concept=concept, amount=amount, is_baseline=True))
        for m in (0, 1):
            period = (today.replace(day=1) - timedelta(days=30 * m)).strftime("%Y-%m")
            db.add(models.CostRecord(period=period, concept=concept, amount=amount * rnd.uniform(0.88, 0.97)))

    for name, resp, status in [
        ("Definición de reglas operacionales", "Jefe de operaciones", "completada"),
        ("Construcción de catálogos", "Equipo TI", "completada"),
        ("Registro detallado de viajes", "Equipo TI", "en_curso"),
        ("Dashboard y KPI", "Equipo TI", "en_curso"),
        ("Pruebas y puesta en marcha", "Equipo TI", "pendiente"),
    ]:
        db.add(models.Activity(name=name, responsible=resp, status=status, due_date=today + timedelta(days=30)))
    db.add(models.Setting(key="productivity_baseline", value="65"))
    db.commit()
