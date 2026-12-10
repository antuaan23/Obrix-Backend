import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('E2E: Batería de Seguridad (IDOR, Auth y Mass Assignment)', () => {
  let app: INestApplication;
  let tokenLiderA: string;
  let tokenLiderB: string;
  let trabajadorUuidLiderA: string;

  const timestamp = Date.now().toString().slice(-6);
  const password = 'PasswordSegura123!';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    // 1. Crear Líder A
    const rutA = `11${timestamp.slice(0, 5)}-1`;
    const emailA = `liderA.${timestamp}@obrix.cl`;
    const regResA = await request(app.getHttpServer()).post('/api/auth/register').send({
      rut: rutA,
      nombre: 'Líder A',
      ap_paterno: 'Alpha',
      email: emailA,
      password,
      telefono: '+56911111111',
      planId: 1,
    });
    if (!regResA.body.exitoso) {
      console.error('Error Registro A:', regResA.body);
    }
    const loginA = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailA, password });
    if (!loginA.body.exitoso) {
      console.error('Error Login A:', loginA.body);
    }
    tokenLiderA = loginA.body.respuesta.access_token;

    // 2. Líder A crea un trabajador
    const rutTrabajador = `12${timestamp.slice(0, 5)}-2`;
    const resTrabajador = await request(app.getHttpServer())
      .post('/api/usuarios/trabajador')
      .set('Authorization', `Bearer ${tokenLiderA}`)
      .send({
        rut: rutTrabajador,
        nombre: 'Obrero A',
        ap_paterno: 'Pérez',
        email: `obreroA.${timestamp}@obrix.cl`,
        password,
        telefono: '+56922222222',
      });
    trabajadorUuidLiderA = resTrabajador.body.respuesta.uuid;

    // 3. Crear Líder B
    const rutB = `13${timestamp.slice(0, 5)}-3`;
    const emailB = `liderB.${timestamp}@obrix.cl`;
    await request(app.getHttpServer()).post('/api/auth/register').send({
      rut: rutB,
      nombre: 'Líder B',
      ap_paterno: 'Beta',
      email: emailB,
      password,
      telefono: '+56933333333',
      planId: 1,
    });
    const loginB = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailB, password });
    tokenLiderB = loginB.body.respuesta.access_token;
  }, 45000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('S1 - Prevención de IDOR entre Líderes', () => {
    it('Líder B no debe poder desactivar a un trabajador que pertenece al Líder A', async () => {
      // Líder B intenta desactivar al trabajador de Líder A
      const res = await request(app.getHttpServer())
        .patch(`/api/usuarios/${trabajadorUuidLiderA}/desactivar`)
        .set('Authorization', `Bearer ${tokenLiderB}`)
        .expect(400);

      expect(res.body.descripcion).toContain('No tienes permiso');
    });

    it('Líder B no debe poder eliminar lógicamente al trabajador de Líder A con DELETE', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/usuarios/${trabajadorUuidLiderA}`)
        .set('Authorization', `Bearer ${tokenLiderB}`)
        .expect(400);

      expect(res.body.descripcion).toContain('No tienes permiso');
    });
  });

  describe('S2 - Protección de Endpoints Privados sin Token', () => {
    it('GET /api/proyectos sin token debe retornar 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .get('/api/proyectos')
        .expect(401);
    });

    it('POST /api/gastos sin token debe retornar 401 Unauthorized', async () => {
      await request(app.getHttpServer())
        .post('/api/gastos')
        .expect(401);
    });
  });

  describe('S3 - Prevención de Mass Assignment (Propiedades Inyectadas)', () => {
    it('Enviar propiedades no declaradas en el DTO debe ser rechazado con 400', async () => {
      // Intentar inyectar rolId o activo en update de usuario
      const res = await request(app.getHttpServer())
        .patch(`/api/usuarios/${trabajadorUuidLiderA}`)
        .set('Authorization', `Bearer ${tokenLiderA}`)
        .send({
          telefono: '+56999999999',
          rolId: 1, // Atributo inyectado maliciosamente
          esAdmin: true, // Atributo inyectado
        })
        .expect(400);

      expect(res.body.message).toEqual(
        expect.arrayContaining([
          expect.stringContaining('should not exist'),
        ]),
      );
    });
  });

  describe('S4 - Validación estricta de teléfono en registro', () => {
    it('POST /api/auth/register debe rechazar texto en el campo telefono con 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          rut: `14${timestamp.slice(0, 5)}-4`,
          nombre: 'Test',
          ap_paterno: 'Telefono',
          email: `badphone.${timestamp}@obrix.cl`,
          password,
          telefono: 'texto-invalido',
          planId: 1,
        })
        .expect(400);

      expect(res.body.message).toEqual(
        expect.arrayContaining([
          expect.stringContaining('teléfono'),
        ]),
      );
    });
  });
});
