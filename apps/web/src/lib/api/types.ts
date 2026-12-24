import type { EmailKind } from '@pm/types';

export interface ApiEnvelope<TData> {
  success: boolean;
  message: string;
  data: TData | null;
  errors: unknown[] | null;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  role: string;
  isVerified: boolean;
  provider: string;
  /** Missing in sessions from before these emails existed. */
  emails?: EmailKind[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthPayload {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

export interface ApiErrorDetails {
  message: string;
  status: number;
  errors: unknown[] | null;
}
