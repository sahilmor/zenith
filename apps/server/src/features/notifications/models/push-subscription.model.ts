import { Schema, model } from 'mongoose';

/** One browser that shows notifications. It belongs to whoever turned them on there last. */
const pushSubscriptionSchema = new Schema(
  {
    /** The address its push service gave it. Whoever knows it and the keys can send to it. */
    endpoint: { type: String, required: true, unique: true },
    keys: {
      type: new Schema(
        { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
        { _id: false },
      ),
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

export const PushSubscriptionModel = model('PushSubscription', pushSubscriptionSchema);
