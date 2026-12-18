import * as z from "zod";

export const createUatSchema = z.object({
  countyId: z.coerce.number().int().gt(0),
  name: z.string().trim().min(1, "Numele este obligatoriu"),
  siruta: z.number().int().gte(0),
  svgPath: z.string(),
  isResidence: z.boolean().optional(),
  slotsStatus: z
    .union([
      z.literal(-1),
      z.literal(0),
      z.literal(1),
      z.literal(2),
      z.literal(4),
    ])
    .nullable()
    .optional(),
  population: z.number().int().gte(0).max(2147483647).nullable().optional(),
  hallMail: z.email("Adresa de email nu este validă").nullable().optional(),
  petitionLink: z
    .url({ protocol: /^https?$/ })
    .nullable()
    .optional(),
});

export const getUatsQuerySchema = z.object({
  countyId: z.coerce.number().int().gt(0).optional(),
});

export const getUatSchema = z.object({
  uatId: z.coerce.number().int().gt(0),
});

export const updateUatSchema = createUatSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
