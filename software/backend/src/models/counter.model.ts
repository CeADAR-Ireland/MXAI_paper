// counter.model.ts — separate tiny collection: { _id: 'explanation_id', seq: Number }
import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  _id: String,
  seq: { type: Number, default: 0 },
});

export const Counter = mongoose.model("Counter", counterSchema);
