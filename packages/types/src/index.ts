export type EntityId = string;

export type ISODateString = string;

export interface ApiEnvelope<TData> {
  readonly data: TData;
  readonly requestId: string;
}

export type WorkspaceRole = 'owner' | 'admin' | 'manager' | 'member' | 'guest';
export type WorkspaceMemberStatus = 'active' | 'invited' | 'suspended';
export type WorkspaceInvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked';
export type WorkspaceVisibility = 'private' | 'public';
export type ProjectVisibility = 'private' | 'public';
export type ProjectStatus = 'active' | 'archived';
/** Emails someone can switch on: cards they are given, mentions and replies, and what is due. */
export type EmailKind = 'assigned' | 'mentioned' | 'daily';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'open' | 'in_progress' | 'done' | 'archived';
export interface WorkspaceSettings {
  readonly allowPublicDiscovery: boolean;
}

export interface WorkspaceSummary {
  readonly id: EntityId;
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly logo: string | null;
  readonly ownerId: EntityId;
  readonly visibility: WorkspaceVisibility;
  readonly settings: WorkspaceSettings;
  readonly archived: boolean;
  readonly currentUserRole?: WorkspaceRole;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface WorkspaceMemberUser {
  readonly id: EntityId;
  readonly name: string;
  readonly email: string;
  readonly avatar: string | null;
}

export interface WorkspaceMemberSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly userId: EntityId;
  readonly role: WorkspaceRole;
  readonly status: WorkspaceMemberStatus;
  readonly teamIds: EntityId[];
  readonly invitedBy?: EntityId | null;
  readonly joinedAt?: ISODateString | null;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
  readonly user?: WorkspaceMemberUser;
}

/** Who is in it is on each member, as `teamIds`. */
export interface TeamSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly name: string;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface WorkspaceInvitationSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly email: string;
  readonly role: WorkspaceRole;
  /** The teams they are in as soon as they join. */
  readonly teamIds: EntityId[];
  readonly invitedBy: EntityId;
  readonly expiresAt: ISODateString;
  readonly acceptedAt?: ISODateString | null;
  readonly status: WorkspaceInvitationStatus;
  readonly createdAt: ISODateString;
}

export interface WorkspaceInvitationPreview {
  readonly workspaceId: EntityId;
  readonly workspaceName: string;
  readonly email: string;
  readonly role: WorkspaceRole;
  readonly expiresAt: ISODateString;
  readonly status: WorkspaceInvitationStatus;
}

export interface ProjectSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly name: string;
  readonly key: string;
  readonly description: string | null;
  readonly icon: string | null;
  readonly color: string | null;
  readonly coverImage: string | null;
  readonly visibility: ProjectVisibility;
  /** The teams it is for. Null: everyone in the workspace. Empty: only owners and admins. */
  readonly teamIds: EntityId[] | null;
  readonly status: ProjectStatus;
  readonly ownerId: EntityId;
  readonly createdBy: EntityId;
  readonly archivedAt: ISODateString | null;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface BoardSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly projectId: EntityId;
}

export interface ColumnSummary {
  readonly id: EntityId;
  readonly boardId: EntityId;
  readonly name: string;
  readonly color: string | null;
  readonly order: number;
  readonly limit: number | null;
  /** Cards in here are finished: never late, and not on anyone's list of open cards. */
  readonly done: boolean;
  readonly archived: boolean;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

/** Everything a board shows, in one answer. */
export interface ProjectBoard extends BoardSummary {
  readonly project: ProjectSummary;
  readonly columns: ColumnSummary[];
  readonly tasks: TaskSummary[];
}

export interface TaskSummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly projectId: EntityId;
  readonly boardId: EntityId;
  readonly columnId: EntityId;
  readonly title: string;
  readonly description: string | null;
  readonly order: number;
  /** Shown with the project key, e.g. WEB-14. Null only until an old card is numbered. */
  readonly number: number | null;
  readonly priority: TaskPriority;
  readonly status: TaskStatus;
  readonly assigneeIds: EntityId[];
  readonly reporterId: EntityId;
  readonly labels: string[];
  readonly dueDate: ISODateString | null;
  readonly archived: boolean;
  readonly createdBy: EntityId;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

/** A card that still needs doing, with the column it is in: on a team's page, or in My work. */
export interface OpenCard extends Pick<
  TaskSummary,
  'id' | 'projectId' | 'number' | 'title' | 'priority' | 'status' | 'assigneeIds' | 'dueDate'
> {
  readonly columnName: string;
}

export interface SubtaskSummary {
  readonly id: EntityId;
  readonly taskId: EntityId;
  readonly title: string;
  readonly completed: boolean;
  readonly order: number;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface TaskCommentSummary {
  readonly id: EntityId;
  readonly taskId: EntityId;
  readonly parentCommentId: EntityId | null;
  readonly authorId: EntityId;
  readonly content: string;
  readonly mentionedUserIds: EntityId[];
  readonly editedAt: ISODateString | null;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface TaskActivitySummary {
  readonly id: EntityId;
  readonly workspaceId: EntityId;
  readonly projectId: EntityId;
  readonly boardId: EntityId;
  readonly taskId: EntityId;
  readonly userId: EntityId;
  readonly action: string;
  readonly metadata: Record<string, unknown>;
  readonly createdAt: ISODateString;
}

export type RealtimeResource =
  'workspace' | 'project' | 'board' | 'column' | 'task' | 'comment' | 'member' | 'team';

export type RealtimeAction =
  | 'created'
  | 'updated'
  | 'archived'
  | 'restored'
  | 'deleted'
  | 'moved'
  | 'reordered'
  | 'removed'
  | 'joined'
  | 'left'
  | 'invited';

export interface RealtimeMutationPayload<TData = unknown> {
  readonly id: string;
  readonly resource: RealtimeResource;
  readonly action: RealtimeAction;
  readonly workspaceId: EntityId;
  readonly projectId?: EntityId;
  readonly boardId?: EntityId;
  readonly taskId?: EntityId;
  readonly actorId: EntityId;
  /** The browser tab the change was made in, if it was made in one. */
  readonly tabId?: string;
  readonly data?: TData;
  readonly timestamp: ISODateString;
}

export interface PresenceUserSummary {
  readonly userId: EntityId;
  readonly name: string;
  readonly email: string;
  readonly avatar: string | null;
  readonly online: boolean;
  readonly lastSeen: ISODateString;
  readonly connectionCount: number;
}

export interface PresenceSnapshotPayload {
  readonly scope: 'workspace' | 'project' | 'board' | 'task';
  readonly roomId: EntityId;
  readonly users: PresenceUserSummary[];
}

export type NotificationType =
  | 'task_assigned'
  | 'task_unassigned'
  | 'comment_mention'
  | 'comment_reply'
  | 'task_moved'
  | 'workspace_invitation'
  | 'workspace_role_changed'
  | 'project_created'
  | 'task_archived'
  | 'task_restored';

export interface NotificationSummary {
  readonly id: EntityId;
  readonly userId: EntityId;
  readonly workspaceId: EntityId | null;
  readonly projectId: EntityId | null;
  readonly taskId: EntityId | null;
  readonly actorId: EntityId | null;
  readonly type: NotificationType;
  readonly title: string;
  readonly message: string;
  readonly metadata: Record<string, unknown>;
  readonly isRead: boolean;
  readonly readAt: ISODateString | null;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

export interface NotificationListSummary {
  readonly items: NotificationSummary[];
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly hasMore: boolean;
}
