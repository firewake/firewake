import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createGzip } from "node:zlib";
import tar from "tar-stream";

function createTarGz(packageJson, extraFiles = {}) {
	return new Promise((resolve, reject) => {
		const pack = tar.pack();
		const gzip = createGzip();
		const chunks = [];

		gzip.on("data", (chunk) => chunks.push(chunk));
		gzip.once("error", reject);
		gzip.once("end", () => resolve(Buffer.concat(chunks)));
		pack.once("error", reject);

		pack.pipe(gzip);
		pack.entry(
			{ name: "package/package.json" },
			`${JSON.stringify(packageJson, null, 2)}\n`,
		);
		for (const [relativePath, content] of Object.entries(extraFiles)) {
			const normalized = relativePath.replace(/^\/+/, "");
			pack.entry({ name: `package/${normalized}` }, content);
		}
		pack.finalize();
	});
}

export async function startMockRegistry() {
	/** @type {Map<string, Map<string, { manifest: Record<string, unknown>, tarball: Buffer, shasum: string, integrity: string }>>} */
	const packages = new Map();
	let baseUrl = "";

	const server = createServer((req, res) => {
		const url = new URL(req.url ?? "/", baseUrl || "http://127.0.0.1");
		const pathname = url.pathname;

		if (pathname.startsWith("/-/tarballs/")) {
			const encoded = pathname.slice("/-/tarballs/".length);
			const lastSlash = encoded.lastIndexOf("/");
			const pkgName = decodeURIComponent(encoded.slice(0, lastSlash));
			const version = encoded.slice(lastSlash + 1).replace(/\.tgz$/, "");
			const entry = packages.get(pkgName)?.get(version);
			if (!entry) {
				res.writeHead(404);
				res.end("Not Found");
				return;
			}
			res.writeHead(200, { "content-type": "application/gzip" });
			res.end(entry.tarball);
			return;
		}

		const pkgName = decodeURIComponent(pathname.slice(1));
		const versionsMap = packages.get(pkgName);
		if (!versionsMap || versionsMap.size === 0) {
			res.writeHead(404, { "content-type": "application/json" });
			res.end(JSON.stringify({ error: "Not found" }));
			return;
		}

		const versions = {};
		let latestVersion = "";
		for (const [version, entry] of versionsMap.entries()) {
			latestVersion = version;
			versions[version] = {
				...entry.manifest,
				dist: {
					shasum: entry.shasum,
					integrity: entry.integrity,
					tarball: `${baseUrl}/-/tarballs/${encodeURIComponent(pkgName)}/${version}.tgz`,
				},
			};
		}

		res.writeHead(200, { "content-type": "application/json" });
		res.end(
			JSON.stringify({
				name: pkgName,
				"dist-tags": { latest: latestVersion },
				versions,
			}),
		);
	});

	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port = typeof address === "object" && address ? address.port : 0;
	baseUrl = `http://127.0.0.1:${port}`;

	return {
		url: baseUrl,
		async publish(manifest, extraFiles) {
			const name = String(manifest.name);
			const version = String(manifest.version);
			const tarball = await createTarGz(manifest, extraFiles);
			const shasum = createHash("sha1").update(tarball).digest("hex");
			const integrity = `sha512-${createHash("sha512").update(tarball).digest("base64")}`;

			let versionsMap = packages.get(name);
			if (!versionsMap) {
				versionsMap = new Map();
				packages.set(name, versionsMap);
			}
			versionsMap.set(version, { manifest, tarball, shasum, integrity });
		},
		close() {
			return new Promise((resolve) => server.close(() => resolve()));
		},
	};
}
