import { describe, expect, it } from "vitest";
import {
	convertValue,
	durationValue,
	integerValue,
	jsonValue,
	typedValueToString,
	urlValue,
	valueToTyped,
} from "../src/convert.js";
import { InvalidArgumentError, TypeMismatchError } from "../src/errors.js";
import type { TypedValue } from "../src/generated/centralconfig/v1/types.js";

describe("convertValue", () => {
	describe("String converter", () => {
		it("returns the raw string", () => {
			expect(convertValue("hello", String)).toBe("hello");
		});

		it("returns empty string", () => {
			expect(convertValue("", String)).toBe("");
		});
	});

	describe("Number converter", () => {
		it("converts integer strings", () => {
			expect(convertValue("42", Number)).toBe(42);
		});

		it("converts negative numbers", () => {
			expect(convertValue("-7", Number)).toBe(-7);
		});

		it("converts float strings", () => {
			expect(convertValue("3.14", Number)).toBe(3.14);
		});

		it("converts zero", () => {
			expect(convertValue("0", Number)).toBe(0);
		});

		it("throws TypeMismatchError for non-numeric strings", () => {
			expect(() => convertValue("abc", Number)).toThrow(TypeMismatchError);
		});

		it("throws TypeMismatchError for empty string", () => {
			expect(() => convertValue("", Number)).toThrow(TypeMismatchError);
		});

		it("accepts Number.MAX_SAFE_INTEGER", () => {
			expect(convertValue(String(Number.MAX_SAFE_INTEGER), Number)).toBe(Number.MAX_SAFE_INTEGER);
		});

		it("accepts Number.MIN_SAFE_INTEGER", () => {
			expect(convertValue(String(Number.MIN_SAFE_INTEGER), Number)).toBe(Number.MIN_SAFE_INTEGER);
		});

		it("throws TypeMismatchError for integer above MAX_SAFE_INTEGER", () => {
			expect(() => convertValue(String(Number.MAX_SAFE_INTEGER + 1), Number)).toThrow(
				TypeMismatchError,
			);
		});

		it("throws TypeMismatchError for integer below MIN_SAFE_INTEGER", () => {
			expect(() => convertValue(String(Number.MIN_SAFE_INTEGER - 1), Number)).toThrow(
				TypeMismatchError,
			);
		});

		it("does not throw for large float (non-integer) above MAX_SAFE_INTEGER", () => {
			expect(convertValue("1e20", Number)).toBe(1e20);
		});
	});

	describe("Boolean converter", () => {
		it("converts 'true' to true", () => {
			expect(convertValue("true", Boolean)).toBe(true);
		});

		it("converts 'TRUE' to true (case insensitive)", () => {
			expect(convertValue("TRUE", Boolean)).toBe(true);
		});

		it("converts '1' to true", () => {
			expect(convertValue("1", Boolean)).toBe(true);
		});

		it("converts 'false' to false", () => {
			expect(convertValue("false", Boolean)).toBe(false);
		});

		it("converts 'FALSE' to false (case insensitive)", () => {
			expect(convertValue("FALSE", Boolean)).toBe(false);
		});

		it("converts '0' to false", () => {
			expect(convertValue("0", Boolean)).toBe(false);
		});

		it("throws TypeMismatchError for invalid boolean strings", () => {
			expect(() => convertValue("yes", Boolean)).toThrow(TypeMismatchError);
		});
	});

	it("throws TypeMismatchError for unsupported converter type (runtime guard)", () => {
		// Line 74 is a runtime guard — TypeScript types prevent reaching it normally.
		// Bypass via cast to exercise the branch.
		expect(() => convertValue("value", Date as unknown as Converter)).toThrow(TypeMismatchError);
		expect(() => convertValue("value", Date as unknown as Converter)).toThrow(
			"unsupported converter type",
		);
	});
});

describe("typedValueToString", () => {
	it("returns empty string for undefined", () => {
		expect(typedValueToString(undefined)).toBe("");
	});

	it("converts integerValue", () => {
		const tv: TypedValue = { integerValue: 42 };
		expect(typedValueToString(tv)).toBe("42");
	});

	it("converts numberValue", () => {
		const tv: TypedValue = { numberValue: 3.14 };
		expect(typedValueToString(tv)).toBe("3.14");
	});

	it("converts stringValue", () => {
		const tv: TypedValue = { stringValue: "hello" };
		expect(typedValueToString(tv)).toBe("hello");
	});

	it("converts boolValue true", () => {
		const tv: TypedValue = { boolValue: true };
		expect(typedValueToString(tv)).toBe("true");
	});

	it("converts boolValue false", () => {
		const tv: TypedValue = { boolValue: false };
		expect(typedValueToString(tv)).toBe("false");
	});

	it("converts timeValue", () => {
		const tv: TypedValue = { timeValue: new Date("2025-01-15T09:30:00Z") };
		expect(typedValueToString(tv)).toBe("2025-01-15T09:30:00.000Z");
	});

	it("converts durationValue in hours", () => {
		const tv: TypedValue = { durationValue: { seconds: 7200, nanos: 0 } };
		expect(typedValueToString(tv)).toBe("2h");
	});

	it("converts durationValue in minutes", () => {
		const tv: TypedValue = { durationValue: { seconds: 1800, nanos: 0 } };
		expect(typedValueToString(tv)).toBe("30m");
	});

	it("converts durationValue in seconds", () => {
		const tv: TypedValue = { durationValue: { seconds: 45, nanos: 0 } };
		expect(typedValueToString(tv)).toBe("45s");
	});

	it("converts zero duration", () => {
		const tv: TypedValue = { durationValue: { seconds: 0, nanos: 0 } };
		expect(typedValueToString(tv)).toBe("0s");
	});

	it("converts durationValue with nanos", () => {
		const tv: TypedValue = { durationValue: { seconds: 1, nanos: 500_000_000 } };
		expect(typedValueToString(tv)).toBe("1.5s");
	});

	it("converts urlValue", () => {
		const tv: TypedValue = { urlValue: "https://example.com" };
		expect(typedValueToString(tv)).toBe("https://example.com");
	});

	it("converts jsonValue", () => {
		const tv: TypedValue = { jsonValue: '{"key":"value"}' };
		expect(typedValueToString(tv)).toBe('{"key":"value"}');
	});

	it("returns empty string for empty TypedValue", () => {
		const tv: TypedValue = {};
		expect(typedValueToString(tv)).toBe("");
	});
});

describe("valueToTyped", () => {
	it("wraps string as stringValue", () => {
		expect(valueToTyped("hello")).toEqual({ stringValue: "hello" });
	});

	it("wraps number as numberValue", () => {
		expect(valueToTyped(3.14)).toEqual({ numberValue: 3.14 });
	});

	it("wraps integer as numberValue", () => {
		expect(valueToTyped(42)).toEqual({ numberValue: 42 });
	});

	it("wraps true as boolValue", () => {
		expect(valueToTyped(true)).toEqual({ boolValue: true });
	});

	it("wraps false as boolValue", () => {
		expect(valueToTyped(false)).toEqual({ boolValue: false });
	});

	it("wraps Date as timeValue", () => {
		const d = new Date("2024-01-15T00:00:00Z");
		expect(valueToTyped(d)).toEqual({ timeValue: d });
	});

	it("returns a TypedValue as is", () => {
		const tv = { urlValue: "https://example.com" };
		expect(valueToTyped(tv)).toBe(tv);
	});
});

describe("integerValue", () => {
	it.each([0, 42, -1, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER])("wraps %d", (n) => {
		expect(integerValue(n)).toEqual({ integerValue: n });
	});

	it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])("rejects %d", (n) => {
		expect(() => integerValue(n)).toThrow(InvalidArgumentError);
	});
});

describe("durationValue", () => {
	it.each([
		["24h", 86_400, 0],
		["1h30m", 5_400, 0],
		["300s", 300, 0],
		["500ms", 0, 500_000_000],
		["1.5s", 1, 500_000_000],
		["1.s", 1, 0],
		[".5h", 1_800, 0],
		["250us", 0, 250_000],
		["250\u00b5s", 0, 250_000],
		["250\u03bcs", 0, 250_000],
		["7ns", 0, 7],
		["0.3ns", 0, 0],
		["1h1m1.000000001s", 3_661, 1],
		["-1.5s", -1, -500_000_000],
		["+2m", 120, 0],
		["0", 0, 0],
		["0s", 0, 0],
		["9223372036.854775807s", 9_223_372_036, 854_775_807],
	])("parses %s", (input, seconds, nanos) => {
		const parsed = durationValue(input).durationValue;
		// "+ 0" turns -0 into 0, which toEqual treats as different.
		expect({ seconds: (parsed?.seconds ?? 0) + 0, nanos: (parsed?.nanos ?? 0) + 0 }).toEqual({
			seconds,
			nanos,
		});
	});

	it.each([
		"",
		"-",
		"10",
		"h",
		".s",
		"1d",
		"1h ",
		" 1h",
		"1h30",
		"--1s",
		"1..5s",
		"1e3s",
		"forever",
	])("rejects %j", (input) => {
		expect(() => durationValue(input)).toThrow(InvalidArgumentError);
	});

	it("rejects a duration that does not fit the server's range", () => {
		expect(() => durationValue("9223372036.854775808s")).toThrow(/out of range/);
	});

	it("rejects very long input quickly", () => {
		const start = performance.now();
		for (const input of ["9".repeat(1_000_000), `1.${"9".repeat(1_000_000)}s`]) {
			expect(() => durationValue(input)).toThrow(InvalidArgumentError);
		}
		expect(performance.now() - start).toBeLessThan(1_000);
	});

	it("accepts the strings that reads return", () => {
		for (const s of ["24h", "90m", "45s", "1.5s", "0s"]) {
			expect(typedValueToString(durationValue(s))).toBe(s);
		}
	});
});

describe("urlValue", () => {
	it("wraps a string and a URL", () => {
		expect(urlValue("https://example.com/a")).toEqual({ urlValue: "https://example.com/a" });
		expect(urlValue(new URL("https://example.com/a"))).toEqual({
			urlValue: "https://example.com/a",
		});
	});
});

describe("jsonValue", () => {
	it("encodes objects and arrays", () => {
		expect(jsonValue({ a: [1, true] })).toEqual({ jsonValue: '{"a":[1,true]}' });
		expect(jsonValue([1, 2])).toEqual({ jsonValue: "[1,2]" });
	});

	it.each(['{"a":1}', 5, null, undefined])("rejects %j", (value) => {
		expect(() => jsonValue(value as unknown as object)).toThrow(InvalidArgumentError);
	});
});
