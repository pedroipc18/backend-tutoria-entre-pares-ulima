import { createApp } from './app.js';
import { env } from './config/env.js';
import { sequelize } from './models/index.js';

async function startServer() {
  const app = createApp();

  try {
    await sequelize.authenticate();
    console.log('[DB] Conexión a PostgreSQL establecida correctamente.');

    if (env.dbSync) {
      await sequelize.sync({ alter: false });
      console.log('[DB] Modelos Sequelize sincronizados.');
    }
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

  process.on('SIGINT', async () => {
    server.close();
    await sequelize.close().catch(() => {});
    process.exit(0);
  });
}

startServer();
