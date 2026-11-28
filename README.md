# Tutorías entre Pares — Backend API (Universidad de Lima)

API REST construida con **Node.js, Express, Prisma ORM y PostgreSQL** siguiendo arquitectura estricta por capas:

```text
backend/
├── prisma/
│   └── schema.prisma  # Esquema de datos, enums y relaciones (HU-1 a HU-7)
├── src/
│   ├── config/        # Variables de entorno e instancia singleton de PrismaClient
│   ├── repositories/  # Única capa de acceso a datos (Prisma)
│   ├── services/      # Lógica de negocio y validaciones de servidor
│   ├── controllers/   # Manejo HTTP (req/res y códigos de estado)
│   ├── routes/        # Definición de endpoints REST (HU-1 a HU-7)
│   ├── middlewares/   # authMiddleware (JWT), roleMiddleware, errorHandler
│   ├── seed/          # Script de carga inicial desde seedData.json (contraseñas con bcrypt)
│   ├── utils/         # AppError, dateUtils, formatters y validadores compartidos
│   ├── app.js         # Configuración de Express y CORS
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
4. Genera el cliente de Prisma y sincroniza el esquema con PostgreSQL:
   ```bash
   npx prisma generate
   npx prisma db push
   ```
5. Ejecuta el seed inicial para cargar los datos de prueba:
   ```bash
   npm run seed
   ```
6. Inicia el servidor en desarrollo:
   ```bash
   npm run dev
   ```
