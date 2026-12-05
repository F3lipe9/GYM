import { model, Schema } from 'mongoose'
import { withId } from './base'

const itemSchema = new Schema({ exerciseId: String, setCount: Number }, { _id: false })

// A "split" in the UI.
export const TemplateModel = model('Template', withId({
  name: { type: String, required: true },
  exercises: [itemSchema],
}))
