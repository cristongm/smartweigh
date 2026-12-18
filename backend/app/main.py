import io
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordRequestForm
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import analytics, models, schemas
from .database import Base, SessionLocal, engine, get_db
from .security import admin_only, can_write, create_token, current_user, hash_password, verify_password

app = FastAPI(title="SmartWeigh API", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "https://cristongm.github.io"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    from .seed import seed

    with SessionLocal() as db:
        seed(db)


def audit(db: Session, entity: str, entity_id: int, action: str, user: models.User, detail: str = ""):
    db.add(models.AuditLog(entity=entity, entity_id=entity_id, action=action, user_id=user.id, detail=detail))


def commit(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Conflicto: valor duplicado o registro en uso")


# ---------- Auth ----------
@app.post("/api/auth/login")
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.username == form.username))
    if not user or not user.active or not verify_password(form.password, user.hashed_password):
        raise HTTPException(401, "Usuario o contraseña incorrectos")
    return {"access_token": create_token(user), "token_type": "bearer", "user": schemas.UserOut.model_validate(user)}


@app.get("/api/auth/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(current_user)):
    return user


# ---------- Catalogs ----------
def catalog(path: str, Model, In, Out, tag: str, to_out=None):
    r = APIRouter(prefix=f"/api/{path}", tags=[tag])
    ser = to_out or (lambda o: Out.model_validate(o))

    @r.get("", response_model=list[Out])
    def list_(db: Session = Depends(get_db), _=Depends(current_user)):
        return [ser(o) for o in db.scalars(select(Model).order_by(Model.id)).unique()]

    @r.post("", response_model=Out, status_code=201)
    def create(data: In, db: Session = Depends(get_db), _=Depends(admin_only)):
        obj = Model(**data.model_dump())
        db.add(obj)
        commit(db)
        db.refresh(obj)
        return ser(obj)

    @r.put("/{item_id}", response_model=Out)
    def update(item_id: int, data: In, db: Session = Depends(get_db), _=Depends(admin_only)):
        obj = db.get(Model, item_id)
        if not obj:
            raise HTTPException(404, "No encontrado")
        for k, v in data.model_dump().items():
            setattr(obj, k, v)
        commit(db)
        db.refresh(obj)
        return ser(obj)

    @r.delete("/{item_id}", status_code=204)
    def delete(item_id: int, db: Session = Depends(get_db), _=Depends(admin_only)):
        obj = db.get(Model, item_id)
        if not obj:
            raise HTTPException(404, "No encontrado")
        db.delete(obj)
        commit(db)

    app.include_router(r)


def route_out(o: models.Route):
    d = schemas.RouteOut.model_validate(o)
    d.sector_name = o.sector.name if o.sector else ""
    return d


catalog("vehicles", models.Vehicle, schemas.VehicleIn, schemas.VehicleOut, "Vehículos")
catalog("drivers", models.Driver, schemas.DriverIn, schemas.DriverOut, "Conductores")
catalog("sectors", models.Sector, schemas.SectorIn, schemas.SectorOut, "Sectores")
catalog("routes", models.Route, schemas.RouteIn, schemas.RouteOut, "Rutas", route_out)
catalog("costs", models.CostRecord, schemas.CostIn, schemas.CostOut, "Costos")
catalog("activities", models.Activity, schemas.ActivityIn, schemas.ActivityOut, "Actividades")


# ---------- Users ----------
users = APIRouter(prefix="/api/users", tags=["Usuarios"])


@users.get("", response_model=list[schemas.UserOut])
def list_users(db: Session = Depends(get_db), _=Depends(admin_only)):
    return list(db.scalars(select(models.User).order_by(models.User.id)))


@users.post("", response_model=schemas.UserOut, status_code=201)
def create_user(data: schemas.UserIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    if not data.password:
        raise HTTPException(422, "La contraseña es obligatoria")
    u = models.User(
        username=data.username, name=data.name, role=data.role, active=data.active,
        hashed_password=hash_password(data.password),
    )
    db.add(u)
    commit(db)
    return u


@users.put("/{user_id}", response_model=schemas.UserOut)
def update_user(user_id: int, data: schemas.UserIn, db: Session = Depends(get_db), me=Depends(admin_only)):
    u = db.get(models.User, user_id)
    if not u:
        raise HTTPException(404, "No encontrado")
    if u.id == me.id and (data.role != "admin" or not data.active):
        raise HTTPException(400, "No puedes quitarte el rol de administrador ni desactivarte")
    u.username, u.name, u.role, u.active = data.username, data.name, data.role, data.active
    if data.password:
        u.hashed_password = hash_password(data.password)
    commit(db)
    return u


app.include_router(users)


# ---------- Collections ----------
def collection_out(c: models.Collection) -> dict:
    kg = analytics.col_kg(c)
    return {
        "id": c.id,
        "date": c.date.isoformat(),
        "vehicle_id": c.vehicle_id,
        "vehicle": c.vehicle.name or c.vehicle.plate,
        "plate": c.vehicle.plate,
        "driver_id": c.driver_id,
        "driver": c.driver.name if c.driver else None,
        "route_id": c.route_id,
        "route": c.route.name,
        "sector_id": c.route.sector_id,
        "sector": c.route.sector.name,
        "notes": c.notes,
        "status": c.status,
        "effective_hours": c.effective_hours,
        "total_hours": c.total_hours,
        "reviewed": c.reviewed,
        "reviewed_by": c.reviewed_by.name if c.reviewed_by else None,
        "reviewed_at": c.reviewed_at.isoformat() if c.reviewed_at else None,
        "trips": [{"number": t.number, "weight_kg": t.weight_kg, "time": t.time} for t in c.trips],
        "trips_count": len(c.trips),
        "total_kg": round(kg, 1),
        "unweighed": sum(1 for t in c.trips if t.weight_kg is None),
    }


def common_filters(
    date_from: date | None = None,
    date_to: date | None = None,
    vehicle_id: int | None = None,
    driver_id: int | None = None,
    route_id: int | None = None,
    sector_id: int | None = None,
):
    return dict(date_from=date_from, date_to=date_to, vehicle_id=vehicle_id, driver_id=driver_id,
                route_id=route_id, sector_id=sector_id)


def validate_refs(db: Session, data: schemas.CollectionIn) -> models.Vehicle:
    v = db.get(models.Vehicle, data.vehicle_id)
    r = db.get(models.Route, data.route_id)
    if not v or v.status != "activo":
        raise HTTPException(422, "Vehículo inválido o inactivo")
    if not r or r.status != "activo":
        raise HTTPException(422, "Ruta inválida o inactiva")
    if data.driver_id:
        d = db.get(models.Driver, data.driver_id)
        if not d or d.status != "activo":
            raise HTTPException(422, "Conductor inválido o inactivo")
    if data.effective_hours is not None and data.total_hours and data.effective_hours > data.total_hours:
        raise HTTPException(422, "Las horas efectivas no pueden superar las horas totales")
    return v


def check_duplicate(db: Session, data: schemas.CollectionIn, exclude_id: int | None, force: bool):
    if force:
        return
    q = select(models.Collection).where(
        models.Collection.date == data.date,
        models.Collection.vehicle_id == data.vehicle_id,
        models.Collection.route_id == data.route_id,
        models.Collection.driver_id == data.driver_id,
        models.Collection.status == "activo",
    )
    if exclude_id:
        q = q.where(models.Collection.id != exclude_id)
    if db.scalars(q).first():
        raise HTTPException(409, detail={"code": "duplicate", "message": "Ya existe un registro con la misma fecha, vehículo, ruta y conductor."})


def check_daily_capacity(
    db: Session,
    data: schemas.CollectionIn,
    vehicle: models.Vehicle,
    current: models.Collection | None = None,
):
    q = select(models.Collection).where(
        models.Collection.date == data.date,
        models.Collection.vehicle_id == data.vehicle_id,
        models.Collection.status == "activo",
    )
    if current:
        q = q.where(models.Collection.id != current.id)
    existing = list(db.scalars(q).unique())
    existing_kg = sum(analytics.col_kg(c) for c in existing)
    submitted_kg = sum(t.weight_kg or 0 for t in data.trips)
    daily_kg = existing_kg + submitted_kg
    if daily_kg <= vehicle.capacity_kg:
        return

    previous_daily_kg = existing_kg
    if current and current.date == data.date and current.vehicle_id == data.vehicle_id:
        previous_daily_kg += analytics.col_kg(current)
    if current and previous_daily_kg > vehicle.capacity_kg and daily_kg <= previous_daily_kg:
        return

    raise HTTPException(
        422,
        f"El total recolectado por este vehículo el {data.date} sería {daily_kg:.1f} kg, "
        f"por encima de su capacidad máxima de {vehicle.capacity_kg:.1f} kg.",
    )


def apply_data(c: models.Collection, data: schemas.CollectionIn):
    c.date, c.vehicle_id, c.driver_id, c.route_id = data.date, data.vehicle_id, data.driver_id, data.route_id
    c.notes, c.effective_hours, c.total_hours = data.notes, data.effective_hours, data.total_hours
    c.trips = [models.Trip(number=i + 1, weight_kg=t.weight_kg, time=t.time) for i, t in enumerate(data.trips)]


def load(db: Session, cid: int) -> models.Collection:
    c = db.get(models.Collection, cid)
    if not c:
        raise HTTPException(404, "Registro no encontrado")
    return c


col = APIRouter(prefix="/api/collections", tags=["Registros"])


@col.get("")
def list_collections(
    filters: dict = Depends(common_filters),
    status: str | None = None,
    reviewed: bool | None = None,
    db: Session = Depends(get_db),
    _=Depends(current_user),
):
    rows = analytics.filtered_collections(db, include_void=True, **filters)
    if status:
        rows = [c for c in rows if c.status == status]
    if reviewed is not None:
        rows = [c for c in rows if c.reviewed == reviewed]
    return [collection_out(c) for c in rows]


@col.get("/{cid}")
def get_collection(cid: int, db: Session = Depends(get_db), _=Depends(current_user)):
    return collection_out(load(db, cid))


@col.post("", status_code=201)
def create_collection(data: schemas.CollectionIn, force: bool = False, db: Session = Depends(get_db), user=Depends(can_write)):
    vehicle = validate_refs(db, data)
    check_duplicate(db, data, None, force)
    check_daily_capacity(db, data, vehicle)
    c = models.Collection(created_by_id=user.id)
    apply_data(c, data)
    db.add(c)
    db.flush()
    audit(db, "collection", c.id, "crear", user, f"{len(data.trips)} viajes")
    commit(db)
    return collection_out(load(db, c.id))


@col.put("/{cid}")
def update_collection(cid: int, data: schemas.CollectionIn, force: bool = False, db: Session = Depends(get_db), user=Depends(can_write)):
    c = load(db, cid)
    if c.status == "anulado":
        raise HTTPException(400, "El registro está anulado")
    vehicle = validate_refs(db, data)
    check_duplicate(db, data, cid, force)
    check_daily_capacity(db, data, vehicle, c)
    old = analytics.col_kg(c)
    apply_data(c, data)
    c.reviewed, c.reviewed_by_id, c.reviewed_at = False, None, None
    audit(db, "collection", cid, "editar", user, f"Peso anterior {old:.1f} kg")
    commit(db)
    return collection_out(load(db, cid))


@col.post("/{cid}/void")
def void_collection(cid: int, db: Session = Depends(get_db), user=Depends(admin_only)):
    c = load(db, cid)
    c.status = "anulado"
    audit(db, "collection", cid, "anular", user)
    commit(db)
    return collection_out(c)


@col.post("/{cid}/review")
def review_collection(cid: int, reviewed: bool = True, db: Session = Depends(get_db), user=Depends(admin_only)):
    c = load(db, cid)
    c.reviewed = reviewed
    c.reviewed_by_id = user.id if reviewed else None
    c.reviewed_at = datetime.utcnow() if reviewed else None
    audit(db, "collection", cid, "revisar" if reviewed else "quitar revisión", user)
    commit(db)
    return collection_out(load(db, cid))


@col.get("/{cid}/history")
def history(cid: int, db: Session = Depends(get_db), _=Depends(current_user)):
    rows = db.scalars(
        select(models.AuditLog)
        .where(models.AuditLog.entity == "collection", models.AuditLog.entity_id == cid)
        .order_by(models.AuditLog.id.desc())
    ).unique()
    return [
        {"action": a.action, "detail": a.detail, "user": a.user.name if a.user else None, "at": a.created_at.isoformat()}
        for a in rows
    ]


app.include_router(col)


# ---------- Dashboard / KPIs ----------
@app.get("/api/dashboard")
def dashboard(
    filters: dict = Depends(common_filters),
    group: str = Query("day", pattern="^(day|week|month)$"),
    db: Session = Depends(get_db),
    _=Depends(current_user),
):
    if not filters["date_from"] or not filters["date_to"]:
        filters["date_to"] = filters["date_to"] or date.today()
        filters["date_from"] = filters["date_from"] or filters["date_to"] - timedelta(days=29)
    df, dt = filters.pop("date_from"), filters.pop("date_to")
    return analytics.dashboard(db, df, dt, group, **filters)


@app.get("/api/kpis")
def kpis(date_from: date, date_to: date, db: Session = Depends(get_db), _=Depends(current_user)):
    return {
        "kpis": analytics.extra_kpis(db, date_from, date_to),
        "productivity_baseline": analytics.get_setting(db, "productivity_baseline"),
    }


@app.put("/api/settings")
def save_settings(data: schemas.SettingsIn, db: Session = Depends(get_db), _=Depends(admin_only)):
    if data.productivity_baseline is not None:
        db.merge(models.Setting(key="productivity_baseline", value=str(data.productivity_baseline)))
        commit(db)
    return {"ok": True}


# ---------- Reports ----------
@app.get("/api/reports/collections.xlsx")
def report_xlsx(filters: dict = Depends(common_filters), db: Session = Depends(get_db), _=Depends(current_user)):
    rows = analytics.filtered_collections(db, **filters)
    wb = Workbook()
    ws = wb.active
    ws.title = "Registros"
    head = ["ID", "Fecha", "Vehículo", "Patente", "Conductor", "Sector", "Ruta", "Viajes", "Total kg",
            "Prom. kg/viaje", "Revisado", "Observaciones"]
    ws.append(head)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="162E35")
    for c in rows:
        kg, n = analytics.col_kg(c), len(c.trips)
        ws.append([c.id, c.date, c.vehicle.name or c.vehicle.plate, c.vehicle.plate,
                   c.driver.name if c.driver else "", c.route.sector.name, c.route.name, n,
                   round(kg, 1), round(kg / n, 1) if n else None, "Sí" if c.reviewed else "No", c.notes])
    ws2 = wb.create_sheet("Viajes")
    ws2.append(["Registro", "Fecha", "Vehículo", "Ruta", "N° viaje", "Peso kg", "Hora"])
    for cell in ws2[1]:
        cell.font = Font(bold=True)
    for c in rows:
        for t in c.trips:
            ws2.append([c.id, c.date, c.vehicle.name or c.vehicle.plate, c.route.name, t.number, t.weight_kg, t.time])
    for sheet in wb.worksheets:
        for column in sheet.columns:
            sheet.column_dimensions[column[0].column_letter].width = 16
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=smartweigh_registros.xlsx"},
    )
