import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('E2E: Flujo de Proyectos y Equipos (Líder)', () => {
  let app: INestApplication;
  let tokenLider: string;
  let uuidLider: string;
  let proyectoUuid: string;
  let trabajadorUuid: string;

  const timestamp = Date.now().toString().slice(-6);
  const emailLider = `lider.e2e.${timestamp}@obrix.cl`;
  const rutLider = `19${timestamp.slice(0, 5)}-1`;
  const passwordComun = 'Password123!';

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

    // 1. Registrar un Líder de prueba
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        rut: rutLider,
        nombre: 'Líder',
        ap_paterno: 'Test',
        email: emailLider,
        password: passwordComun,
        telefono: '+56911223344',
        planId: 1,
      });

    // 2. Login como Líder
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: emailLider,
        password: passwordComun,
      })
      .expect(200);

    tokenLider = loginRes.body.respuesta.access_token;

    // 3. Obtener el perfil para tener el uuid del Líder
    const perfilRes = await request(app.getHttpServer())
      .get('/api/usuarios/perfil')
      .set('Authorization', `Bearer ${tokenLider}`)
      .expect(200);

    uuidLider = perfilRes.body.respuesta.uuid;
  }, 45000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('1. Debe crear un nuevo proyecto exitosamente', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/proyectos')
      .set('Authorization', `Bearer ${tokenLider}`)
      .send({
        uuidUsuario: uuidLider,
        nombre: `Obra Residencial ${timestamp}`,
        servicio: 'Construcción y Montaje',
        fechaInicio: '2026-12-01',
        fechaEstimadaTermino: '2027-05-30',
        cliente: {
          nombre: 'Constructora',
          ap_paterno: 'Andes',
          ap_materno: 'Sur',
          rut: `77${timestamp.slice(0, 5)}-9`,
          email: `contacto.${timestamp}@constructoraandes.cl`,
          telefono: '+56999887766',
        },
      })
      .expect(201);

    expect(res.body.exitoso).toBe(true);
    proyectoUuid = res.body.respuesta.uuid;
    expect(proyectoUuid).toBeDefined();
  });

  it('2. Debe crear un trabajador asociado al Líder autenticado', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/usuarios/trabajador')
      .set('Authorization', `Bearer ${tokenLider}`)
      .send({
        rut: `18${timestamp.slice(0, 5)}-2`,
        nombre: 'Esteban',
        ap_paterno: 'Rojas',
        email: `esteban.${timestamp}@obrix.cl`,
        password: passwordComun,
        telefono: '+56987654321',
      })
      .expect(201);

    expect(res.body.exitoso).toBe(true);
    trabajadorUuid = res.body.respuesta.uuid;
    expect(trabajadorUuid).toBeDefined();
  });

  it('3. Debe asignar al trabajador al proyecto/obra', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/proyectos/${proyectoUuid}/usuarios`)
      .set('Authorization', `Bearer ${tokenLider}`)
      .send({
        uuidUsuario: trabajadorUuid,
      })
      .expect(201);

    expect(res.body.exitoso).toBe(true);
    const usuariosAsignados = res.body.respuesta.usuarios;
    expect(
      usuariosAsignados.some((u: any) => u.uuid === trabajadorUuid),
    ).toBe(true);
  });

  it('4. Debe quitar al trabajador de la obra mediante DELETE', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/proyectos/${proyectoUuid}/usuarios/${trabajadorUuid}`)
      .set('Authorization', `Bearer ${tokenLider}`)
      .expect(200);

    expect(res.body.exitoso).toBe(true);
    const usuariosRestantes = res.body.respuesta.usuarios;
    expect(
      usuariosRestantes.some((u: any) => u.uuid === trabajadorUuid),
    ).toBe(false);
  });

  it('5. Debe verificar persistencia: el proyecto ya no lista al trabajador', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/proyectos/${proyectoUuid}`)
      .set('Authorization', `Bearer ${tokenLider}`)
      .expect(200);

    expect(res.body.exitoso).toBe(true);
    const usuarios = res.body.respuesta.usuarios;
    expect(usuarios.some((u: any) => u.uuid === trabajadorUuid)).toBe(false);
  });
});
