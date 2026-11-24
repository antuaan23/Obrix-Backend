import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsuarioService } from './usuario.service';
import { Usuario } from './entities/usuario.entity';
import { Rol } from 'src/rol/entities/rol.entity';

describe('UsuarioService - Reglas de Ownership y Permisos de Líder', () => {
  let service: UsuarioService;
  let repoUsuario: {
    findOne: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };
  let repoRol: {
    findOne: jest.Mock;
  };

  beforeEach(async () => {
    repoUsuario = {
      findOne: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
    };
    repoRol = {
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuarioService,
        {
          provide: getRepositoryToken(Usuario),
          useValue: repoUsuario,
        },
        {
          provide: getRepositoryToken(Rol),
          useValue: repoRol,
        },
      ],
    }).compile();

    service = module.get<UsuarioService>(UsuarioService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('remove() - Borrado lógico con validación de Líder', () => {
    it('debe RECHAZAR la desactivación si el trabajador no pertenece al Líder autenticado', async () => {
      const trabajadorAjeno: Partial<Usuario> = {
        id: 20,
        uuid: 'uuid-trabajador-20',
        nombre: 'Pedro',
        liderId: 9,
        activo: true,
      };

      repoUsuario.findOne.mockResolvedValue(trabajadorAjeno);

      const resultado = await service.remove('uuid-trabajador-20', 5);

      expect(resultado.exitoso).toBe(false);
      expect(resultado.descripcion).toContain('No tienes permiso');
      expect(repoUsuario.save).not.toHaveBeenCalled();
    });

    it('debe PERMITIR la desactivación si el trabajador pertenece al Líder autenticado', async () => {
      const trabajadorPropio: Partial<Usuario> = {
        id: 21,
        uuid: 'uuid-trabajador-21',
        nombre: 'Juan',
        liderId: 5,
        activo: true,
      };

      repoUsuario.findOne.mockResolvedValue(trabajadorPropio);
      repoUsuario.save.mockResolvedValue({
        ...trabajadorPropio,
        activo: false,
      });

      const resultado = await service.remove('uuid-trabajador-21', 5);

      expect(resultado.exitoso).toBe(true);
      expect(trabajadorPropio.activo).toBe(false);
      expect(repoUsuario.save).toHaveBeenCalledTimes(1);
    });

    it('debe PERMITIR la desactivación a un Administrador (liderId = undefined)', async () => {
      const cualquierTrabajador: Partial<Usuario> = {
        id: 30,
        uuid: 'uuid-trabajador-30',
        nombre: 'Carlos',
        liderId: 99,
        activo: true,
      };

      repoUsuario.findOne.mockResolvedValue(cualquierTrabajador);
      repoUsuario.save.mockResolvedValue({
        ...cualquierTrabajador,
        activo: false,
      });

      const resultado = await service.remove('uuid-trabajador-30', undefined);

      expect(resultado.exitoso).toBe(true);
      expect(cualquierTrabajador.activo).toBe(false);
      expect(repoUsuario.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('cambiarEstado() - Activación y Desactivación con validación de Líder', () => {
    it('debe RECHAZAR la activación si el trabajador no pertenece al Líder autenticado', async () => {
      const trabajadorInactivoAjeno: Partial<Usuario> = {
        id: 40,
        uuid: 'uuid-40',
        liderId: 10,
        activo: false,
      };

      repoUsuario.findOne.mockResolvedValue(trabajadorInactivoAjeno);

      const resultado = await service.cambiarEstado('uuid-40', true, 5);

      expect(resultado.exitoso).toBe(false);
      expect(resultado.descripcion).toContain('No tienes permiso');
      expect(repoUsuario.save).not.toHaveBeenCalled();
    });

    it('debe PERMITIR la activación si el trabajador pertenece al Líder autenticado', async () => {
      const trabajadorInactivoPropio: Partial<Usuario> = {
        id: 41,
        uuid: 'uuid-41',
        nombre: 'Matías',
        liderId: 5,
        activo: false,
      };

      repoUsuario.findOne
        .mockResolvedValueOnce(trabajadorInactivoPropio)
        .mockResolvedValueOnce({
          ...trabajadorInactivoPropio,
          activo: true,
        });

      repoUsuario.save.mockResolvedValue({
        ...trabajadorInactivoPropio,
        activo: true,
      });

      const resultado = await service.cambiarEstado('uuid-41', true, 5);

      expect(resultado.exitoso).toBe(true);
      expect(trabajadorInactivoPropio.activo).toBe(true);
      expect(repoUsuario.save).toHaveBeenCalledTimes(1);
    });
  });
});
