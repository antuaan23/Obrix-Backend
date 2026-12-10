import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { GastoService } from './gasto.service';
import { Gasto } from './entities/gasto.entity';
import { Proyecto } from '../proyecto/entities/proyecto.entity';
import { Usuario } from '../usuario/entities/usuario.entity';
import { StorageService } from '../common/services/storage.service';
import { MailService } from 'src/mail/mail.service';
import { RolEnum } from 'src/rol/rol.enum';

describe('GastoService', () => {
  let service: GastoService;
  let repoGasto: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    find: jest.Mock;
    remove: jest.Mock;
  };
  let repoProyecto: {
    findOne: jest.Mock;
  };
  let repoUsuario: {
    findOne: jest.Mock;
  };
  let storageServiceMock: {
    subirBoleta: jest.Mock;
    obtenerUrlFirmada: jest.Mock;
    eliminarArchivo: jest.Mock;
  };
  let mailServiceMock: {
    enviarCorreo: jest.Mock;
  };

  beforeEach(async () => {
    repoGasto = {
      findOne: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      find: jest.fn(),
      remove: jest.fn(),
    };
    repoProyecto = { findOne: jest.fn() };
    repoUsuario = { findOne: jest.fn() };
    storageServiceMock = {
      subirBoleta: jest.fn(),
      obtenerUrlFirmada: jest.fn(),
      eliminarArchivo: jest.fn(),
    };
    mailServiceMock = {
      enviarCorreo: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GastoService,
        { provide: getRepositoryToken(Gasto), useValue: repoGasto },
        { provide: getRepositoryToken(Proyecto), useValue: repoProyecto },
        { provide: getRepositoryToken(Usuario), useValue: repoUsuario },
        { provide: StorageService, useValue: storageServiceMock },
        { provide: MailService, useValue: mailServiceMock },
      ],
    }).compile();

    service = module.get<GastoService>(GastoService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('update() - Edición de gasto con patrón Result', () => {
    const gastoBase: Partial<Gasto> = {
      id: 1,
      uuid: '11111111-1111-4111-8111-111111111111',
      nombre: 'Cemento inicial',
      descripcion: '10 sacos de cemento',
      monto: 40000,
      imagenUrl: 'boletas/anterior.png',
      usuario: { uuid: 'user-creador-uuid' } as Usuario,
      proyecto: { uuid: '22222222-2222-4222-8222-222222222222' } as Proyecto,
    };

    it('debe retornar fallo cuando el gasto no existe', async () => {
      repoGasto.findOne.mockResolvedValue(null);

      const res = await service.update(
        '11111111-1111-4111-8111-111111111111',
        { nombre: 'Nuevo' },
        'user-creador-uuid',
        RolEnum.LIDER,
      );

      expect(res.exitoso).toBe(false);
      expect(res.descripcion).toBe('Gasto no encontrado.');
      expect(repoGasto.save).not.toHaveBeenCalled();
    });

    it('debe retornar fallo si un usuario distinto al creador (no Admin) intenta editar', async () => {
      repoGasto.findOne.mockResolvedValue({ ...gastoBase });

      const res = await service.update(
        '11111111-1111-4111-8111-111111111111',
        { monto: 50000 },
        'otro-usuario-uuid',
        RolEnum.LIDER,
      );

      expect(res.exitoso).toBe(false);
      expect(res.descripcion).toContain('No tienes permiso');
      expect(repoGasto.save).not.toHaveBeenCalled();
    });

    it('debe permitir al creador actualizar campos y reemplazar imagen limpiando la anterior', async () => {
      const gastoClonado = { ...gastoBase };
      repoGasto.findOne.mockResolvedValue(gastoClonado);
      storageServiceMock.subirBoleta.mockResolvedValue('boletas/nueva.png');
      storageServiceMock.eliminarArchivo.mockResolvedValue(undefined);
      repoGasto.save.mockImplementation((g: Gasto) => Promise.resolve(g));

      const res = await service.update(
        '11111111-1111-4111-8111-111111111111',
        { nombre: 'Cemento actualizado', monto: 55000 },
        'user-creador-uuid',
        RolEnum.LIDER,
        {
          originalname: 'boleta.png',
          mimetype: 'image/png',
          size: 1024,
          buffer: Buffer.from('abc'),
        },
      );

      expect(res.exitoso).toBe(true);
      expect(res.resultado.nombre).toBe('Cemento actualizado');
      expect(res.resultado.monto).toBe(55000);
      expect(res.resultado.imagenUrl).toBe('boletas/nueva.png');
      expect(storageServiceMock.eliminarArchivo).toHaveBeenCalledWith(
        'boletas/anterior.png',
      );
      expect(repoGasto.save).toHaveBeenCalledTimes(1);
    });

    it('debe permitir a un Admin editar cualquier gasto', async () => {
      const gastoClonado = { ...gastoBase };
      repoGasto.findOne.mockResolvedValue(gastoClonado);
      repoGasto.save.mockImplementation((g: Gasto) => Promise.resolve(g));

      const res = await service.update(
        '11111111-1111-4111-8111-111111111111',
        { descripcion: 'Ajuste por auditoría' },
        'admin-uuid',
        RolEnum.ADMIN,
      );

      expect(res.exitoso).toBe(true);
      expect(res.resultado.descripcion).toBe('Ajuste por auditoría');
    });

    it('debe retornar fallo si se intenta mover a un proyecto que no existe', async () => {
      repoGasto.findOne.mockResolvedValue({ ...gastoBase });
      repoProyecto.findOne.mockResolvedValue(null);

      const res = await service.update(
        '11111111-1111-4111-8111-111111111111',
        { proyectoId: '33333333-3333-4333-8333-333333333333' },
        'user-creador-uuid',
        RolEnum.LIDER,
      );

      expect(res.exitoso).toBe(false);
      expect(res.descripcion).toBe('El proyecto especificado no existe.');
      expect(repoGasto.save).not.toHaveBeenCalled();
    });
  });
});
