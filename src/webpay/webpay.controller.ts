import {
  Body,
  Controller,
  Post,
  Get,
  Query,
  Param,
  Req,
  UseGuards,
  BadRequestException,
  NotFoundException,
  Res,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';

import { WebpayService } from './webpay.service';
import { IniciarPagoDto } from './dto/iniciar-pago.dto';
import { FiltroPagosDto } from './dto/filtro-pagos.dto';
import { AnularPendienteDto } from './dto/anular-pendiente.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { RolEnum } from 'src/rol/rol.enum';
import { GetUser } from 'src/auth/decorators/get-user.decorator';

@ApiTags('Webpay')
@Controller('webpay')
export class WebpayController {
  constructor(
    private readonly webpayService: WebpayService,
    private readonly configService: ConfigService,
  ) {}

  @Post('iniciar')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Iniciar pago de un Plan con Webpay Plus',
    description: 'Genera la transacción en Transbank y guarda el registro en BD. Retorna la URL hacia la que redirigir al usuario.',
  })
  @ApiResponse({ status: 201, description: 'Transacción iniciada exitosamente.' })
  @ApiResponse({ status: 400, description: 'Error al iniciar la transacción o plan inválido.' })
  async iniciar(
    @GetUser('userId') usuarioId: number,
    @Body() dto: IniciarPagoDto,
    @Req() req?: Request,
  ) {
    const forwardedProto = req?.headers?.['x-forwarded-proto'];
    const proto = Array.isArray(forwardedProto)
      ? forwardedProto[0]
      : forwardedProto?.split(',')[0]?.trim() || req?.protocol || 'https';
    const forwardedHost = req?.headers?.['x-forwarded-host'];
    const host = Array.isArray(forwardedHost)
      ? forwardedHost[0]
      : forwardedHost || req?.get?.('host');
    const backendUrlFallback = host ? `${proto}://${host}` : undefined;

    const originHeader = req?.headers?.origin;
    const origin = Array.isArray(originHeader)
      ? originHeader[0]
      : originHeader;
    const returnUrlFront =
      dto.returnUrlFront ||
      (origin ? `${origin.replace(/\/$/, '')}/pago/resultado` : undefined);

    const res = await this.webpayService.iniciarPago(
      usuarioId,
      dto.planId,
      returnUrlFront,
      backendUrlFallback,
    );

    if (!res.exitoso) {
      throw new BadRequestException({
        exitoso: false,
        descripcion: res.descripcion,
      });
    }

    return {
      exitoso: res.exitoso,
      descripcion: res.descripcion,
      respuesta: res.resultado,
    };
  }

  @Get('retorno')
  @Post('retorno')
  @ApiOperation({
    summary: 'URL de retorno de Webpay (Confirmación automática y activación de Plan)',
    description: 'Transbank redirige a esta ruta con token_ws, TBK_TOKEN o TBK_ORDEN_COMPRA. Se ejecuta el commit o la anulación y se redirige al frontend.',
  })
  async retorno(
    @Query('token_ws') tokenWs?: string,
    @Query('TBK_TOKEN') tbkToken?: string,
    @Query('TBK_ORDEN_COMPRA') tbkOrdenCompra?: string,
    @Body('token_ws') bodyTokenWs?: string,
    @Body('TBK_TOKEN') bodyTbkToken?: string,
    @Body('TBK_ORDEN_COMPRA') bodyTbkOrdenCompra?: string,
    @Res() res?: Response,
  ) {
    const token = tokenWs || bodyTokenWs;
    const anuladoToken = tbkToken || bodyTbkToken;
    const ordenCompra = tbkOrdenCompra || bodyTbkOrdenCompra;
    const flyAppName = this.configService.get<string>('FLY_APP_NAME');
    const defaultFrontend =
      this.configService.get<string>('FRONTEND_URL') ||
      (flyAppName ? 'https://obrix-frontend.fly.dev' : 'http://localhost:4200');

    // 1. Caso: El usuario canceló la compra (llega TBK_TOKEN, incluso si viene acompañado de token_ws)
    //          o hubo timeout/abandono en Transbank (llega TBK_ORDEN_COMPRA sin token_ws)
    if (anuladoToken || (!token && ordenCompra)) {
      const anularRes = await this.webpayService.anularPago(
        anuladoToken,
        ordenCompra,
      );
      const pago = anularRes.resultado;
      const baseDestino =
        pago?.returnUrlFront ||
        `${defaultFrontend.replace(/\/$/, '')}/pago/resultado`;
      const sep = baseDestino.includes('?') ? '&' : '?';

      if (res) {
        return res.redirect(
          303,
          `${baseDestino}${sep}estado=anulado&orden=${encodeURIComponent(pago?.buyOrder || ordenCompra || '')}`,
        );
      }
      return {
        exitoso: false,
        descripcion: 'La compra fue cancelada por el usuario en Transbank.',
      };
    }

    // 2. Caso: No llegó ningún token ni orden de compra
    if (!token) {
      const baseDestino = `${defaultFrontend.replace(/\/$/, '')}/pago/resultado`;
      const sep = baseDestino.includes('?') ? '&' : '?';

      if (res) {
        return res.redirect(
          303,
          `${baseDestino}${sep}estado=error&mensaje=${encodeURIComponent('Token de Webpay no recibido')}`,
        );
      }
      throw new BadRequestException({
        exitoso: false,
        descripcion: 'Token de Webpay no proporcionado.',
      });
    }

    // 3. Caso: Confirmar transacción y activar suscripción
    const confirmacion = await this.webpayService.confirmarPago(token);

    if (res) {
      if (confirmacion.exitoso) {
        const data = confirmacion.resultado;
        const baseDestino =
          data?.returnUrlFront ||
          `${defaultFrontend.replace(/\/$/, '')}/pago/resultado`;
        const sep = baseDestino.includes('?') ? '&' : '?';

        const queryParams = new URLSearchParams({
          estado: 'exitoso',
          orden: data?.buyOrder || '',
          plan: data?.planNombre || '',
          monto: String(data?.monto || 0),
          autorizacion: data?.autorizacion || '',
          tarjeta: data?.ultimosDigitosTarjeta || '',
          tipoPago: data?.tipoPago || '',
          cuotas: String(data?.numeroCuotas || 0),
          fecha: (data?.fecha || new Date()).toISOString(),
        }).toString();

        return res.redirect(303, `${baseDestino}${sep}${queryParams}`);
      } else {
        const pagoFallido = await this.webpayService.obtenerPagoPorToken(token);
        const baseDestino =
          pagoFallido?.returnUrlFront ||
          `${defaultFrontend.replace(/\/$/, '')}/pago/resultado`;
        const sep = baseDestino.includes('?') ? '&' : '?';

        const queryParams = new URLSearchParams({
          estado: 'rechazado',
          orden: pagoFallido?.buyOrder || '',
          monto: String(pagoFallido?.monto || 0),
          mensaje: confirmacion.descripcion || 'Pago rechazado por Transbank.',
        }).toString();

        return res.redirect(303, `${baseDestino}${sep}${queryParams}`);
      }
    }

    return {
      exitoso: confirmacion.exitoso,
      descripcion: confirmacion.descripcion,
      respuesta: confirmacion.exitoso ? confirmacion.resultado : null,
    };
  }

  @Get('estado/:buyOrder')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Consultar y reconciliar el estado de un pago Webpay por buyOrder',
    description:
      'Útil cuando el usuario presiona retroceder desde Webpay y el frontend necesita saber si la transacción quedó pendiente, aprobada o anulada.',
  })
  async consultarEstado(
    @Param('buyOrder') buyOrder: string,
    @GetUser('userId') usuarioId: number,
  ) {
    const res = await this.webpayService.verificarEstadoPago(
      buyOrder,
      usuarioId,
    );

    if (!res.exitoso) {
      throw new BadRequestException({
        exitoso: false,
        descripcion: res.descripcion,
      });
    }

    return {
      exitoso: res.exitoso,
      descripcion: res.descripcion,
      respuesta: res.resultado,
    };
  }

  @Post('anular-pendiente')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Marcar como anulado un pago INICIADA abandonado al retroceder',
  })
  async anularPendiente(
    @Body() dto: AnularPendienteDto,
    @GetUser('userId') usuarioId: number,
  ) {
    const res = await this.webpayService.cancelarPagoPendiente(
      dto.buyOrder,
      usuarioId,
    );

    if (!res.exitoso) {
      throw new BadRequestException({
        exitoso: false,
        descripcion: res.descripcion,
      });
    }

    return {
      exitoso: res.exitoso,
      descripcion: res.descripcion,
      respuesta: res.resultado,
    };
  }

  @Get('mis-pagos')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener el historial de pagos del usuario autenticado' })
  @ApiResponse({ status: 200, description: 'Historial obtenido correctamente.' })
  async misPagos(@GetUser('userId') usuarioId: number) {
    const res = await this.webpayService.obtenerHistorialUsuario(usuarioId);

    if (!res.exitoso) {
      throw new NotFoundException({
        exitoso: false,
        descripcion: res.descripcion,
      });
    }

    return {
      exitoso: res.exitoso,
      descripcion: res.descripcion,
      respuesta: res.resultado,
    };
  }

  // ==========================================
  // PANEL ADMINISTRATIVO DE PAGOS
  // ==========================================
  @Get('admin/pagos')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolEnum.ADMIN)
  @ApiOperation({
    summary: 'Panel Admin: Listar todos los pagos con filtros avanzados y métricas (Solo Admin)',
    description: 'Permite filtrar por estado, plan, rango de fechas y buscador por texto (orden, autorización, RUT, nombre, email), además de paginación.',
  })
  @ApiResponse({ status: 200, description: 'Listado de pagos y métricas recuperado exitosamente.' })
  @ApiResponse({ status: 403, description: 'Acceso denegado: requiere rol ADMIN.' })
  async obtenerPagosAdmin(@Query() filtros: FiltroPagosDto) {
    const res = await this.webpayService.obtenerTodosLosPagos(filtros);

    return {
      exitoso: res.exitoso,
      descripcion: res.descripcion,
      respuesta: res.resultado,
    };
  }
}
