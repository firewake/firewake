import { z } from "zod";

import { workspaceNameSchema } from "./workspace-name";

export const workspaceSchema = z.strictObject({
	schemaVersion: z.literal(1),
	name: workspaceNameSchema,
});

export type WorkspaceConfig = z.infer<typeof workspaceSchema>;
