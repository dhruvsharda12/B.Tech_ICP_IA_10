import { z } from "zod";
export const organiserApprovalSchema = z.object({
  body: z.object({ approved: z.boolean() }).strict()
});
