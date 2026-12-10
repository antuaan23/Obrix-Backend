import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({
    description: 'RUT del usuario',
    example: '12345678-9',
  })
  @IsString()
  @IsNotEmpty()
  rut!: string;

  @ApiProperty({
    description: 'Nombre del usuario',
    example: 'Leo',
  })
  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @ApiProperty({
    description: 'Apellido paterno del usuario',
    example: 'Messi',
  })
  @IsString()
  @IsNotEmpty()
  ap_paterno!: string;

  @ApiProperty({
    description: 'Apellido materno del usuario',
    example: 'Cuccitini',
  })
  @IsString()
  @IsOptional()
  ap_materno!: string;

  @ApiProperty({
    description: 'Correo del usuario',
    example: 'leo.messi10@gmail.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({
    description: 'Contraseña del usuario',
    example: '12345678',
  })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({
    description:
      'Telefono del usuario (solo dígitos, opcionalmente + al inicio)',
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

  @ApiProperty({
    description: 'ID del plan elegido al registrarse (ver GET /plan)',
    example: 1,
  })
  @IsInt()
  @IsNotEmpty()
  planId!: number;
}
