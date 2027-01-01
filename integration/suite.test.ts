/**
 * Integration tests against a real decree server (docker-compose fixture).
 *
 * Gated on DECREE_INTEGRATION=1. Covers: snapshot, writes of every field type,
 * watch, reconnect, set with checksum, and set with abort.
 *
 * Run: DECREE_INTEGRATION=1 npm run test:integration
 */

import { credentials, Metadata } from "@grpc/grpc-js";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ConfigClient } from "../src/client.js";
import { durationValue, integerValue, jsonValue, urlValue } from "../src/convert.js";
import { CancelledError, ChecksumMismatchError, InvalidArgumentError } from "../src/errors.js";
import { ConfigServiceClient } from "../src/generated/centralconfig/v1/config_service.js";

const tenantId = inject("tenantId");
const serverAddr = inject("serverAddr");

let client: ConfigClient;
let rawConfig: InstanceType<typeof ConfigServiceClient>;

const meta = new Metadata();
meta.set("x-subject", "integration-test");
meta.set("x-role", "superadmin");

beforeAll(() => {
	client = new ConfigClient(serverAddr, {
		insecure: true,
		subject: "integration-test",
		role: "superadmin",
		retry: false,
	});
	rawConfig = new ConfigServiceClient(serverAddr, credentials.createInsecure());
});

afterAll(() => {
	client.close();
	rawConfig.close();
});

// ---------------------------------------------------------------------------
// Snapshot — getAll() round-trip
// ---------------------------------------------------------------------------

describe("snapshot", () => {
	it("getAll() returns all values set during setup", async () => {
		const all = await client.getAll(tenantId);

		expect(all["app.fee"]).toBe("0.5%");
		expect(all["app.count"]).toBe("42");
		expect(all["app.enabled"]).toBe("true");
	});

	it("get() decodes individual typed values", async () => {
		const fee = await client.get(tenantId, "app.fee", String);
		const count = await client.get(tenantId, "app.count", Number);
		const enabled = await client.get(tenantId, "app.enabled", Boolean);

		expect(fee).toBe("0.5%");
		expect(count).toBe(42);
		expect(enabled).toBe(true);
	});
});

// ---------------------------------------------------------------------------
// Writes — the server accepts only the exact variant of each field type
// ---------------------------------------------------------------------------

describe("writes of every field type", () => {
	const time = new Date("2026-01-02T03:04:05Z");

	it.each([
		["types.integer", "7", () => client.setInteger(tenantId, "types.integer", 7)],
		["types.number", "0.25", () => client.setNumber(tenantId, "types.number", 0.25)],
		["types.string", "text", () => client.set(tenantId, "types.string", "text")],
		["types.bool", "true", () => client.setBool(tenantId, "types.bool", true)],
		["types.time", time.toISOString(), () => client.setTime(tenantId, "types.time", time)],
		["types.duration", "90m", () => client.setDuration(tenantId, "types.duration", "1h30m")],
		[
			"types.url",
			"https://example.com/a",
			() => client.setUrl(tenantId, "types.url", "https://example.com/a"),
		],
		["types.json", '{"a":[1,2]}', () => client.setJson(tenantId, "types.json", { a: [1, 2] })],
	])("%s is written by its setter and read back", async (path, expected, write) => {
		await write();
		expect(await client.get(tenantId, path)).toBe(expected);
	});

	it("setMany() writes all types in one request", async () => {
		await client.setMany(tenantId, {
			"types.integer": integerValue(-8),
			"types.number": 1.5,
			"types.string": "other",
			"types.bool": false,
			"types.time": time,
			"types.duration": durationValue("500ms"),
			"types.url": urlValue("https://example.com/b"),
			"types.json": jsonValue([1]),
		});

		expect(await client.getAll(tenantId)).toMatchObject({
			"types.integer": "-8",
			"types.number": "1.5",
			"types.string": "other",
			"types.bool": "false",
			"types.time": time.toISOString(),
			"types.duration": "0.5s",
			"types.url": "https://example.com/b",
			"types.json": "[1]",
		});
	});

	it("rejects a number for an integer field", async () => {
		await expect(client.setNumber(tenantId, "types.integer", 7)).rejects.toThrow(
			InvalidArgumentError,
		);
	});
});

// ---------------------------------------------------------------------------
// Watch — ConfigWatcher snapshot + live Subscribe change
// ---------------------------------------------------------------------------

describe("watch", () => {
	it("loads initial snapshot and receives a Subscribe change", async () => {
		await client.set(tenantId, "app.fee", "1.0%");

		const watcher = client.watch(tenantId);
		const fee = watcher.field("app.fee", String, { default: "" });
		await watcher.start();

		expect(fee.value).toBe("1.0%");

		const changeArrived = new Promise<void>((resolve) => {
			fee.on("change", () => resolve());
		});

		await client.set(tenantId, "app.fee", "2.0%");
		await changeArrived;

		expect(fee.value).toBe("2.0%");

		await watcher.stop();

		// Reset for other tests.
		await client.set(tenantId, "app.fee", "0.5%");
	});
});

// ---------------------------------------------------------------------------
// Reconnect — stop and restart picks up changes made while stopped
// ---------------------------------------------------------------------------

describe("reconnect", () => {
	it("a restarted watcher loads the latest snapshot after changes", async () => {
		const watcher1 = client.watch(tenantId);
		const fee1 = watcher1.field("app.fee", String, { default: "" });
		await watcher1.start();
		expect(fee1.value).toBe("0.5%");
		await watcher1.stop();

		await client.set(tenantId, "app.fee", "3.0%");

		const watcher2 = client.watch(tenantId);
		const fee2 = watcher2.field("app.fee", String, { default: "" });
		await watcher2.start();

		expect(fee2.value).toBe("3.0%");

		await watcher2.stop();

		// Reset for other tests.
		await client.set(tenantId, "app.fee", "0.5%");
	});
});

// ---------------------------------------------------------------------------
// Set with checksum — optimistic concurrency control
// ---------------------------------------------------------------------------

describe("set with checksum", () => {
	it("set with correct checksum succeeds; stale checksum fails with ChecksumMismatchError", async () => {
		const fieldResp = await new Promise<{ value?: { checksum: string } }>((resolve, reject) => {
			rawConfig.getField(
				{ tenantId, fieldPath: "app.fee", includeDescription: false },
				meta,
				(err, res) => {
					if (err) reject(err);
					else resolve(res as { value?: { checksum: string } });
				},
			);
		});

		const checksum = fieldResp.value?.checksum;
		if (!checksum) throw new Error("getField returned no checksum");

		// Correct checksum → should succeed.
		await expect(
			client.set(tenantId, "app.fee", "0.6%", { expectedChecksum: checksum }),
		).resolves.toBeUndefined();

		// The checksum is now stale → should fail.
		await expect(
			client.set(tenantId, "app.fee", "0.7%", { expectedChecksum: checksum }),
		).rejects.toThrow(ChecksumMismatchError);

		// Reset for other tests.
		await client.set(tenantId, "app.fee", "0.5%");
	});
});

// ---------------------------------------------------------------------------
// Set with abort — AbortController cancels in-flight RPC
// ---------------------------------------------------------------------------

describe("set with abort", () => {
	it("AbortController aborts a set(); if cancelled, error is CancelledError", async () => {
		const ac = new AbortController();

		const setPromise = client.set(tenantId, "app.fee", "abort-test", {
			signal: ac.signal,
		});

		// Abort on the next microtask tick — races with the gRPC call.
		// If abort fires before completion, expect CancelledError.
		// If set completes first, the promise resolves and we just clean up.
		queueMicrotask(() => ac.abort());

		await setPromise.then(
			async () => {
				// Set completed before abort — verify value was written.
				const v = await client.get(tenantId, "app.fee", String);
				expect(v).toBe("abort-test");
			},
			(err: unknown) => {
				expect(err).toBeInstanceOf(CancelledError);
			},
		);

		// Best-effort reset; the server may reject it if an aborted transaction
		// left a stale version counter (server-side duplicate key constraint).
		await client.set(tenantId, "app.fee", "0.5%").catch(() => {});
	});
});
