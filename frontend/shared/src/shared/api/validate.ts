import type { z } from "zod";

export function parseApiResponse<T>(
  schema: z.ZodType<T>,
  data: unknown,
  endpoint: string,
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(
      `[API Contract Error] ${endpoint}`,
      result.error.flatten(),
      data,
    );
    throw new Error(`Invalid API response contract at ${endpoint}`);
  }
  return result.data;
}
