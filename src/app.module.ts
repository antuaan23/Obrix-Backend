import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { ProyectoModule } from './proyecto/proyecto.module';
import { ClienteModule } from './cliente/cliente.module';
import { GastoModule } from './gasto/gasto.module';
import { UsuarioModule } from './usuario/usuario.module';
import { MaterialModule } from './material/material.module';
import { CotizacionModule } from './cotizacion/cotizacion.module';
import { MailModule } from './mail/mail.module';
import { RolModule } from './rol/rol.module';
import { AvanceModule } from './avance/avance.module';
import { BitacoraModule } from './bitacora/bitacora.module';
import { PlanModule } from './plan/plan.module';
import { SuscripcionModule } from './suscripcion/suscripcion.module';
import { WebpayModule } from './webpay/webpay.module';

@Module({
  imports: [
    // 1. Carga variables de entorno (.env) de forma global
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // 2. Inicializa la conexión a PostgreSQL esperando a que el ConfigService esté listo
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        url: configService.get<string>('DATABASE_URL'),
        ssl:
          configService.get<string>('NODE_ENV') === 'production'
            ? { rejectUnauthorized: false }
            : false,
        autoLoadEntities: true,
        synchronize: true,
      }),
    }),
    AuthModule,
    ProyectoModule,
    ClienteModule,
    GastoModule,
    UsuarioModule,
    MaterialModule,
    CotizacionModule,
    MailModule,
    RolModule,
    AvanceModule,
    BitacoraModule,
    PlanModule,
    SuscripcionModule,
    WebpayModule,
    // 3. Protección contra ataques de fuerza bruta y saturación (100 peticiones / minuto por IP)
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
