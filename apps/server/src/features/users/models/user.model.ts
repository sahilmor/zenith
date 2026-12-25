import { hashPassword, verifyPassword } from '../../../utils/password.js';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import type { EmailKind } from '@pm/types';
import type { AuthProvider, UserRole } from '../../../types/auth.js';

/** Every kind of email about cards. */
export const emailKinds: EmailKind[] = ['assigned', 'mentioned', 'daily'];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, minlength: 8, select: false },
    avatar: { type: String, default: null },
    role: {
      type: String,
      enum: ['user', 'admin'] satisfies UserRole[],
      default: 'user',
      index: true,
    },
    isVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, default: null, select: false },
    emailVerificationExpiresAt: { type: Date, default: null, select: false },
    passwordResetToken: { type: String, default: null, select: false },
    passwordResetExpiresAt: { type: Date, default: null, select: false },
    provider: {
      type: String,
      enum: ['local', 'google', 'github'] satisfies AuthProvider[],
      default: 'local',
    },
    /** Which emails they get. Signing up turns them all on; accounts from before that have none. */
    emails: {
      type: [String],
      enum: emailKinds,
      default: [],
      index: true,
    },
    timeZone: { type: String, default: 'UTC' },
    /** The day, in their time zone, that the morning email was last taken care of. */
    dailyEmailOn: { type: String, default: null, select: false },
  },
  { timestamps: true },
);

userSchema.pre('save', async function hashUserPassword() {
  if (this.isModified('password')) this.password = await hashPassword(this.password);
});

userSchema.methods.comparePassword = function comparePassword(
  candidatePassword: string,
): Promise<boolean> {
  return verifyPassword(candidatePassword, this.password as string);
};

export type User = InferSchemaType<typeof userSchema>;
export interface UserDocument extends HydratedDocument<User> {
  comparePassword(candidatePassword: string): Promise<boolean>;
}
export const UserModel = model<User>('User', userSchema);
