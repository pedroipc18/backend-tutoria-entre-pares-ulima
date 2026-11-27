# Tutorías entre Pares — Backend API (Universidad de Lima)

API REST construida con **Node.js, Express, Sequelize y PostgreSQL** siguiendo arquitectura estricta por capas:

```text
backend/
├── src/
│   ├── config/        # Variables de entorno y conexión Sequelize (PostgreSQL local / Neon / Render)
│   ├── models/        # Modelos Sequelize y relaciones (HU-1 a HU-7)
│   ├── repositories/  # Única capa de acceso a datos (Sequelize)
│   ├── services/      # Lógica de negocio y validaciones de servidor
│   ├── controllers/   # Manejo HTTP (req/res y códigos de estado)
│   ├── routes/        # Definición de endpoints REST
│   ├── middlewares/   # authMiddleware (JWT), roleMiddleware, errorHandler
│   ├── seed/          # Script de carga inicial desde seedData.json (contraseñas con bcrypt)
│   ├── utils/         # AppError y validadores compartidos
│   ├── app.js         # Configuración de Express
│   └── server.js      # Punto de entrada HTTP
├── .env.example
└── package.json
```

## Configuración local

1. Instala dependencias:
   ```bash
   npm install
   ```
2. Crea tu base de datos en PostgreSQL local (por ejemplo `tutorias_ulima`).
3. Copia `.env.example` a `.env` y completa `DATABASE_URL` y `JWT_SECRET`.
4. Ejecuta el seed inicial para crear las tablas y cargar los datos de prueba:
   ```bash
   npm run seed
   ```
5. Inicia el servidor en desarrollo:
   ```bash
   npm run dev
   ```

## Endpoints HU-1 (Cuenta y acceso)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Estado del servidor y conexión a PostgreSQL |
| `POST` | `/api/auth/register` | Público | Registro de estudiante (`@aloe.ulima.edu.pe`) |
| `POST` | `/api/auth/register-coordinator` | Público | Registro de coordinador por código de invitación (`@ulima.edu.pe`) |
| `POST` | `/api/auth/login` | Público | Inicio de sesión (retorna JWT y datos del usuario) |
| `POST` | `/api/auth/forgot-password` | Público | Solicitud de recuperación de contraseña |
| `POST` | `/api/auth/reset-password` | Público | Restablecimiento de contraseña |
| `GET` | `/api/auth/me` | Autenticado (JWT) | Consulta de perfil actual |
| `PUT` | `/api/auth/me` | Autenticado (JWT) | Edición de datos personales y fotografía (URL) |
| `PUT` | `/api/auth/change-password` | Autenticado (JWT) | Cambio de contraseña |
