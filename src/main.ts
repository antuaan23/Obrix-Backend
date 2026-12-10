import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const expressInstance = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  expressInstance?.set?.('trust proxy', 1);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') || 3000;

  // 1. Cabeceras HTTP seguras con Helmet (configurado para no bloquear CORS, Webpay ni Swagger)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: false,
    }),
  );

  // 2. Configuración de CORS (permite la conexión desde el frontend)
  app.enableCors();

  // 2. Prefijo global para las rutas (opcional pero muy común: /api/v1/...)
  app.setGlobalPrefix('api');

  // 3. Validación global de DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Elimina propiedades no definidas en los DTOs
      forbidNonWhitelisted: true, // Lanza error si envían propiedades extra
      transform: true, // Transforma payloads automáticamente a los tipos del DTO
    }),
  );

  // 4. Configuración de Swagger
  const config = new DocumentBuilder()
    .setTitle('API Obrix / Sistema Gestión de Obras y Proyectos')
    .setDescription('Documentación de la API del sistema Obrix')
    .setVersion('1.0')
    .addBearerAuth() // Añade soporte para tokens JWT en Swagger
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(port, '0.0.0.0');
}

bootstrap();
