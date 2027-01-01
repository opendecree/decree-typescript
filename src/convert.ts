/**
 * Type conversion between proto TypedValue and native TypeScript types.
 *
 * The server stores all values internally as strings. The SDK converts
 * between the proto TypedValue representation and native types at the boundary.
 */

import { InvalidArgumentError, TypeMismatchError } from "./errors.js";
import type { TypedValue } from "./generated/centralconfig/v1/types.js";

/** Runtime converter type — pass String, Number, or Boolean to get(). */
export type Converter = typeof String | typeof Number | typeof Boolean;

/**
 * Value types accepted by setMany().
 *
 * The server requires the exact proto variant of the field's schema type and
 * does not convert between them. Integer, duration, url, and json fields have
 * no native type of their own here, so wrap their values with integerValue(),
 * durationValue(), urlValue(), or jsonValue().
 */
export type SetValue = string | number | boolean | Date | TypedValue;

/**
 * Convert a value to a proto TypedValue for writing.
 *
 * Strings become stringValue, numbers numberValue, booleans boolValue, and
 * Dates timeValue. A TypedValue is returned as is.
 */
export function valueToTyped(value: SetValue): TypedValue {
	if (typeof value === "boolean") {
		return { boolValue: value };
	}
	if (typeof value === "number") {
		return { numberValue: value };
	}
	if (typeof value === "string") {
		return { stringValue: value };
	}
	if (value instanceof Date) {
		return { timeValue: value };
	}
	return value;
}

/**
 * Wrap a number for an integer field.
 *
 * @throws InvalidArgumentError if the value is not an integer, or is outside
 * the range that a JavaScript number can hold exactly.
 */
export function integerValue(value: number): TypedValue {
	if (!Number.isSafeInteger(value)) {
		throw new InvalidArgumentError(`${value} is not a safe integer`);
	}
	return { integerValue: value };
}

/**
 * Wrap a duration string for a duration field.
 *
 * @param value - Go-style duration, e.g. "24h", "1h30m", "1.5s", "500ms".
 * @throws InvalidArgumentError if the string is not a valid duration.
 */
export function durationValue(value: string): TypedValue {
	return { durationValue: parseDuration(value) };
}

/** Wrap an absolute URL for a url field. */
export function urlValue(value: string | URL): TypedValue {
	return { urlValue: String(value) };
}

/**
 * Wrap an object or array for a json field. The value is encoded with
 * JSON.stringify, so do not encode it first.
 *
 * @throws InvalidArgumentError if the value is not an object or an array.
 */
export function jsonValue(value: object): TypedValue {
	// Reject strings at runtime too: an already encoded document would be
	// stored as one JSON string.
	if (typeof value !== "object" || value === null) {
		throw new InvalidArgumentError("a json value must be an object or an array");
	}
	return { jsonValue: JSON.stringify(value) };
}

const NANOS_PER_SECOND = 1_000_000_000n;

const NANOS_PER_UNIT: Readonly<Record<string, bigint>> = {
	ns: 1n,
	us: 1_000n,
	"\u00b5s": 1_000n, // micro sign
	"\u03bcs": 1_000n, // Greek letter mu
	ms: 1_000_000n,
	s: NANOS_PER_SECOND,
	m: 60n * NANOS_PER_SECOND,
	h: 3600n * NANOS_PER_SECOND,
};

/** The digit limits keep parsing fast. 19 digits hold every duration in range. */
const DURATION_PART = /(\d{0,19})(?:\.(\d{0,30}))?(ns|us|\u00b5s|\u03bcs|ms|s|m|h)/y;

/** The server holds durations as signed 64-bit nanoseconds. */
const MAX_DURATION_NANOS = 2n ** 63n - 1n;

/** Parse a Go-style duration string, with the syntax of Go's time.ParseDuration. */
function parseDuration(value: string): { seconds: number; nanos: number } {
	const invalid = () =>
		new InvalidArgumentError(
			`invalid duration ${JSON.stringify(value)}: use a form like "1h30m" or "500ms"`,
		);

	const sign = /^[+-]/.exec(value)?.[0] ?? "";
	const body = value.slice(sign.length);
	if (body === "0") {
		return { seconds: 0, nanos: 0 };
	}
	if (body === "") {
		throw invalid();
	}

	let total = 0n;
	let pos = 0;
	while (pos < body.length) {
		DURATION_PART.lastIndex = pos;
		const match = DURATION_PART.exec(body);
		const unit = NANOS_PER_UNIT[match?.[3] ?? ""];
		if (match === null || unit === undefined || !(match[1] || match[2])) {
			throw invalid();
		}
		const fraction = match[2] ?? "";
		total += BigInt(match[1] || "0") * unit;
		total += (BigInt(fraction || "0") * unit) / 10n ** BigInt(fraction.length);
		pos = DURATION_PART.lastIndex;
	}
	if (total > MAX_DURATION_NANOS) {
		throw new InvalidArgumentError(`duration ${JSON.stringify(value)} is out of range`);
	}

	if (sign === "-") {
		total = -total;
	}
	// BigInt division truncates toward zero, so both parts have the same sign.
	return {
		seconds: Number(total / NANOS_PER_SECOND),
		nanos: Number(total % NANOS_PER_SECOND),
	};
}

/**
 * Convert a raw string value to the target type.
 *
 * @param raw - The raw string value from the server.
 * @param type - The target type constructor (String, Number, Boolean).
 * @returns The converted value.
 * @throws TypeMismatchError if the value cannot be converted.
 */
export function convertValue(raw: string, type: Converter): unknown {
	if (type === String) {
		return raw;
	}
	if (type === Number) {
		if (raw.trim() === "") {
			throw new TypeMismatchError(`cannot convert ${JSON.stringify(raw)} to number`);
		}
		const n = globalThis.Number(raw);
		if (globalThis.Number.isNaN(n)) {
			throw new TypeMismatchError(`cannot convert ${JSON.stringify(raw)} to number`);
		}
		// Integer strings that exceed safe integer range lose precision silently — reject them.
		if (/^-?\d+$/.test(raw.trim()) && !globalThis.Number.isSafeInteger(n)) {
			throw new TypeMismatchError(
				`integer ${JSON.stringify(raw)} exceeds safe integer range; use BigInt`,
			);
		}
		return n;
	}
	if (type === Boolean) {
		const lower = raw.toLowerCase();
		if (lower === "true" || lower === "1") {
			return true;
		}
		if (lower === "false" || lower === "0") {
			return false;
		}
		throw new TypeMismatchError(`cannot convert ${JSON.stringify(raw)} to boolean`);
	}
	throw new TypeMismatchError("unsupported converter type");
}

/**
 * Extract the string representation from a proto TypedValue.
 *
 * The TypedValue oneof has 8 variants (integerValue, numberValue,
 * stringValue, boolValue, timeValue, durationValue, urlValue, jsonValue).
 * Each is converted to its canonical string form.
 *
 * @returns The string representation, or empty string for null/empty values.
 */
export function typedValueToString(tv: TypedValue | undefined): string {
	if (tv === undefined) {
		return "";
	}
	if (tv.integerValue !== undefined) {
		return String(tv.integerValue);
	}
	if (tv.numberValue !== undefined) {
		return String(tv.numberValue);
	}
	if (tv.stringValue !== undefined) {
		return tv.stringValue;
	}
	if (tv.boolValue !== undefined) {
		return tv.boolValue ? "true" : "false";
	}
	if (tv.timeValue !== undefined) {
		// timeValue is a Date from ts-proto
		return tv.timeValue.toISOString();
	}
	if (tv.durationValue !== undefined) {
		// durationValue has seconds and nanos
		const dur = tv.durationValue;
		const seconds = Number(dur.seconds ?? 0);
		const nanos = dur.nanos ?? 0;
		const totalNs = seconds * 1_000_000_000 + nanos;
		if (totalNs === 0) {
			return "0s";
		}
		const totalS = Math.floor(totalNs / 1_000_000_000);
		const remainderNs = totalNs % 1_000_000_000;
		if (remainderNs === 0) {
			if (totalS >= 3600 && totalS % 3600 === 0) {
				return `${totalS / 3600}h`;
			}
			if (totalS >= 60 && totalS % 60 === 0) {
				return `${totalS / 60}m`;
			}
			return `${totalS}s`;
		}
		return `${totalNs / 1_000_000_000}s`;
	}
	if (tv.urlValue !== undefined) {
		return tv.urlValue;
	}
	if (tv.jsonValue !== undefined) {
		return tv.jsonValue;
	}
	return "";
}
