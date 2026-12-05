import { WorkoutModel } from '../models/Workout'
import { workoutSchema } from '../schemas'
import { idResourceRoutes } from './resource'

// PUT /workouts/:id, DELETE /workouts/:id
export const workoutRoutes = () => idResourceRoutes(WorkoutModel, workoutSchema)
