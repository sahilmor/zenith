import { Schema, model } from 'mongoose';

const emailCountSchema = new Schema({
  /** The day, and whose emails are counted: one person's, or everyone's. */
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, expires: '2d' },
});

const EmailCountModel = model('EmailCount', emailCountSchema);

/** Kept in the database, as the server forgets everything when it goes to sleep. */
export const countEmail = async (key: string, by: 1 | -1): Promise<number> =>
  (
    await EmailCountModel.findOneAndUpdate(
      { _id: key },
      { $inc: { count: by } },
      { upsert: true, returnDocument: 'after' },
    )
  ).count;
