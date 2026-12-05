import { z } from 'zod'

export const contactSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{10,20}$/).refine(v=>v.replace(/\D/g,'').length>=10 && v.replace(/\D/g,'').length<=15,'Enter a valid phone number'),
  email: z.email().max(254), address: z.string().trim().min(8).max(300),
  city: z.string().trim().min(2).max(80), postal_code: z.string().trim().regex(/^\d{5}$/,'Enter a five-digit postal code'),
  notes: z.string().trim().max(1000),
})
export type Contact = z.infer<typeof contactSchema>
export { contactFields } from './contactFields'
