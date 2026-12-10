import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateTrabajadorDto {
  @ApiProperty({
    description: 'RUT del trabajador',
    example: '12345678-9',
  })
  @IsString()
  @IsNotEmpty()
  rut!: string;

  @ApiProperty({
    description: 'Nombre del trabajador',
    example: 'Carlos',
  })
  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @ApiProperty({
    description: 'Apellido paterno del trabajador',
    example: 'González',
  })
  @IsString()
  @IsNotEmpty()
  ap_paterno!: string;

  @ApiPropertyOptional({
    description: 'Apellido materno del trabajador',
    example: 'Muñoz',
  })
  @IsString()
  @IsOptional()
  ap_materno?: string;

  @ApiProperty({
    description: 'Correo del trabajador',
    example: 'carlos.gonzalez@empresa.cl',
  })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({
    description: 'Contraseña inicial del trabajador',
    example: 'password123',
  })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({
    description:
      'Teléfono del trabajador (solo dígitos, opcionalmente + al inicio)',
    example: '+56912345678',
  })
  @IsString({ message: 'El teléfono debe ser una cadena de texto válida.' })
  @IsNotEmpty({ message: 'El teléfono es obligatorio.' })
  @MaxLength(12, {
    message: 'El teléfono no puede superar los 12 caracteres.',
  })
  @Matches(/^\+?\d{8,11}$/, {
    message:
      'El teléfono debe contener solo números (opcionalmente + al inicio) y tener entre 8 y 12 caracteres (ej: +56912345678).',
  })
  telefono!: string;
}
