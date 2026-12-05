import { model, Schema } from 'mongoose'
import { schemaOptions } from './base'

// One document per user.
const settingsSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    sizeUnit: { type: String, enum: ['cm', 'in'], required: true },
    updatedAt: { type: String, required: true },
  },
  schemaOptions
)

export const SettingsModel = model('Settings', settingsSchema)
