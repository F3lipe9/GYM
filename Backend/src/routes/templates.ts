import { TemplateModel } from '../models/Template'
import { templateSchema } from '../schemas'
import { idResourceRoutes } from './resource'

// PUT /templates/:id, DELETE /templates/:id
export const templateRoutes = () => idResourceRoutes(TemplateModel, templateSchema)
