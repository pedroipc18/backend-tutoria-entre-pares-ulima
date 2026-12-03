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

---

## Sala de videollamada propia (WebRTC)

El servidor incluye la señalización WebRTC (Socket.IO en `/socket.io`, autenticada con el mismo JWT)
y el endpoint `GET /api/video/:sessionId/access`, que valida el acceso y entrega servidores
STUN/TURN con credenciales temporales de Cloudflare Realtime. Las entradas y salidas de la sala se
registran en `session_histories`. La guía completa está en `VIDEOLLAMADA.md`, en el repositorio del frontend.

Variables nuevas: `FRONTEND_URL`, `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_KEY_API_TOKEN`,
`VIDEO_OPENS_MINUTES_BEFORE`, `VIDEO_CLOSES_MINUTES_AFTER`, `VIDEO_TZ_OFFSET`, `VIDEO_ALLOW_ANYTIME`.

## Despliegue en la nube (Neon + Render + GitHub Pages)

Guía paso a paso alineada al enunciado del proyecto (PostgreSQL en Neon o Render, API REST en Render y Frontend en GitHub Pages).

### Paso 1: Crear la base de datos PostgreSQL en Neon (o Render)
1. Crea un proyecto en [neon.tech](https://neon.tech) (plan gratuito) o una base de datos PostgreSQL en [render.com](https://render.com).
2. Copia la cadena de conexión **Connection string** (`DATABASE_URL`), por ejemplo:
   ```text
   postgresql://usuario:password@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
3. Desde tu PC, sincroniza el esquema con Prisma y carga los datos semilla contra esa base de datos en la nube:
   ```powershell
   cd backend
   $env:DATABASE_URL="postgresql://usuario:password@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require"
   npx prisma generate
   npx prisma db push
   npm run seed
   Remove-Item Env:DATABASE_URL
   ```
   *(Guarda la cadena `DATABASE_URL` en un archivo `.txt` si debes entregarla junto con el proyecto).*

### Paso 2: Desplegar el Backend (API REST) en Render
1. Entra a [render.com](https://render.com) → **New +** → **Web Service**.
2. Conecta el repositorio del backend (`backend-tutoria-entre-pares-ulima`) en la rama `main`.
3. Configura el servicio:
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npx prisma generate && npx prisma db push`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. Agrega las variables de entorno en **Environment Variables**:

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | *(cadena de conexión de Neon/Render con `?sslmode=require`)* |
| `JWT_SECRET` | *(clave secreta larga y aleatoria)* |
| `JWT_EXPIRES_IN` | `24h` |
| `CORS_ORIGIN` | `https://pedroipc18.github.io,http://localhost:5173` |

*(No hace falta definir `PORT`; Render lo inyecta automáticamente).*

5. Haz clic en **Create Web Service**. Cuando esté **Live**, verifica que responda `200 OK` y `"database": "connected"` en:
   ```text
   https://<tu-servicio>.onrender.com/api/health
   ```

### Paso 3: Desplegar el Frontend en GitHub Pages
1. En el repositorio del frontend (`frontend-tutoria-entre-pares-ulima`) en GitHub:
   - Ve a **Settings → Secrets and variables → Actions → Variables** y crea la variable:
     - **Name:** `VITE_API_URL`
     - **Value:** `https://<tu-servicio>.onrender.com/api` *(sin barra final)*
2. Ve a **Settings → Pages** y en **Source** selecciona **GitHub Actions**.
3. Crea `.github/workflows/deploy-pages.yml` en la raíz del repositorio del frontend:
   ```yaml
   name: Deploy Frontend to GitHub Pages

   on:
     push:
       branches: [main]
     workflow_dispatch:

   permissions:
     contents: read
     pages: write
     id-token: write

   concurrency:
     group: pages
     cancel-in-progress: true

   jobs:
     build:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-node@v4
           with:
             node-version: 20
             cache: npm
         - run: npm ci
         - run: npm run build
           env:
             VITE_API_URL: ${{ vars.VITE_API_URL }}
             VITE_BASE_PATH: /frontend-tutoria-entre-pares-ulima/
         - uses: actions/upload-pages-artifact@v3
           with:
             path: dist

     deploy:
       needs: build
       runs-on: ubuntu-latest
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       steps:
         - id: deployment
           uses: actions/deploy-pages@v4
   ```
4. Haz `git push origin main` en el repositorio del frontend y espera a que el workflow termine en **Actions**.
5. Abre `https://pedroipc18.github.io/frontend-tutoria-entre-pares-ulima/` y verifica que el login, el directorio y las recargas (`F5`) funcionen sin errores.
