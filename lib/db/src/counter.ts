import mongoose, { Schema, type Model } from "mongoose";

export interface Counter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<Counter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export const CounterModel: Model<Counter> =
  (mongoose.models.Counter as Model<Counter>) ||
  mongoose.model<Counter>("Counter", counterSchema);

export async function getNextSequence(name: string): Promise<number> {
  const counter = await CounterModel.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();
  return counter?.seq ?? 1;
}
