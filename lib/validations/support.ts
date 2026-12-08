import { z } from "zod";

export const ticketStatusSchema = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]);
export const ticketPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export const ticketCategorySchema = z.enum([
  "TECHNICAL",
  "ACADEMIC",
  "ENROLLMENT",
  "ACCOUNT",
  "OTHER",
]);

export const createSupportTicketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(4, "Subject must be at least 4 characters.")
    .max(150, "Subject cannot exceed 150 characters."),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(3000, "Description cannot exceed 3000 characters."),
  category: ticketCategorySchema,
  priority: ticketPrioritySchema.default("MEDIUM"),
});

export const replySupportTicketSchema = z.object({
  ticketId: z.string().trim().min(1, "Ticket ID is required."),
  body: z
    .string()
    .trim()
    .min(1, "Reply message cannot be empty.")
    .max(3000, "Reply cannot exceed 3000 characters."),
});

export const updateSupportTicketStatusSchema = z.object({
  ticketId: z.string().trim().min(1, "Ticket ID is required."),
  status: ticketStatusSchema,
});

export type CreateSupportTicketInput = z.infer<
  typeof createSupportTicketSchema
>;
export type ReplySupportTicketInput = z.infer<typeof replySupportTicketSchema>;
export type UpdateSupportTicketStatusInput = z.infer<
  typeof updateSupportTicketStatusSchema
>;
