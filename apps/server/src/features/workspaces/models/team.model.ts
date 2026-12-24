import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const teamSchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

/** "Design" and "design" are the same team. */
export const teamNameCollation = { locale: 'en', strength: 2 };
teamSchema.index({ workspaceId: 1, name: 1 }, { unique: true, collation: teamNameCollation });

export type Team = InferSchemaType<typeof teamSchema>;
export type TeamDocument = HydratedDocument<Team>;
export const TeamModel = model<Team>('Team', teamSchema);
