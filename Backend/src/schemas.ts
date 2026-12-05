// zod schemas for request bodies. The TypeScript types are inferred from them,
// so validation and types can never drift apart.
import { z } from 'zod'

// Calendar dates stay 'YYYY-MM-DD' strings end to end. A Date would be stored in
// UTC and bring back the evening-workout-lands-on-tomorrow bug.
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
// Instants (createdAt / updatedAt) are ISO strings in UTC, which sort lexicographically.
const instant = z.string().datetime()
const id = z.string().min(1).max(100)

const stamps = { createdAt: instant, updatedAt: instant }

export const workoutSchema = z.object({
  id,
  date: dateString,
  templateId: id.optional(),
  exercises: z.array(z.object({
    exerciseId: id,
    sets: z.array(z.object({
      weight: z.number().finite().min(0),
      reps: z.number().finite().min(0),
    })),
  })),
  ...stamps,
})

// Custom exercises only; defaults live in the frontend source.
export const exerciseSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  isDefault: z.literal(false).default(false),
  category: z.string().max(50).optional(),
  equipment: z.string().max(50).optional(),
  type: z.string().max(50).optional(),
  ...stamps,
})

export const templateSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  exercises: z.array(z.object({
    exerciseId: id,
    setCount: z.number().int().min(0).max(100),
  })),
  ...stamps,
})

export const bodyweightSchema = z.object({
  id,
  date: dateString,
  weight: z.number().finite().positive(),
  ...stamps,
})

// Keys match SIZE_FIELDS in the frontend (stored keys, never renamed). Values are cm.
export const SIZE_KEYS = [
  'neck', 'chest', 'leftArm', 'rightArm', 'waist', 'leftLeg', 'rightLeg', 'leftCalf', 'rightCalf',
] as const

const cm = z.number().finite().positive().optional()
const sizeFields = Object.fromEntries(SIZE_KEYS.map((k) => [k, cm])) as Record<(typeof SIZE_KEYS)[number], typeof cm>

export const sizeSchema = z.object({ date: dateString, ...sizeFields, ...stamps })

export const settingsSchema = z.object({
  sizeUnit: z.enum(['cm', 'in']),
  updatedAt: instant,
})

export const importSchema = z.object({
  workouts: z.array(workoutSchema).default([]),
  exercises: z.array(exerciseSchema).default([]),
  templates: z.array(templateSchema).default([]),
  bodyweight: z.array(bodyweightSchema).default([]),
  sizes: z.array(sizeSchema).default([]),
  settings: settingsSchema.optional(),
})

export const loginSchema = z.object({ password: z.string().min(1).max(200) })

export type Workout = z.infer<typeof workoutSchema>
export type Exercise = z.infer<typeof exerciseSchema>
export type Template = z.infer<typeof templateSchema>
export type Bodyweight = z.infer<typeof bodyweightSchema>
export type Size = z.infer<typeof sizeSchema>
export type Settings = z.infer<typeof settingsSchema>
export type ImportBody = z.infer<typeof importSchema>
