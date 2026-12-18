# SmartWeigh

Plataforma web para registrar la recolección de residuos y calcular indicadores (React + FastAPI/uvicorn).

## Ejecutar

Backend (puerto 8010):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8010
```

Frontend (proxy `/api` → 8010; cambiar en `frontend/vite.config.js` si usas otro puerto):

```powershell
cd frontend
npm install
npm run dev
```

Abrir http://localhost:5173. Docs de la API: http://127.0.0.1:8010/docs

Usuarios demo (datos ficticios sembrados al primer arranque):
`admin/admin123` · `operador/operador123` · `consulta/consulta123`

Los nuevos montos de costos operacionales deben ser números enteros, sin comas ni decimales. Los montos anteriores con decimales se conservan; para editarlos, ingresa un monto entero.

Cada turno se registra con un solo recorrido y solo puede haber un registro activo por vehículo y día. Los datos de demostración nuevos respetan esta regla; los registros anteriores no se modifican automáticamente.

## Base de datos

SQLite por defecto (`backend/smartweigh.db`). Para MySQL:

```powershell
$env:DATABASE_URL = "mysql+pymysql://user:pass@localhost:3306/smartweigh"
$env:SECRET_KEY = "<clave-larga-aleatoria>"
```

## Roles

- **admin**: todo (catálogos, usuarios, anular, marcar revisado).
- **operador**: crear/editar registros.
- **consulta**: solo lectura (dashboard, registros, reportes).
