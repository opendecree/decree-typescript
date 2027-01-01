/**
 * Public data types returned by the OpenDecree SDK.
 *
 * All types are interfaces with readonly properties -- plain objects, zero runtime cost.
 */

import type { status as GrpcStatus } from "@grpc/grpc-js";

/** A single configuration value. */
export interface ConfigValue {
	readonly fieldPath: string;
	readonly value: string;
	readonly checksum: string;
	readonly description: string;
}

/** A configuration change event from a subscription. */
export interface Change {
	readonly fieldPath: string;
	readonly oldValue: string | null;
	readonly newValue: string | null;
	readonly version: number;
	/** Who made the change. Empty if the watcher found the change when it reconnected. */
	readonly changedBy: string;
}

/** Server info from the ServerService (version, commit, enabled features). */
export interface ServerInfo {
	readonly version: string;
	readonly commit: string;
	readonly features: { readonly [key: string]: boolean };
}

/**
 * @deprecated Use ServerInfo instead.
 */
export type ServerVersion = ServerInfo;

/** Configuration for retry behavior. */
export interface RetryConfig {
	/** Maximum number of attempts (including the first). Default: 3. */
	readonly maxAttempts?: number;
	/** Initial backoff duration in milliseconds. Default: 100. */
	readonly initialBackoff?: number;
	/** Maximum backoff duration in milliseconds. Default: 5000. */
	readonly maxBackoff?: number;
	/** Backoff multiplier between attempts. Default: 2. */
	readonly multiplier?: number;
	/** gRPC status codes that trigger a retry. Overrides the read/write split defaults. */
	readonly retryableCodes?: (typeof GrpcStatus)[keyof typeof GrpcStatus][];
}

/** TLS/mTLS credential material for a ConfigClient. */
export interface TlsOptions {
	/** PEM-encoded root CA certificate(s). Overrides the system certificate store. */
	readonly rootCerts?: Buffer;
	/** PEM-encoded client private key for mTLS. Required when certChain is set. */
	readonly privateKey?: Buffer;
	/** PEM-encoded client certificate chain for mTLS. Required when privateKey is set. */
	readonly certChain?: Buffer;
}

/** Options for configuring a ConfigClient. */
export interface ClientOptions {
	/** Identity for x-subject metadata header. */
	readonly subject?: string;
	/** Role for x-role metadata header. Default: "superadmin". */
	readonly role?: string;
	/** Default tenant for x-tenant-id metadata header. */
	readonly tenantId?: string;
	/** Bearer token. When set, metadata headers are not sent. */
	readonly token?: string;
	/** Use plaintext (no TLS). Default: false. Set to true only for local/dev servers without TLS. */
	readonly insecure?: boolean;
	/** TLS credential overrides: custom CA, or client cert/key for mTLS. Ignored when insecure is true. */
	readonly tls?: TlsOptions;
	/** Default per-RPC timeout in milliseconds. Default: 10000. */
	readonly timeout?: number;
	/** Retry configuration. Set to false to disable retry. Default: RetryConfig defaults. */
	readonly retry?: RetryConfig | false;
}
