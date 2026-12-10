import {
  Controller,
  Post,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Get,
  Patch,
  Param,
  ParseUUIDPipe,
  NotFoundException,
  Delete,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
  ApiResponse,
} from '@nestjs/swagger';

import { GastoService } from './gasto.service';
import { CreateGastoDto } from './dto/create-gasto.dto';
import { UpdateGastoDto } from './dto/update-gasto.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { GastoResponseDto } from './dto/gasto-response.dto';

@ApiTags('Gastos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('gastos')
export class GastoController {
  constructor(private readonly gastoService: GastoService) {}

  @Post()
  @ApiOperation({ summary: 'Registrar un nuevo gasto con comprobante' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Gasto registrado exitosamente.' })
  @ApiResponse({
    status: 400,
    description: 'Error al registrar el gasto o datos inválidos.',
  })
  @UseInterceptors(
    FileInterceptor('imagen', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    }),
  )
  async create(
    @Body() dto: CreateGastoDto,
    @GetUser('uuid') usuarioUuid: string,
    @UploadedFile() file?: any,
  ) {
    const result = await this.gastoService.create(dto, usuarioUuid, file);

    if (!result.exitoso) {
      throw new BadRequestException({
        exitoso: result.exitoso,
        descripcion: result.descripcion,
      });
    }

    return {
      exitoso: result.exitoso,
      descripcion: result.descripcion,
      respuesta: result.resultado
        ? GastoResponseDto.fromEntity(result.resultado)
        : null,
    };
  }

  @Get('proyecto/:proyectoUuid')
  @ApiOperation({ summary: 'Obtener todos los gastos asociados a un proyecto' })
  @ApiResponse({ status: 200, description: 'Gastos obtenidos exitosamente.' })
  @ApiResponse({
    status: 404,
    description: 'Proyecto no encontrado o sin gastos.',
  })
  async findByProyectoUuid(@Param('proyectoUuid') proyectoUuid: string) {
    const result = await this.gastoService.findByProyectoUuid(proyectoUuid);

    if (!result.exitoso) {
      throw new NotFoundException({
        exitoso: result.exitoso,
        descripcion: result.descripcion,
      });
    }

    return {
      exitoso: result.exitoso,
      descripcion: result.descripcion,
      respuesta: result.resultado?.map(GastoResponseDto.fromEntity),
    };
  }

  @Patch(':uuid')
  @ApiOperation({
    summary: 'Editar un gasto existente (solo el creador o un Admin)',
    description:
      'Permite actualizar nombre, descripción, monto, proyecto o comprobante del gasto. Solo puede ejecutarlo el usuario que creó el gasto o un Administrador.',
  })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiResponse({ status: 200, description: 'Gasto actualizado exitosamente.' })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o proyecto no existe.',
  })
  @ApiResponse({
    status: 403,
    description: 'No tienes permiso para editar este gasto.',
  })
  @ApiResponse({ status: 404, description: 'Gasto no encontrado.' })
  @UseInterceptors(
    FileInterceptor('imagen', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    }),
  )
  async update(
    @Param('uuid', ParseUUIDPipe) uuid: string,
    @Body() dto: UpdateGastoDto,
    @GetUser('uuid') usuarioUuid: string,
    @GetUser('rolId') rolId: number,
    @UploadedFile() file?: any,
  ) {
    const result = await this.gastoService.update(
      uuid,
      dto,
      usuarioUuid,
      rolId,
      file,
    );

    if (!result.exitoso) {
      if (result.descripcion.includes('permiso')) {
        throw new ForbiddenException({
          exitoso: false,
          descripcion: result.descripcion,
        });
      }
      if (result.descripcion.includes('no encontrado')) {
        throw new NotFoundException({
          exitoso: false,
          descripcion: result.descripcion,
        });
      }
      throw new BadRequestException({
        exitoso: false,
        descripcion: result.descripcion,
      });
    }

    return {
      exitoso: result.exitoso,
      descripcion: result.descripcion,
      respuesta: result.resultado
        ? GastoResponseDto.fromEntity(result.resultado)
        : null,
    };
  }

  @Delete(':uuid')
  @ApiOperation({
    summary: 'Eliminar un gasto (solo el creador o un Admin)',
    description:
      'Elimina el gasto y su comprobante del storage. Solo puede ejecutarlo el usuario que creó el gasto o un Administrador.',
  })
  @ApiResponse({ status: 200, description: 'Gasto eliminado correctamente.' })
  @ApiResponse({
    status: 403,
    description: 'No tienes permiso para eliminar este gasto.',
  })
  @ApiResponse({ status: 404, description: 'Gasto no encontrado.' })
  async eliminar(
    @Param('uuid') uuid: string,
    @GetUser('uuid') usuarioUuid: string,
    @GetUser('rolId') rolId: number,
  ) {
    const result = await this.gastoService.eliminar(uuid, usuarioUuid, rolId);

    if (!result.exitoso) {
      if (result.descripcion.includes('permiso')) {
        throw new ForbiddenException({
          exitoso: false,
          descripcion: result.descripcion,
        });
      }
      throw new NotFoundException({
        exitoso: false,
        descripcion: result.descripcion,
      });
    }

    return {
      exitoso: result.exitoso,
      descripcion: result.descripcion,
    };
  }
}
