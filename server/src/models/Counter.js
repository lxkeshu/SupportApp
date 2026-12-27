import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0, required: true },
});

export const Counter = mongoose.model('Counter', counterSchema);

export async function getNextCounterValue(counterId) {
  const counter = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return counter.seq;
}

export async function getNextTicketNumber() {
  const seq = await getNextCounterValue('ticketNumber');
  return `TKT-${String(seq).padStart(4, '0')}`;
}
