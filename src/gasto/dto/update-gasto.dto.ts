import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateGastoDto {
  @ApiPropertyOptional({
    description: 'Nombre o título corto del gasto',
    example: 'Compra de Vulcanita y Perfiles (Actualizado)',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'El nombre del gasto no puede estar vacío.' })
  nombre?: string;

  @ApiPropertyOptional({
    description: 'Descripción detallada del gasto',
    example: 'Planchas de vulcanita 15mm y montantes para tabiquería',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'La descripción del gasto no puede estar vacía.' })
  descripcion?: string;

  @ApiPropertyOptional({
    description: 'Monto total del gasto en CLP',
    example: 52000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'El monto debe ser un número válido.' })
  @IsPositive({ message: 'El monto debe ser mayor a 0.' })
  monto?: number;

  @ApiPropertyOptional({
    description: 'UUID del proyecto asociado',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El proyectoId debe ser un UUID válido.' })
  proyectoId?: string;

  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'Nuevo archivo o comprobante del gasto (opcional)',
  })
  @IsOptional()
  imagen?: any;
}
