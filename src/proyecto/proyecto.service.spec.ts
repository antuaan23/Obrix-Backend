import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProyectoService } from './proyecto.service';
import { Proyecto } from './entities/proyecto.entity';
import { Usuario } from 'src/usuario/entities/usuario.entity';
import { Gasto } from 'src/gasto/entities/gasto.entity';
import { Cliente } from 'src/cliente/entities/cliente.entity';
import { BitacoraService } from 'src/bitacora/bitacora.service';
import { Cotizacion } from 'src/cotizacion/entities/cotizacion.entity';

describe('ProyectoService - Tests Unitarios', () => {
  let service: ProyectoService;
  let repoProyecto: {
    findOne: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let repoUsuario: {
    findOne: jest.Mock;
  };
  let repoGasto: Record<string, jest.Mock>;
  let repoCliente: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let bitacoraService: {
    crearParaProyecto: jest.Mock;
  };

  beforeEach(async () => {
    repoProyecto = {
      findOne: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    repoUsuario = {
      findOne: jest.fn(),
    };
    repoGasto = {};
    repoCliente = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };
    bitacoraService = {
      crearParaProyecto: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProyectoService,
        { provide: getRepositoryToken(Proyecto), useValue: repoProyecto },
        { provide: getRepositoryToken(Usuario), useValue: repoUsuario },
        { provide: getRepositoryToken(Gasto), useValue: repoGasto },
        { provide: getRepositoryToken(Cliente), useValue: repoCliente },
        { provide: BitacoraService, useValue: bitacoraService },
      ],
    }).compile();

    service = module.get<ProyectoService>(ProyectoService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('calcularYActualizarPresupuesto() - Cálculo Exacto desde Cotizaciones', () => {
    it('debe sumar con precisión matemática el monto total de todas las cotizaciones del proyecto', async () => {
      const mockCotizaciones: Partial<Cotizacion>[] = [
        {
          uuid: 'cot-1',
          nombre: 'Materiales Obra Gruesa',
          montoTotal: 150000.5,
        },
        {
          uuid: 'cot-2',
          nombre: 'Terminaciones y Pintura',
          montoTotal: 349999.5,
        },
        {
          uuid: 'cot-3',
          nombre: 'Instalaciones Eléctricas',
          montoTotal: 50000,
        },
      ];

      const mockProyecto: Partial<Proyecto> = {
        id: 1,
        uuid: 'proj-uuid-1',
        nombre: 'Edificio Horizonte',
        presupuesto: 0,
        cotizaciones: mockCotizaciones as Cotizacion[],
      };

      repoProyecto.findOne.mockResolvedValue(mockProyecto);
      repoProyecto.save.mockImplementation((p: Proyecto) => Promise.resolve(p));

      const resultado =
        await service.calcularYActualizarPresupuesto('proj-uuid-1');

      expect(resultado.exitoso).toBe(true);
      // 150000.5 + 349999.5 + 50000 = 550000
      expect(resultado.resultado?.presupuesto).toBe(550000);
      expect(resultado.resultado?.cantidadCotizaciones).toBe(3);
      expect(mockProyecto.presupuesto).toBe(550000);
      expect(repoProyecto.save).toHaveBeenCalledTimes(1);
    });

    it('debe establecer presupuesto en 0 si el proyecto no tiene cotizaciones asociadas', async () => {
      const mockProyectoSinCotizaciones: Partial<Proyecto> = {
        id: 2,
        uuid: 'proj-uuid-2',
        nombre: 'Proyecto Nuevo',
        presupuesto: 100000,
        cotizaciones: [],
      };

      repoProyecto.findOne.mockResolvedValue(mockProyectoSinCotizaciones);
      repoProyecto.save.mockImplementation((p: Proyecto) => Promise.resolve(p));

      const resultado =
        await service.calcularYActualizarPresupuesto('proj-uuid-2');

      expect(resultado.exitoso).toBe(true);
      expect(resultado.resultado?.presupuesto).toBe(0);
      expect(mockProyectoSinCotizaciones.presupuesto).toBe(0);
    });

    it('debe retornar fallo si el proyecto no existe', async () => {
      repoProyecto.findOne.mockResolvedValue(null);

      const resultado =
        await service.calcularYActualizarPresupuesto('uuid-inexistente');

      expect(resultado.exitoso).toBe(false);
      expect(resultado.descripcion).toContain('no encontrado');
      expect(repoProyecto.save).not.toHaveBeenCalled();
    });
  });
});
