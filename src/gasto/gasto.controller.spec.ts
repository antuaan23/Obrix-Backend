import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GastoController } from './gasto.controller';
import { GastoService } from './gasto.service';
import { Result } from '../common/interfaces/result';
import { Gasto } from './entities/gasto.entity';

describe('GastoController', () => {
  let controller: GastoController;
  let gastoServiceMock: {
    create: jest.Mock;
    findByProyectoUuid: jest.Mock;
    update: jest.Mock;
    eliminar: jest.Mock;
  };

  beforeEach(async () => {
    gastoServiceMock = {
      create: jest.fn(),
      findByProyectoUuid: jest.fn(),
      update: jest.fn(),
      eliminar: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GastoController],
      providers: [{ provide: GastoService, useValue: gastoServiceMock }],
    }).compile();

    controller = module.get<GastoController>(GastoController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('update() debe retornar el gasto actualizado cuando Result es exitoso', async () => {
    const gastoMock = {
      uuid: '11111111-1111-4111-8111-111111111111',
      nombre: 'Editado',
      descripcion: 'Desc',
      monto: 12000,
      creadoEl: new Date(),
    } as Gasto;

    gastoServiceMock.update.mockResolvedValue(
      Result.ok(gastoMock, 'Gasto actualizado exitosamente.'),
    );

    const res = await controller.update(
      '11111111-1111-4111-8111-111111111111',
      { nombre: 'Editado' },
      'user-uuid',
      2,
    );

    expect(res.exitoso).toBe(true);
    expect(res.respuesta?.nombre).toBe('Editado');
  });

  it('update() debe lanzar ForbiddenException si no tiene permiso', async () => {
    gastoServiceMock.update.mockResolvedValue(
      Result.fallo('No tienes permiso para editar este gasto.'),
    );

    await expect(
      controller.update(
        '11111111-1111-4111-8111-111111111111',
        { nombre: 'Editado' },
        'otro-uuid',
        2,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('update() debe lanzar NotFoundException si el gasto no existe', async () => {
    gastoServiceMock.update.mockResolvedValue(
      Result.fallo('Gasto no encontrado.'),
    );

    await expect(
      controller.update(
        '11111111-1111-4111-8111-111111111111',
        { nombre: 'Editado' },
        'user-uuid',
        2,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
