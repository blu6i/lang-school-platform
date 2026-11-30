import type { z } from "zod";

export function parseApiResponse<T>(
  schema: z.ZodType<T>,
  data: unknown,
  endpoint: string,
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(`Invalid API response contract: ${endpoint}`);
  }
  return result.data;
}
