import { model } from 'mongoose'
import { withId } from './base'

export const BodyweightModel = model('Bodyweight', withId({
  date: { type: String, required: true }, // 'YYYY-MM-DD'
  weight: { type: Number, required: true }, // lbs
}))
