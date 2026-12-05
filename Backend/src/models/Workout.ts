import { model, Schema } from 'mongoose'
import { withId } from './base'

const setSchema = new Schema({ weight: Number, reps: Number }, { _id: false })
const entrySchema = new Schema({ exerciseId: String, sets: [setSchema] }, { _id: false })

export const WorkoutModel = model('Workout', withId({
  date: { type: String, required: true }, // 'YYYY-MM-DD'
  templateId: String,
  exercises: [entrySchema],
}))
