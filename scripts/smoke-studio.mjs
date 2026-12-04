import assert from "node:assert/strict";
import { execFileSync, fork, spawn } from "node:child_process";
import { once } from "node:events";
import {
	access,
	mkdir,
	mkdtemp,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const windows = process.platform === "win32";
const preload = `data:text/javascript,${encodeURIComponent(`
	process.on("message", (message) => {
		if (message === "stop") process.emit("SIGINT");
	});
	process.channel.unref();
`)}`;

function command(cli, cwd, args) {
	return execFileSync(process.execPath, [cli, ...args], {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		timeout: 15_000,
	});
}

async function availablePort() {
	const socket = createServer().listen(0, "127.0.0.1");
	await once(socket, "listening");
	const { port } = socket.address();
	await new Promise((done, reject) => {
		socket.close((error) => (error ? reject(error) : done()));
	});
	return port;
}

async function start(cleanup, cli, cwd, args) {
	const child = fork(cli, args, {
		cwd,
		execArgv: windows ? ["--import", preload] : [],
		stdio: ["ignore", "pipe", "pipe", "ipc"],
	});
	const result = once(child, "exit");
	cleanup.push(async () => {
		if (child.exitCode === null && child.signalCode === null) {
			child.kill();
			await result;
		}
	});
	let stderr = "";
	child.stderr.on("data", (chunk) => {
		stderr += chunk;
	});
	const lines = createInterface({ input: child.stdout });
	const url = await Promise.race([
		(async () => {
			for await (const line of lines) {
				if (line.startsWith("Firewake Studio: ")) {
					return line.slice("Firewake Studio: ".length);
				}
			}
		})(),
		result.then(() => undefined),
		delay(15_000, undefined, { ref: false }),
	]);
	assert.ok(url, `Studio did not start:\n${stderr}`);
	return {
		url,
		async stop() {
			// Windows cannot deliver SIGINT through ChildProcess.kill. Dispatch
			// the same event in the CLI there and assert graceful exit and port reuse.
			if (windows) child.send("stop");
			else child.kill("SIGINT");
			const exit = await Promise.race([
				result,
				delay(10_000, undefined, { ref: false }),
			]);
			assert.deepEqual(exit, [0, null], stderr);
		},
	};
}

async function cliEntry(directory) {
	if (process.argv[2] !== "--packed") {
		return resolve(process.argv[2] ?? "packages/cli/bin/run.js");
	}

	// biome-ignore lint/suspicious/noUndeclaredEnvVars: This script runs via pnpm, outside Turbo.
	const pnpm = process.env.npm_execpath;
	assert.ok(pnpm, "Use pnpm smoke:studio --packed to test tarballs.");
	const install = join(directory, "installed-cli");
	await mkdir(install);
	await writeFile(join(install, "package.json"), '{"private":true}\n');

	const packages = [
		["packages/core", "core.tgz"],
		["apps/studio", "studio.tgz"],
		["packages/cli", "cli.tgz"],
	];
	const isScript = /\.(?:c|m)?js$/i.test(pnpm);
	for (const [source, tarball] of packages) {
		execFileSync(
			isScript ? process.execPath : pnpm,
			[
				...(isScript ? [pnpm] : []),
				"--dir",
				source,
				"pack",
				"--out",
				join(install, tarball),
				"--silent",
			],
			{ stdio: "inherit", timeout: 30_000 },
		);
	}

	const args = [
		"--prefix",
		install,
		"install",
		"--no-audit",
		"--no-fund",
		"--no-update-notifier",
		"--ignore-scripts",
		...packages.map(([, tarball]) => join(install, tarball)),
	];
	// Use npm's JavaScript entry on Windows so arguments reach npm without
	// cmd.exe interpretation and with the same Node as the smoke test.
	const npm = windows
		? execFileSync("where.exe", ["npm.cmd"], { encoding: "utf8" })
				.trim()
				.split(/\r?\n/)[0]
		: undefined;
	const installer = spawn(
		npm ? process.execPath : "npm",
		npm
			? [join(dirname(npm), "node_modules/npm/bin/npm-cli.js"), ...args]
			: args,
		{
			cwd: tmpdir(),
			stdio: "inherit",
			timeout: 120_000,
		},
	);
	const [code] = await once(installer, "exit");
	assert.equal(code, 0, "Could not install the Firewake tarballs.");
	return join(install, "node_modules", "firewake", "bin", "run.js");
}

test("the Firewake CLI serves and edits a local workspace", {
	timeout: 240_000,
}, async (t) => {
	const directory = await mkdtemp(join(tmpdir(), "firewake studio smoke "));
	const cleanup = [
		() =>
			rm(directory, {
				force: true,
				recursive: true,
				maxRetries: 3,
				retryDelay: 100,
			}),
	];
	t.after(async () => {
		for (const dispose of cleanup.reverse()) await dispose();
	});
	const cli = await cliEntry(directory);
	assert.throws(
		() => command(cli, directory, ["studio", "--no-open"]),
		/FILE_NOT_FOUND/,
	);
	command(cli, directory, ["new", "mybakery"]);
	const workspace = join(directory, "mybakery");
	const childDirectory = join(workspace, "nested");
	await mkdir(childDirectory);
	assert.throws(
		() => command(cli, childDirectory, ["ui", "--no-open"]),
		/FILE_NOT_FOUND/,
	);
	await assert.rejects(access(join(workspace, "package.json")), {
		code: "ENOENT",
	});
	assert.match(command(cli, workspace, ["ui", "--help"]), /--no-open/);

	const config = join(workspace, "firewake", "firewake.yaml");
	const original =
		"\uFEFF# Keep this comment\r\nschemaVersion:    1\r\nname: mybakery # Keep this too";
	await writeFile(config, original);
	const port = await availablePort();
	const args = ["studio", "--port", String(port), "--no-open"];
	const studio = await start(cleanup, cli, workspace, args);
	assert.equal(studio.url, `http://127.0.0.1:${port}`);
	assert.throws(() => command(cli, workspace, args), /already in use/);
	const foreign = await fetch(studio.url, {
		method: "POST",
		headers: { Origin: "https://example.invalid" },
		signal: AbortSignal.timeout(5_000),
	});
	assert.equal(foreign.status, 403);
	await foreign.arrayBuffer();

	const browser = await chromium.launch();
	cleanup.push(() => browser.close());
	const page = await browser.newPage();
	const pageErrors = [];
	const externalRequests = [];
	const assets = new Set();
	page.on("pageerror", (error) => pageErrors.push(error.message));
	page.on("response", (response) => {
		if (response.ok() && response.url().startsWith(`${studio.url}/assets/`)) {
			assets.add(response.request().resourceType());
		}
	});
	await page.route("**/*", (route) => {
		if (new URL(route.request().url()).origin === studio.url)
			return route.continue();
		externalRequests.push(route.request().url());
		return route.abort();
	});
	await page.goto(studio.url);
	await page.getByText("Configuration is valid", { exact: false }).waitFor();
	assert.ok(assets.has("script"));
	assert.ok(assets.has("stylesheet"));
	const name = page.getByRole("textbox", { name: "Project name" });
	const save = page.getByRole("button", { name: "Save name" });
	assert.equal(await name.inputValue(), "mybakery");

	await name.fill("Invalid Name");
	await save.click();
	await page.getByRole("alert").waitFor();
	assert.match(await page.getByRole("alert").textContent(), /lowercase/);
	assert.equal(await readFile(config, "utf8"), original);

	await writeFile(config, original.replace("mybakery", "outside-edit"));
	await name.fill("stale-edit");
	await save.click();
	await page
		.getByText("The workspace file changed.", { exact: false })
		.waitFor();
	assert.match(await readFile(config, "utf8"), /outside-edit/);
	await page.getByRole("button", { name: "Reload configuration" }).click();
	await page.waitForFunction(
		() => document.querySelector("#project-name")?.value === "outside-edit",
	);

	await name.fill("new-bakery");
	await save.click();
	await page.getByText("Project name saved.").waitFor();
	assert.equal(
		await readFile(config, "utf8"),
		original.replace("mybakery", "new-bakery"),
	);
	await page.reload();
	assert.equal(await name.inputValue(), "new-bakery");
	assert.match(command(cli, workspace, ["validate"]), /"new-bakery" is valid/);
	assert.deepEqual(pageErrors, []);
	assert.deepEqual(externalRequests, []);

	const otherPort = await availablePort();
	const other = await start(cleanup, cli, workspace, [
		"studio",
		"--port",
		String(otherPort),
		"--no-open",
	]);
	const otherPage = await browser.newPage();
	await otherPage.goto(other.url);
	await Promise.all([
		name.fill("null"),
		otherPage.getByRole("textbox", { name: "Project name" }).fill("true"),
	]);
	await Promise.all([
		save.click(),
		otherPage.getByRole("button", { name: "Save name" }).click(),
	]);
	const results = await Promise.all(
		[page, otherPage].map((tab) =>
			tab.getByRole("status").or(tab.getByRole("alert")).textContent(),
		),
	);
	const winner = results.indexOf("Project name saved.");
	assert.notEqual(winner, -1, JSON.stringify(results));
	assert.match(results[1 - winner], /The workspace file changed/);
	const winnerName = ["null", "true"][winner];
	assert.equal(
		await readFile(config, "utf8"),
		original.replace("mybakery", `"${winnerName}"`),
	);
	assert.ok(
		command(cli, workspace, ["validate"]).includes(`"${winnerName}" is valid`),
	);
	await other.stop();
	await studio.stop();

	await writeFile(config, "schemaVersion: 1\nname: [");
	const alias = await start(cleanup, cli, workspace, ["ui", ...args.slice(1)]);
	assert.equal(alias.url, studio.url);
	await page.goto(alias.url);
	await page
		.getByRole("heading", { name: "Workspace validation failed" })
		.waitFor();
	await alias.stop();
});
