import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Usuario } from 'src/usuario/entities/usuario.entity';
import { Result } from 'src/common/interfaces/result';
import { Rol } from 'src/rol/entities/rol.entity';
import { RolEnum } from 'src/rol/rol.enum';
import {
  AuthPayload,
  PasswordChangedPayload,
} from './interfaces/auth.interface';
import { MailService } from 'src/mail/mail.service';
import { MailTemplate } from 'src/mail/mail-template.enum';
import { VerificarCodigoDto } from './dto/verificar-codigo.dto';
import { ResetPasswordDto } from './dto/resetear-pass.dto';
import { CambiarPassDto } from './dto/cambiar-pass.dto';
import { SuscripcionService } from 'src/suscripcion/suscripcion.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,
    private readonly jwtService: JwtService,
    @InjectRepository(Rol)
    private readonly rolRepository: Repository<Rol>,

    private readonly mailService: MailService,
    private readonly suscripcionService: SuscripcionService,
  ) {}

  // REGISTRO
  async registro(
    registerDto: RegisterDto,
  ): Promise<
    Result<
      Omit<Usuario, 'password'> & {
        suscripcionActiva: boolean;
        requierePago: boolean;
      }
    >
  > {
    const {
      rut,
      nombre,
      ap_paterno,
      ap_materno,
      email,
      password,
      telefono,
      planId,
    } = registerDto;

    const usuarioExistente = await this.usuarioRepository.findOne({
      where: [{ email }, { rut }],
    });

    if (usuarioExistente) {
      const mensaje =
        usuarioExistente.email === email
          ? 'El correo electrónico ya está registrado.'
          : 'El RUT ya se encuentra registrado.';
      return Result.fallo(mensaje);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const nuevoUsuario = this.usuarioRepository.create({
      rut,
      nombre,
      ap_paterno,
      ap_materno,
      email,
      password: hashedPassword,
      telefono,
      rol: { id: RolEnum.LIDER },
      activo: true,
    });

    await this.usuarioRepository.save(nuevoUsuario);

    // Crear la suscripción con el plan elegido (si tiene costo, queda pendiente hasta confirmar pago en Webpay)
    let suscripcionActiva = true;
    try {
      const suscripcion = await this.suscripcionService.crearParaRegistro(
        nuevoUsuario.id,
        planId,
      );
      suscripcionActiva = suscripcion.activa;
    } catch (error: any) {
      // Si el plan no existe, eliminamos el usuario recién creado y retornamos error
      await this.usuarioRepository.remove(nuevoUsuario);
      return Result.fallo(error.message ?? 'Error al asignar el plan.');
    }

    const { password: _, ...usuarioSinPassword } = nuevoUsuario;
    return Result.ok(
      {
        ...usuarioSinPassword,
        suscripcionActiva,
        requierePago: !suscripcionActiva,
      },
      suscripcionActiva
        ? 'Usuario registrado exitosamente.'
        : 'Usuario registrado. Completa el pago en Webpay para activar tu suscripción.',
    );
  }

  // LOGIN
  async login(loginDto: LoginDto): Promise<Result<AuthPayload>> {
    const { email, password } = loginDto;

    // 1. Buscar usuario trayendo EXPLÍCITAMENTE la columna password que tiene { select: false }
    const usuario = await this.usuarioRepository
      .createQueryBuilder('usuario')
      .addSelect('usuario.password')
      .leftJoinAndSelect('usuario.rol', 'rol')
      .leftJoinAndSelect('usuario.suscripcion', 'suscripcion')
      .where('usuario.email = :email', { email })
      .getOne();

    if (!usuario) {
      return Result.fallo<AuthPayload>('Correo o contraseña incorrectos.');
    }

    // 2. Verificar si está activo
    if (!usuario.activo) {
      return Result.fallo<AuthPayload>('El usuario se encuentra inactivo.');
    }

    // 3. Verificar contraseña con bcrypt (ahora usuario.password tiene el hash)
    const esPasswordValida = await bcrypt.compare(password, usuario.password);
    if (!esPasswordValida) {
      return Result.fallo<AuthPayload>('Correo o contraseña incorrectos.');
    }

    // 4. Generar JWT Token y retornar el payload esperado
    const payload = {
      sub: usuario.id,
      uuid: usuario.uuid,
      email: usuario.email,
      nombre: usuario.nombre,
      ap_paterno: usuario.ap_paterno,
      rol: usuario.rol?.nombre,
      rolId: usuario.rol?.id,
    };

    const token = this.jwtService.sign(payload);
    const esLider = usuario.rol?.id === RolEnum.LIDER;
    const suscripcionActiva = esLider
      ? (usuario.suscripcion?.activa ?? false)
      : true;

    return Result.ok<AuthPayload>(
      {
        access_token: token,
        suscripcionActiva,
        requierePago: esLider && !suscripcionActiva,
      },
      'Inicio de sesión exitoso.',
    );
  }

  async solicitarRecuperacion(
    dto: ResetPasswordDto,
  ): Promise<Result<ResetPasswordDto>> {
    const { email } = dto;
    const usuario = await this.usuarioRepository.findOne({
      where: { email },
    });

    if (!usuario) {
      return Result.fallo<ResetPasswordDto>(
        `¡Mm, hay algo sospechoso... Si el correo realmente está registrado, se enviará el código de recuperación. `,
      );
    }
    const codigo = Math.floor(100000 + Math.random() * 900000).toString();

    const expiracion = new Date();
    expiracion.setMinutes(expiracion.getMinutes() + 15);

    usuario.codigoRecuperacion = codigo;
    usuario.codigoExpiracion = expiracion;
    await this.usuarioRepository.save(usuario);

    const resultadoCorreo = await this.mailService.enviarCorreo({
      to: usuario.email,
      subject: 'Codigo de recuperación - Obrix',
      plantilla: MailTemplate.RESESTABLECER_PASS,
      contexto: {
        nombre: usuario.nombre,
        codigo: codigo,
      },
    });

    if (!resultadoCorreo) {
      return Result.fallo<ResetPasswordDto>(
        `No se pudo enviar el correo de recuperación.`,
      );
    }

    return Result.ok<ResetPasswordDto>(
      { email: usuario.email },
      'Codigo de recuperación enviado exitosamente.',
    );
  }

  async verificarCodigo(
    dto: VerificarCodigoDto,
  ): Promise<Result<{ email: string; reset_token: string }>> {
    const { email, codigo } = dto;

    // Buscamos directamente por el código si no viene el email
    const usuario = await this.usuarioRepository.findOne({
      where: email
        ? { email, codigoRecuperacion: codigo }
        : { codigoRecuperacion: codigo },
    });

    if (!usuario || !usuario.codigoRecuperacion || !usuario.codigoExpiracion) {
      return Result.fallo(
        'Solicitud inválida o el código no pertenece a ninguna cuenta activa.',
      );
    }

    if (new Date() > new Date(usuario.codigoExpiracion)) {
      return Result.fallo('El código de verificación ha expirado.');
    }

    // Generar reset_token temporal de 15 minutos firmado criptográficamente
    const reset_token = this.jwtService.sign(
      {
        sub: usuario.id,
        uuid: usuario.uuid,
        email: usuario.email,
        scope: 'password_reset',
      },
      { expiresIn: '15m' },
    );

    return Result.ok(
      {
        email: usuario.email,
        reset_token,
      },
      'Código verificado correctamente. Puedes proceder a cambiar tu contraseña.',
    );
  }

  async cambiarPasswordConCodigo(
    dto: CambiarPassDto,
    authHeader?: string,
  ): Promise<Result<PasswordChangedPayload>> {
    const { nuevaPassword } = dto;
    const confirmacion =
      dto.confirmarNuevaPassword ?? dto.confirmaNuevaPassword;

    if (!confirmacion) {
      return Result.fallo<PasswordChangedPayload>(
        'Debes confirmar la nueva contraseña.',
      );
    }

    if (nuevaPassword !== confirmacion) {
      return Result.fallo<PasswordChangedPayload>(
        'Las contraseñas no coinciden.',
      );
    }

    // Extraer token desde Authorization: Bearer <token> o desde dto.token
    const token =
      authHeader?.replace(/^Bearer\s+/i, '').trim() || dto.token?.trim();

    let usuario: Usuario | null = null;

    if (token) {
      try {
        const decoded = this.jwtService.verify(token);
        if (decoded.scope !== 'password_reset') {
          return Result.fallo<PasswordChangedPayload>(
            'El token no es válido para restablecer contraseña.',
          );
        }
        usuario = await this.usuarioRepository.findOne({
          where: { id: decoded.sub },
        });
      } catch (err: any) {
        return Result.fallo<PasswordChangedPayload>(
          'El token de recuperación es inválido o ha expirado.',
        );
      }
    } else if (dto.codigo) {
      // Compatibilidad por código OTP si no usa token
      const codigo = dto.codigo.trim();
      const email = dto.email ? dto.email.trim().toLowerCase() : undefined;

      usuario = await this.usuarioRepository.findOne({
        where: email
          ? { email, codigoRecuperacion: codigo }
          : { codigoRecuperacion: codigo },
      });

      if (
        !usuario ||
        !usuario.codigoRecuperacion ||
        usuario.codigoRecuperacion !== codigo
      ) {
        return Result.fallo<PasswordChangedPayload>(
          'Petición no autorizada. El código de recuperación es inválido o no ha sido verificado.',
        );
      }

      if (
        usuario.codigoExpiracion &&
        new Date() > new Date(usuario.codigoExpiracion)
      ) {
        return Result.fallo<PasswordChangedPayload>(
          'El código de recuperación ha expirado.',
        );
      }
    } else {
      return Result.fallo<PasswordChangedPayload>(
        'Debes enviar el token de recuperación (en Authorization Bearer) o el código.',
      );
    }

    if (!usuario) {
      return Result.fallo<PasswordChangedPayload>('Usuario no encontrado.');
    }

    const hashedPassword = await bcrypt.hash(nuevaPassword, 10);

    usuario.password = hashedPassword;
    usuario.codigoRecuperacion = null as any;
    usuario.codigoExpiracion = null as any;
    await this.usuarioRepository.save(usuario);

    return Result.ok<PasswordChangedPayload>(
      { email: usuario.email },
      'Contraseña actualizada exitosamente.',
    );
  }
}
