import { model } from 'mongoose'
import { withId } from './base'

// Custom exercises only.
export const ExerciseModel = model('Exercise', withId({
  name: { type: String, required: true },
  isDefault: { type: Boolean, default: false },
  category: String,
  equipment: String,
  type: { type: String },
}))
