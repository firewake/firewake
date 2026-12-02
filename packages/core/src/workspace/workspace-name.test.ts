import { describe, expect, it } from "vitest";

import { validateWorkspaceName, workspaceNameSchema } from "./workspace-name";

describe("workspaceNameSchema", () => {
	it.each(["my-app", "my_app", "example.com", "123numeric"])(
		"accepts %s",
		(name) => {
			expect(workspaceNameSchema.safeParse(name).success).toBe(true);
		},
	);

	it.each([
		"",
		" ",
		".",
		"..",
		"my/app",
		"my\\app",
		"CON",
		"con",
		"con.txt",
		"http",
		"MyApp",
		"foo bar",
		"foo:bar",
		"foo*bar",
		"_private",
		".private",
		"foo.",
		"a".repeat(215),
	])("rejects %s", (name) => {
		expect(workspaceNameSchema.safeParse(name).success).toBe(false);
	});

	it("returns stable Firewake messages instead of dependency messages", () => {
		expect(validateWorkspaceName("MyApp")).toEqual({
			success: false,
			issues: [{ message: "Workspace name must be lowercase." }],
		});
	});
});
