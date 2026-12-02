# Llantas y Servicios La Huerta

Sistema web para coordinar la recepción, el servicio en taller, las solicitudes de piezas, el cobro y la entrega de vehículos.

- Frontend: React + Vite (`frontend/`), http://localhost:5173
- Backend: Node.js + Express (`backend/`), http://localhost:3000
- Base de datos: MySQL 8.4 (`database/schema.sql`)

## Instalación

1. Crear la base de datos (como root, borra y recrea `llantera_lh`):

   ```powershell
   mysql -u root -p --default-character-set=utf8mb4 -e "source database/schema.sql"
   ```

2. Configurar el backend: copiar `backend/.env.example` a `backend/.env` y llenar `DB_PASSWORD` y `JWT_SECRET`.

3. Instalar y ejecutar:

   ```powershell
   cd backend; npm install; npm run dev
   ```

   ```powershell
   cd frontend; npm install; npm run dev
   ```

El usuario inicial es `admin` (Administrador); el sistema pide cambiar su contraseña en el primer inicio de sesión.

## Roles

| Rol | Puede |
| --- | --- |
| Mecánico | Tomar órdenes, cambiar estatus, registrar diagnóstico y solicitar piezas |
| Recepción | Registrar clientes, vehículos y órdenes; atender piezas; cobrar y entregar |
| Administrador | Todo lo de Recepción, administrar usuarios, autorizar piezas y aplicar descuentos a clientes de mayoreo |

## Flujo de una orden

Recibido → En diagnóstico → En proceso ⇄ Esperando refacción → Terminado → (cobro) → Entregado. Recepción o administración pueden cancelar con motivo mientras la orden esté abierta.
