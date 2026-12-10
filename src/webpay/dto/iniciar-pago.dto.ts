import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsUrl } from 'class-validator';

export class IniciarPagoDto {
  @ApiProperty({
    example: 2,
    description: 'ID numérico del plan que se desea contratar o renovar',
  })
  @IsInt()
  @IsNotEmpty()
  planId!: number;

  @ApiPropertyOptional({
    example: 'http://localhost:4200/pago/resultado',
    description:
      'URL de retorno del frontend a la que redirigir tras finalizar el pago (opcional)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsUrl({
    require_tld: false,
    protocols: ['http', 'https'],
    require_protocol: true,
  })
  returnUrlFront?: string;
}
