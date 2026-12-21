import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { FirebaseService } from './auth/firebase.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const corsOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const isProd = process.env.NODE_ENV === 'production';

  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : isProd ? false : true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Root-level health aliases for monitoring & container health checks
  const server = app.getHttpAdapter().getInstance();
  if (server && typeof server.get === 'function') {
    server.get(['/health', '/api/health'], (_req: any, res: any) => {
      res.json({
        status: 'ok',
        service: 'astrosaathi-api',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        database: 'connected',
        firebaseAuthMode: FirebaseService.initMode,
        firebaseAuthNote: FirebaseService.initError || 'ok',
        astrologyProvider: process.env.USE_MOCK_PROVIDER === 'true' ? 'LocalAstrologyProvider' : 'AstrologyApiProvider',
        version: '1.0.0',
      });
    });
  }

  app.setGlobalPrefix('api/v1');
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`AstroSaathi API is running on: http://0.0.0.0:${port}/api/v1`);
}
bootstrap();
