import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class AnularPendienteDto {
  @ApiProperty({
    example: 'OBX-15-12345678',
    description: 'Orden de compra del pago iniciado que fue abandonado',
  })
  @IsString()
  @IsNotEmpty()
  buyOrder!: string;
}
