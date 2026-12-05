import { Schema, type SchemaDefinition } from 'mongoose'

// Fields every synced document carries. Timestamps are client-supplied ISO strings
// (not Mongoose timestamps): last-write-wins compares the client's updatedAt.
export const baseFields: SchemaDefinition = {
  userId: { type: String, required: true },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
  // Set → the record is a tombstone: deleted, but kept so other devices learn about it.
  deletedAt: { type: String },
}

// `id: false` turns off Mongoose's virtual `id` so the client-generated one is a real field.
export const schemaOptions = { id: false, versionKey: false, minimize: false } as const

export function withId(fields: SchemaDefinition): Schema {
  const schema = new Schema({ id: { type: String, required: true }, ...fields, ...baseFields }, schemaOptions)
  schema.index({ userId: 1, id: 1 }, { unique: true })
  return schema
}
