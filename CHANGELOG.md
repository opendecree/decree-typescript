# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- The watcher no longer misses a change that is made while it starts, between loading the current values and opening the stream.
- `addField()` no longer stops the watcher when it is called after `start()`.
- When the watcher reconnects, fields that changed in the meantime now emit a `'change'` event. Before, only their value was updated.

## [0.4.0-alpha.2] - 2027-01-01

### Changed

- Proto stubs regenerated for decree v0.12.0-alpha.6

### Added

- `setInteger()`, `setUrl()`, and `setJson()` on `ConfigClient`
- `integerValue()`, `durationValue()`, `urlValue()`, and `jsonValue()` to write integer, duration, URL, and JSON fields with `setMany()`

### Fixed

- Integer, duration, URL, and JSON fields can now be written. The server requires the exact type of the field, and the SDK sent strings and numbers only. `setDuration()` still takes a string such as `"1h30m"`, and now rejects an invalid one before it calls the server.
- Importing the SDK after a clean install no longer fails with `Cannot find package '@bufbuild/protobuf'`. The generated stubs need this package, and it is now declared as a dependency.

## [0.4.0-alpha.1] - 2026-06-21

This version fails on import unless `@bufbuild/protobuf` is installed. Use 0.4.0-alpha.2 instead.

### Added

- `tls` client option for a custom CA and mTLS
- `setNumber()`, `setBool()`, `setTime()`, and `setDuration()` (`setDuration()` works from 0.4.0-alpha.2); `setMany()` also accepts numbers, booleans, and dates
- `expectedChecksum` option on `set()` and `setNull()`, and `expectedChecksums` on `setMany()`, to prevent lost updates
- `timeout` and `signal` (`AbortSignal`) options per call
- `setToken()` to replace the JWT of a running client
- `addField()` on `ConfigWatcher` to add fields after `start()`
- `subscriptionError` event on `ConfigWatcher`
- `Symbol.asyncDispose` support on `ConfigClient` and `ConfigWatcher`
- `ResourceExhaustedError`, `DataLossError`, `OutOfRangeError`, `CancelledError`, `UnimplementedError`, and `DeadlineExceededError`; errors keep the original gRPC error as `cause` and support `toJSON()`
- Warning logged when `insecure: true` is set alongside a bearer token, since the token would be transmitted in cleartext

### Changed

- **Breaking:** `ClientOptions.insecure` now defaults to `false` (TLS). Previously defaulted to `true` (plaintext). Connections to TLS endpoints now work correctly out of the box; plaintext requires explicit `insecure: true`.
- **Breaking:** Node.js 22 or later is required
- Writes are retried only on `UNAVAILABLE` by default. Pass an `idempotencyKey` to also retry them on `DEADLINE_EXCEEDED`.
- Change queues of watched fields are limited to 1024 entries by default. When a queue is full, the oldest entry is dropped.
- Proto stubs regenerated for decree v0.12.0-alpha.3

### Fixed

- The watcher reloads all values when it reconnects, so changes made during the disconnect are no longer lost
- An unknown field type no longer stops the watcher
- Integers outside the safe range throw `TypeMismatchError` instead of losing precision
- A failed server info request is no longer cached, so the next call tries again
- `VERSION` now matches the package version

## [0.3.0-alpha.1] - 2026-04-27

### Changed

- Proto stubs regenerated for decree v0.10.0-alpha.1

## [0.2.0-alpha.1] - 2026-04-16

### Changed

- **Breaking:** Regenerated proto stubs for decree v0.8.0-alpha.1
- `VersionService` replaced by `ServerService` (`GetServerVersion` -> `GetServerInfo`)
- New `ServerInfo` type replaces `ServerVersion` (adds `features` map)
- New `serverInfo` property on `ConfigClient` (returns `ServerInfo` with version, commit, and features)
- `SUPPORTED_SERVER_VERSION` updated to `>=0.8.0,<1.0.0`

### Deprecated

- `ServerVersion` type alias (use `ServerInfo` instead)
- `serverVersion` property on `ConfigClient` (use `serverInfo` instead)

## [0.1.0] - 2026-04-12

### Added

- `ConfigClient` with promise-based API wrapping gRPC stubs
- Typed `get()` via function overloads with `Number`, `Boolean`, `String` converters
- Nullable gets returning `T | null` instead of throwing
- `set()`, `setMany()`, and `setNull()` for writing configuration
- `getAll()` for reading all tenant config as a record
- `ConfigWatcher` for live configuration subscriptions via server-streaming RPC
- `WatchedField<T>` with synchronous `.value` getter, EventEmitter `'change'` events, and `Symbol.asyncIterator`
- Auto-reconnect with exponential backoff on transient stream errors
- Error hierarchy mapping gRPC status codes to typed exceptions (`NotFoundError`, `PermissionDeniedError`, etc.)
- Exponential backoff retry with jitter for transient gRPC errors
- Auth metadata support (x-subject, x-role, x-tenant-id, Bearer token)
- Server version compatibility checking
- `Symbol.dispose` support on `ConfigClient` and `ConfigWatcher` (TypeScript 5.2+)

[0.4.0-alpha.2]: https://github.com/opendecree/decree-typescript/releases/tag/v0.4.0-alpha.2
[0.4.0-alpha.1]: https://github.com/opendecree/decree-typescript/releases/tag/v0.4.0-alpha.1
[0.3.0-alpha.1]: https://github.com/opendecree/decree-typescript/releases/tag/v0.3.0-alpha.1
[0.2.0-alpha.1]: https://github.com/opendecree/decree-typescript/releases/tag/v0.2.0-alpha.1
[0.1.0]: https://github.com/opendecree/decree-typescript/releases/tag/v0.1.0
