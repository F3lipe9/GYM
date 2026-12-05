import { model, Schema, type SchemaDefinition } from 'mongoose'
import { baseFields, schemaOptions } from './base'
import { SIZE_KEYS } from '../schemas'

const measurements: SchemaDefinition = Object.fromEntries(SIZE_KEYS.map((k) => [k, Number]))

// One entry per date (cm), so the date is the key instead of an id.
const sizeSchema = new Schema(
  { date: { type: String, required: true }, ...measurements, ...baseFields },
  schemaOptions
)
sizeSchema.index({ userId: 1, date: 1 }, { unique: true })

export const SizeModel = model('Size', sizeSchema)
