export interface AuthPayload {
  access_token: string;
  suscripcionActiva?: boolean;
  requierePago?: boolean;
}

export interface ResetPayload {
  email: string;
}

export interface PasswordChangedResponse {
  email: string;
  actualizadoAt: Date;
}

export interface PasswordChangedPayload {
  email: string;
}
