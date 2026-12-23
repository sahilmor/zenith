import crypto from 'node:crypto';
import { WorkspaceInvitationModel } from './models/workspace-invitation.model.js';

/**
 * What the database keeps of an invite's code, so reading the database opens no workspace. In
 * base64url, which tells it apart from the codes themselves: those are 64 hex characters.
 */
export const hashInvitationToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('base64url');

/** Invites made before codes were hashed. Their links keep working. Safe to run on every start. */
export const hashOldInvitationTokens = async (): Promise<number> => {
  const old = await WorkspaceInvitationModel.find({ token: /^[a-f\d]{64}$/ }).select('token');
  for (const { _id, token } of old)
    await WorkspaceInvitationModel.updateOne({ _id }, { token: hashInvitationToken(token) });
  return old.length;
};
