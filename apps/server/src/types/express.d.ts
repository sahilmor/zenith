import type { AuthenticatedUser } from './auth.js';
import type { WorkspaceMemberDocument } from '../features/workspaces/models/workspace-member.model.js';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthenticatedUser;
      workspaceMembership?: WorkspaceMemberDocument;
    }
  }
}

export {};
