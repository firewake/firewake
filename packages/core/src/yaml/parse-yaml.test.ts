import { describe, expect, it } from "vitest";
import { z } from "zod";

import { parseYaml } from "./parse-yaml";

const schema = z.strictObject({ name: z.string(), count: z.number() });

describe("parseYaml", () => {
	it("parses and validates valid YAML", () => {
		expect(parseYaml("name: example\ncount: 5", schema)).toEqual({
			success: true,
			data: { name: "example", count: 5 },
		});
	});

	it.each([
		["invalid syntax", "name: [unclosed"],
		["duplicate keys", "name: first\nname: second"],
	])("reports %s as INVALID_YAML", (_description, source) => {
		expect(parseYaml(source, schema)).toMatchObject({
			success: false,
			issues: [{ code: "INVALID_YAML" }],
		});
	});

	it("reports schema violations with the offending field", () => {
		expect(parseYaml("name: example\ncount: invalid", schema)).toMatchObject({
			success: false,
			issues: [
				{ code: "INVALID_SCHEMA", message: expect.stringContaining("count") },
			],
		});
	});
});
