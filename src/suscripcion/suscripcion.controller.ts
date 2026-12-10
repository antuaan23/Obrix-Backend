import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SuscripcionService } from './suscripcion.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { GetUser } from 'src/auth/decorators/get-user.decorator';
import { CreateSuscripcionDto } from './dto/create-suscripcion.dto';
import { RolEnum } from 'src/rol/rol.enum';

@ApiTags('Suscripción')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('suscripcion')
export class SuscripcionController {
  constructor(private readonly suscripcionService: SuscripcionService) {}

  @Get('resumen')
  @ApiOperation({ summary: 'Ver uso actual del plan y cobro estimado del mes' })
  calcularResumen(@GetUser('userId') usuarioId: number) {
    return this.suscripcionService.calcularResumen(usuarioId);
  }

  @Patch('cambiar-plan')
  @ApiOperation({
    summary:
      'Cambiar el plan del usuario (planes de pago requieren flujo Webpay, salvo Admin)',
  })
  async cambiarPlan(
    @GetUser('userId') usuarioId: number,
    @GetUser('rolId') rolId: number,
    @Body() dto: CreateSuscripcionDto,
  ) {
    const res = await this.suscripcionService.solicitarCambioPlanDirecto(
      usuarioId,
      dto.planId,
      rolId === Number(RolEnum.ADMIN),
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
}
