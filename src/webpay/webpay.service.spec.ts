import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

import { WebpayService } from './webpay.service';
import { WEBPAY_PLUS_TRANSACTION } from './webpay.provider';
import { PagoWebpay, EstadoPagoWebpay } from './entities/pago-webpay.entity';
import { Plan } from 'src/plan/entities/plan.entity';
import { Usuario } from 'src/usuario/entities/usuario.entity';
import { SuscripcionService } from 'src/suscripcion/suscripcion.service';
import { MailService } from 'src/mail/mail.service';
import { Result } from 'src/common/interfaces/result';
import { Suscripcion } from 'src/suscripcion/entities/suscripcion.entity';

describe('WebpayService - Tests Unitarios', () => {
  let service: WebpayService;
  let transaccionMock: { create: jest.Mock; commit: jest.Mock };
  let repoPago: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    find: jest.Mock;
  };
  let repoPlan: {
    findOne: jest.Mock;
  };
  let repoUsuario: {
    findOne: jest.Mock;
  };
  let suscripcionServiceMock: {
    cambiarPlan: jest.Mock;
    crear: jest.Mock;
  };
  let mailServiceMock: {
    enviarCorreo: jest.Mock;
  };
  let configServiceMock: {
    get: jest.Mock;
  };

  beforeEach(async () => {
    transaccionMock = {
      create: jest.fn(),
      commit: jest.fn(),
    };
    repoPago = {
      findOne: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      find: jest.fn(),
    };
    repoPlan = {
      findOne: jest.fn(),
    };
    repoUsuario = {
      findOne: jest.fn(),
    };
    suscripcionServiceMock = {
      cambiarPlan: jest.fn(),
      crear: jest.fn(),
    };
    mailServiceMock = {
      enviarCorreo: jest.fn().mockResolvedValue(true),
    };
    configServiceMock = {
      get: jest.fn().mockReturnValue('http://localhost:3000'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebpayService,
        { provide: WEBPAY_PLUS_TRANSACTION, useValue: transaccionMock },
        { provide: getRepositoryToken(PagoWebpay), useValue: repoPago },
        { provide: getRepositoryToken(Plan), useValue: repoPlan },
        { provide: getRepositoryToken(Usuario), useValue: repoUsuario },
        { provide: SuscripcionService, useValue: suscripcionServiceMock },
        { provide: MailService, useValue: mailServiceMock },
        { provide: ConfigService, useValue: configServiceMock },
      ],
    }).compile();

    service = module.get<WebpayService>(WebpayService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('confirmarPago() - Commit y Activación de Suscripción', () => {
    it('debe cambiar estado a APROBADA y actualizar la suscripción del usuario cuando Transbank responde AUTHORIZED', async () => {
      const mockPago: Partial<PagoWebpay> = {
        id: 1,
        buyOrder: 'OBX-15-12345678',
        monto: 9990,
        tokenWs: 'token-valido-123',
        estado: EstadoPagoWebpay.INICIADA,
        usuario: { id: 15 } as Usuario,
        plan: { id: 2, nombre: 'Pyme' } as Plan,
      };

      repoPago.findOne.mockResolvedValue(mockPago);
      repoPago.save.mockImplementation((p: PagoWebpay) => Promise.resolve(p));

      transaccionMock.commit.mockResolvedValue({
        status: 'AUTHORIZED',
        response_code: 0,
        authorization_code: '121314',
        payment_type_code: 'VN',
        card_detail: { card_number: '6623' },
        installments_number: 0,
      });

      suscripcionServiceMock.cambiarPlan.mockResolvedValue(
        Result.ok({} as Suscripcion),
      );

      const res = await service.confirmarPago('token-valido-123');

      expect(res.exitoso).toBe(true);
      expect(mockPago.estado).toBe(EstadoPagoWebpay.APROBADA);
      expect(mockPago.codigoAutorizacion).toBe('121314');
      expect(mockPago.ultimosDigitosTarjeta).toBe('6623');
      expect(repoPago.save).toHaveBeenCalledTimes(1);
      expect(suscripcionServiceMock.cambiarPlan).toHaveBeenCalledWith(15, 2);
    });

    it('debe marcar estado como RECHAZADA si Transbank responde con código de rechazo', async () => {
      const mockPago: Partial<PagoWebpay> = {
        id: 2,
        buyOrder: 'OBX-15-87654321',
        tokenWs: 'token-rechazado',
        estado: EstadoPagoWebpay.INICIADA,
        usuario: { id: 15 } as Usuario,
        plan: { id: 2 } as Plan,
      };

      repoPago.findOne.mockResolvedValue(mockPago);
      repoPago.save.mockImplementation((p: PagoWebpay) => Promise.resolve(p));

      transaccionMock.commit.mockResolvedValue({
        status: 'FAILED',
        response_code: -1,
      });

      const res = await service.confirmarPago('token-rechazado');

      expect(res.exitoso).toBe(false);
      expect(mockPago.estado).toBe(EstadoPagoWebpay.RECHAZADA);
      expect(suscripcionServiceMock.cambiarPlan).not.toHaveBeenCalled();
    });

    it('debe retornar fallo si el token no corresponde a ningún pago registrado', async () => {
      repoPago.findOne.mockResolvedValue(null);

      const res = await service.confirmarPago('token-inexistente');

      expect(res.exitoso).toBe(false);
      expect(res.descripcion).toContain('No se encontró');
      expect(transaccionMock.commit).not.toHaveBeenCalled();
    });
  });

  describe('anularPago() y cancelarPagoPendiente()', () => {
    it('debe anular por buyOrder cuando ocurre timeout en Transbank sin TBK_TOKEN', async () => {
      const mockPago: Partial<PagoWebpay> = {
        id: 10,
        buyOrder: 'OBX-15-99999999',
        estado: EstadoPagoWebpay.INICIADA,
        returnUrlFront: 'http://localhost:5173/pago/resultado',
      };

      repoPago.findOne.mockResolvedValue(mockPago);
      repoPago.save.mockImplementation((p: PagoWebpay) => Promise.resolve(p));

      const res = await service.anularPago(undefined, 'OBX-15-99999999');

      expect(res.exitoso).toBe(true);
      expect(mockPago.estado).toBe(EstadoPagoWebpay.ANULADA);
      expect(res.resultado?.returnUrlFront).toBe(
        'http://localhost:5173/pago/resultado',
      );
    });

    it('no debe degradar a ANULADA un pago que ya fue APROBADA', async () => {
      const mockPago: Partial<PagoWebpay> = {
        id: 11,
        tokenWs: 'token-aprobado',
        estado: EstadoPagoWebpay.APROBADA,
      };

      repoPago.findOne.mockResolvedValue(mockPago);

      const res = await service.anularPago('token-aprobado');

      expect(res.exitoso).toBe(true);
      expect(mockPago.estado).toBe(EstadoPagoWebpay.APROBADA);
      expect(repoPago.save).not.toHaveBeenCalled();
    });

    it('cancelarPagoPendiente debe marcar INICIADA como ANULADA solo para el dueño', async () => {
      const mockPago: Partial<PagoWebpay> = {
        id: 12,
        buyOrder: 'OBX-20-11111111',
        estado: EstadoPagoWebpay.INICIADA,
        usuario: { id: 20 } as Usuario,
      };

      repoPago.findOne.mockResolvedValue(mockPago);
      repoPago.save.mockImplementation((p: PagoWebpay) => Promise.resolve(p));

      const falloAjeno = await service.cancelarPagoPendiente(
        'OBX-20-11111111',
        99,
      );
      expect(falloAjeno.exitoso).toBe(false);

      const okDueno = await service.cancelarPagoPendiente(
        'OBX-20-11111111',
        20,
      );
      expect(okDueno.exitoso).toBe(true);
      expect(mockPago.estado).toBe(EstadoPagoWebpay.ANULADA);
    });
  });

  describe('iniciarPago() - Detección de URL de retorno en Fly.io', () => {
    it('debe usar https://<FLY_APP_NAME>.fly.dev/api/webpay/retorno si BACKEND_URL no está definido', async () => {
      repoUsuario.findOne.mockResolvedValue({ id: 67 });
      repoPlan.findOne.mockResolvedValue({
        id: 1,
        nombre: 'Independiente',
        precio_base: 5750,
        activo: true,
      });
      repoPago.find.mockResolvedValue([]);
      repoPago.create.mockImplementation((p: Partial<PagoWebpay>) => p);
      repoPago.save.mockImplementation((p: PagoWebpay) => Promise.resolve(p));
      transaccionMock.create.mockResolvedValue({
        token: 'tok-fly',
        url: 'https://webpay3gint.transbank.cl/webpayserver/initTransaction',
      });

      configServiceMock.get.mockImplementation((key: string) => {
        if (key === 'FLY_APP_NAME') return 'obrix-backend';
        return undefined;
      });

      const res = await service.iniciarPago(67, 1);

      expect(res.exitoso).toBe(true);
      expect(transaccionMock.create).toHaveBeenCalledWith(
        expect.stringMatching(/^OBX-67-/),
        expect.stringMatching(/^SES-67-/),
        5750,
        'https://obrix-backend.fly.dev/api/webpay/retorno',
      );
    });
  });
});
