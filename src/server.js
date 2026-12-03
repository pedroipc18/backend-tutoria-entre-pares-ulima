import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma, testDatabaseConnection } from './config/prisma.js';
import { attachVideoSignaling } from './realtime/videoSignaling.js';

async function startServer() {
  const app = createApp();

  try {
    await testDatabaseConnection();
    console.log('[DB] Conexión a PostgreSQL establecida correctamente (Prisma).');
  } catch (err) {
    console.warn(
      `[DB] Advertencia: no se pudo conectar a PostgreSQL al iniciar (${err.message}). ` +
        'Verifica DATABASE_URL en tu archivo .env y que el servicio de PostgreSQL esté activo.'
    );
  }

  const server = app.listen(env.port, () => {
    console.log(`[API] Servidor Express escuchando en http://localhost:${env.port}`);
    console.log(`[API] Health check: http://localhost:${env.port}/api/health`);
  });

  // Señalización WebRTC de la sala de videollamada (comparte puerto con la API REST)
  attachVideoSignaling(server);

  process.on('SIGINT', async () => {
    server.close();
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
}

startServer();
