import { ExerciseModel } from '../models/Exercise'
import { exerciseSchema } from '../schemas'
import { idResourceRoutes } from './resource'

// PUT /exercises/:id, DELETE /exercises/:id (custom exercises only)
export const exerciseRoutes = () => idResourceRoutes(ExerciseModel, exerciseSchema)
