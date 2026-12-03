import { describe, expect, it } from "vitest";

import { validateWorkspaceName, workspaceNameSchema } from "./workspace-name";

describe("workspaceNameSchema", () => {
	it.each(["my-app", "example.com"])("accepts %s", (name) => {
		expect(workspaceNameSchema.safeParse(name).success).toBe(true);
	});

	it.each([
		"", // empty
		"MyApp", // uppercase
		"my/app", // path separator
		"con", // reserved on Windows
		"_private", // npm: must not start with _ or .
		"a".repeat(215), // npm: too long
	])("rejects %j", (name) => {
		expect(workspaceNameSchema.safeParse(name).success).toBe(false);
	});

	it("returns stable Firewake messages instead of dependency messages", () => {
		expect(validateWorkspaceName("MyApp")).toEqual({
			success: false,
			issues: [{ message: "Workspace name must be lowercase." }],
		});
	});
});
