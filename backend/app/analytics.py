from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Activity, Collection, CostRecord, Setting


def filtered_collections(
    db: Session,
    date_from: date | None = None,
    date_to: date | None = None,
    vehicle_id: int | None = None,
    driver_id: int | None = None,
    route_id: int | None = None,
    sector_id: int | None = None,
    include_void: bool = False,
) -> list[Collection]:
    q = select(Collection)
    if not include_void:
        q = q.where(Collection.status == "activo")
    if date_from:
        q = q.where(Collection.date >= date_from)
    if date_to:
        q = q.where(Collection.date <= date_to)
    if vehicle_id:
        q = q.where(Collection.vehicle_id == vehicle_id)
    if driver_id:
        q = q.where(Collection.driver_id == driver_id)
    if route_id:
        q = q.where(Collection.route_id == route_id)
    rows = list(db.scalars(q.order_by(Collection.date.desc(), Collection.id.desc())).unique())
    if sector_id:
        rows = [c for c in rows if c.route.sector_id == sector_id]
    return rows


def col_kg(c: Collection) -> float:
    return sum(t.weight_kg or 0 for t in c.trips)


def _totals(cols: list[Collection]) -> dict:
    kg = sum(col_kg(c) for c in cols)
    trips = sum(len(c.trips) for c in cols)
    weighed = [t for c in cols for t in c.trips if t.weight_kg is not None]
    weighed_kg = sum(t.weight_kg for t in weighed)
    cap = sum(c.vehicle.capacity_kg for c in cols for t in c.trips if t.weight_kg is not None)
    return {
        "total_kg": round(kg, 1),
        "total_tons": round(kg / 1000, 2),
        "trips": trips,
        "avg_kg_per_trip": round(weighed_kg / len(weighed), 1) if weighed else None,
        "efficiency": round(weighed_kg / cap * 100, 1) if cap else None,
    }


def _bucket(d: date, group: str) -> str:
    if group == "month":
        return d.strftime("%Y-%m")
    if group == "week":
        return (d - timedelta(days=d.weekday())).isoformat()
    return d.isoformat()


def _grouped(cols, key_fn) -> list[dict]:
    acc: dict = defaultdict(lambda: {"kg": 0.0, "trips": 0, "records": 0})
    for c in cols:
        a = acc[key_fn(c)]
        a["kg"] += col_kg(c)
        a["trips"] += len(c.trips)
        a["records"] += 1
    return [{"name": k, "kg": round(v["kg"], 1), "trips": v["trips"], "records": v["records"]} for k, v in acc.items()]


def dashboard(db: Session, date_from, date_to, group="day", **filters) -> dict:
    cols = filtered_collections(db, date_from, date_to, **filters)
    series = _grouped(cols, lambda c: _bucket(c.date, group))
    series.sort(key=lambda r: r["name"])

    by_vehicle = _grouped(cols, lambda c: c.vehicle.name or c.vehicle.plate)
    cap_by_vehicle: dict = defaultdict(lambda: [0.0, 0.0, 0.0])
    for c in cols:
        k = c.vehicle.name or c.vehicle.plate
        cap_by_vehicle[k][2] = c.vehicle.capacity_kg
        for t in c.trips:
            if t.weight_kg is not None:
                cap_by_vehicle[k][0] += t.weight_kg
                cap_by_vehicle[k][1] += c.vehicle.capacity_kg
    for r in by_vehicle:
        w, cap, max_capacity = cap_by_vehicle[r["name"]]
        r["capacity_kg"] = round(cap, 1)
        r["max_capacity_kg"] = round(max_capacity, 1)
        r["utilization"] = round(w / cap * 100, 1) if cap else None
    by_vehicle.sort(key=lambda r: -r["kg"])

    by_sector = sorted(_grouped(cols, lambda c: c.route.sector.name), key=lambda r: -r["kg"])
    by_route = sorted(_grouped(cols, lambda c: c.route.name), key=lambda r: -r["kg"])

    previous = None
    if date_from and date_to:
        span = (date_to - date_from).days + 1
        pf, pt = date_from - timedelta(days=span), date_from - timedelta(days=1)
        previous = _totals(filtered_collections(db, pf, pt, **filters))

    return {
        "kpis": _totals(cols),
        "previous": previous,
        "series": series,
        "by_vehicle": by_vehicle,
        "by_sector": by_sector,
        "by_route": by_route,
    }


def _pct(num, den):
    return round(num / den * 100, 1) if den else None


def _months(a: date, b: date) -> list[str]:
    out, y, m = [], a.year, a.month
    while (y, m) <= (b.year, b.month):
        out.append(f"{y}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def get_setting(db: Session, key: str) -> float | None:
    s = db.get(Setting, key)
    try:
        return float(s.value) if s else None
    except ValueError:
        return None


def extra_kpis(db: Session, date_from: date, date_to: date) -> list[dict]:
    cols = filtered_collections(db, date_from, date_to)

    def complete(c: Collection) -> bool:
        return bool(c.date and c.vehicle_id and c.driver_id and c.route_id and c.trips) and all(
            t.weight_kg is not None for t in c.trips
        )

    trips = [t for c in cols for t in c.trips]
    eff = [c for c in cols if c.effective_hours is not None and c.total_hours]
    prod = _pct(sum(c.effective_hours for c in eff), sum(c.total_hours for c in eff))
    baseline = get_setting(db, "productivity_baseline")
    prod_goal = round(baseline * 1.2, 1) if baseline else None

    periods = _months(date_from, date_to)
    base_rows = list(db.scalars(select(CostRecord).where(CostRecord.is_baseline.is_(True))))
    base_months = {r.period for r in base_rows}
    initial = sum(r.amount for r in base_rows) / len(base_months) if base_months else None
    cur_rows = list(
        db.scalars(select(CostRecord).where(CostRecord.is_baseline.is_(False), CostRecord.period.in_(periods)))
    )
    cur_months = {r.period for r in cur_rows}
    current = sum(r.amount for r in cur_rows) / len(cur_months) if cur_months else None
    cost_red = _pct(initial - current, initial) if initial and current is not None else None

    acts = list(db.scalars(select(Activity)))
    done = sum(1 for a in acts if a.status == "completada")

    def row(n, name, formula, value, goal, freq, ok, detail=""):
        return {
            "n": n, "name": name, "formula": formula, "value": value, "goal": goal,
            "frequency": freq, "met": None if value is None else ok, "detail": detail,
        }

    rev = sum(1 for c in cols if c.reviewed)
    comp = sum(1 for c in cols if complete(c))
    weighed = sum(1 for t in trips if t.weight_kg is not None)
    return [
        row(1, "Cumplimiento de revisión de registros", "(Registros revisados / Total) × 100",
            _pct(rev, len(cols)), "100%", "Mensual", (_pct(rev, len(cols)) or 0) >= 100, f"{rev} de {len(cols)} registros"),
        row(2, "Integridad de los registros", "(Registros completos / Total) × 100",
            _pct(comp, len(cols)), "95%", "Semanal", (_pct(comp, len(cols)) or 0) >= 95, f"{comp} de {len(cols)} registros"),
        row(3, "Cobertura de pesajes por viaje", "(Viajes con pesaje / Total de viajes) × 100",
            _pct(weighed, len(trips)), "95%", "Semanal", (_pct(weighed, len(trips)) or 0) >= 95, f"{weighed} de {len(trips)} viajes"),
        row(4, "Productividad por camión", "(Horas efectivas / Horas totales) × 100",
            prod, f"≥ {prod_goal}% (+20% vs línea base)" if prod_goal else "+20% vs línea base (definir línea base)",
            "Mensual", prod is not None and prod_goal is not None and prod >= prod_goal,
            f"Línea base: {baseline}%" if baseline else "Sin línea base"),
        row(5, "Reducción de costos operacionales", "[(Costo inicial − Costo actual) / Costo inicial] × 100",
            cost_red, "Reducir 10%", "Mensual", (cost_red or 0) >= 10,
            "" if initial is None else f"Inicial {initial:,.0f} · Actual " + ("-" if current is None else f"{current:,.0f}")),
        row(6, "Cumplimiento de implementación tecnológica", "(Actividades completadas / Total planificadas) × 100",
            _pct(done, len(acts)), "100% en 6 meses", "Mensual", (_pct(done, len(acts)) or 0) >= 100,
            f"{done} de {len(acts)} actividades"),
    ]
