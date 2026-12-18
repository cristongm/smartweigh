from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


Status = Literal["activo", "inactivo"]


class VehicleIn(BaseModel):
    plate: str = Field(min_length=1, max_length=20)
    name: str = ""
    type: Literal["Compactador"] = "Compactador"
    capacity_kg: float = Field(default=10500, gt=0, le=10500)
    status: Status = "activo"


class VehicleOut(VehicleIn, ORM):
    id: int


class DriverIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    identifier: str = Field(min_length=1, max_length=30)
    status: Status = "activo"


class DriverOut(DriverIn, ORM):
    id: int


class SectorIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = ""


class SectorOut(SectorIn, ORM):
    id: int


class RouteIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    sector_id: int
    description: str = ""
    status: Status = "activo"


class RouteOut(RouteIn, ORM):
    id: int
    sector_name: str = ""


class UserIn(BaseModel):
    username: str = Field(min_length=3, max_length=60)
    name: str = Field(min_length=1, max_length=120)
    password: str | None = Field(default=None, min_length=6)
    role: Literal["admin", "operador", "consulta"] = "consulta"
    active: bool = True


class UserOut(ORM):
    id: int
    username: str
    name: str
    role: str
    active: bool


class TripIn(BaseModel):
    weight_kg: float | None = Field(default=None, ge=0)
    time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")

    @field_validator("time", mode="before")
    @classmethod
    def empty_time(cls, v):
        return v or None


class CollectionIn(BaseModel):
    date: date
    vehicle_id: int
    driver_id: int | None = None
    route_id: int
    notes: str = ""
    effective_hours: float | None = Field(default=None, ge=0)
    total_hours: float | None = Field(default=None, gt=0)
    trips: list[TripIn] = Field(min_length=1, max_length=1)


class CostIn(BaseModel):
    period: str = Field(pattern=r"^\d{4}-\d{2}$")
    concept: str = Field(min_length=1, max_length=80)
    amount: float = Field(ge=0)
    is_baseline: bool = False

    @field_validator("amount")
    @classmethod
    def amount_must_be_integer(cls, value: float) -> float:
        if not value.is_integer():
            raise ValueError("El monto debe ser un número entero, sin decimales")
        return value


class CostOut(ORM):
    id: int
    period: str
    concept: str
    amount: float
    is_baseline: bool


class SettingsIn(BaseModel):
    productivity_baseline: float | None = Field(default=None, ge=0, le=100)
