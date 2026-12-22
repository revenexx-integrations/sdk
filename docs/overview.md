# @revenexx/integrations-node-sdk

Shared TypeScript contract library for Revenexx integration nodes. Defines the interfaces every node must implement and ships helpers used by the node registry.

## Contents

- [Architecture](#architecture)
- [Types](#types)
- [Writing a Node](#writing-a-node)
- [Writing a Credential](#writing-a-credential)
- [Templates & Iteration](#templates--iteration)
- [Manifest Helpers](#manifest-helpers)
- [Publishing](#publishing)
- [Consuming the Package](#consuming-the-package)

---

## Architecture

```
integrations-node-sdk          (this package)
  └── INode, INodeDescription, INodeContext, INodeResult, ...

integrations-nodes-core        (consumes this package)
  └── DownloadNode implements INode
  └── ...more nodes
  └── dist/manifest.json       (built via extractManifests)
```

The SDK has one runtime dependency (`ipaddr.js`, for the SSRF guard's address classification) and no logic beyond the manifest helpers. It exists solely to share the contract between node packages and the workflow engine.

---

## Types

### `INode`

The interface every node class must implement.

```ts
interface INode {
  description: INodeDescription;
  execute(ctx: INodeContext, inputs: Record<string, unknown>): Promise<INodeResult>;
}
```

---

### `INodeDescription`

Static metadata about the node. Read at registry build time — never at runtime.

| Field | Type | Description |
|---|---|---|
| `slug` | `string` | Unique identifier, e.g. `revenexx:download` |
| `version` | `string` | Semver string |
| `category` | `NodeCategory` | `trigger \| action \| transform \| control \| io` |
| `name` | `LocalizedString` | Display name |
| `description` | `LocalizedString?` | What the node does, in full. Shown where the node is used, and in the palette when there is no `tagline` |
| `tagline` | `LocalizedString?` | One line, about 80 characters, that tells the node apart from its neighbours. The palette shows it instead of the description |
| `keywords` | `LocalizedString[]?` | Words an author might search for without knowing the node's name — `loop`, `Schleife` on an iterator. Never drawn; meant for the studio's palette search |
| `icon` | `string?` | A Lucide name, `lucide:<kebab-name>` as listed on lucide.dev, e.g. `lucide:cloud-download`. The studio draws it as named; a name it cannot draw becomes a generic box |
| `inputs` | `Record<string, IInputPort>` | Named input ports. Single-input nodes use the conventional key `'in'` |
| `outputs` | `IOutputPort[]` | Output ports. Empty `[]` marks a terminal node — see below |
| `config` | `IConfigField[]?` | User-configurable fields |

**Terminal nodes.** `outputs` may be an empty array. That marks the node as a
dead end: the path ends there and the save-layer validation rejects any edge
leaving it. It is the mirror image of `inputs: {}` on a trigger node.

```ts
// A node that always fails the run — no success path to wire.
outputs: []
```

Do not confuse this with an **error port** (`kind: 'error'`): that is a
*reachable* path the engine flows into without aborting the run. A terminal
node has no path at all. A declared port that can never fire is a dead port
and confuses workflow authors.

---

### `IInputPort`

| Field | Type | Description |
|---|---|---|
| `dataType` | `DataType` | Expected data type of the incoming value |
| `required` | `boolean?` | Whether the engine must provide a value for this port |
| `description` | `LocalizedString?` | Optional description shown in the UI |

**Port naming convention:** single-input nodes use `'in'` as the key in `inputs`. Multi-input nodes (fan-in) choose descriptive names, e.g. `'left'` / `'right'` for a merge node.

```ts
// Single-input
inputs: { in: { dataType: 'object', required: true } }

// Fan-in (merge / join)
inputs: {
  left:  { dataType: 'object', required: true },
  right: { dataType: 'object', required: true },
}
```

Inside `execute`, port values are accessed by the same key:

```ts
async execute(ctx, inputs) {
  const payload = inputs['in'];          // single-input
  const { left, right } = inputs;        // fan-in
}
```

---

### `INodeContext`

Injected into `execute()` at runtime by the workflow engine.

```ts
interface INodeContext {
  signal: AbortSignal;
  logger: {
    info(message: string, meta?: Record<string, unknown>): void;
    warn(message: string, meta?: Record<string, unknown>): void;
    error(message: string, meta?: Record<string, unknown>): void;
  };
  secrets: {
    get(key: string): Promise<string>;
  };
  credentials: {
    get(credentialsId: string): Promise<Record<string, unknown>>;
  };
  state: INodeState;
  unresolvedSettings?: ReadonlySet<string>;
  run?: { readonly market: string | null };
}
```

- `signal` — provided by the engine whenever a workflow run is cancelled or times out. Nodes MUST propagate it to any I/O they perform (`fetch`, database queries, `setTimeout`-based loops). Check `signal.aborted` at the start of long operations and throw an `AbortError` or simply let the downstream I/O reject. For HTTP requests, use the [`safeFetch` helper](#safefetch) instead of calling `fetch` directly.
- `secrets.get(key)` resolves an **opaque** secret string by the key stored in a `secret-ref` config field.
- `credentials.get(credentialsId)` resolves the **structured** access data of a credential instance referenced by a `credentials-ref` config field (e.g. `{ host, port, user, password }` or `{ accessToken }`). The runtime fulfils it from the credentials broker; for token-based types it always returns a currently-valid token, so call it at execution time rather than caching the result.
- `state` is what the workflow already knows from earlier runs — see [`INodeState`](#inodestate) below.
- `unresolvedSettings` names the settings whose placeholder found nothing in this record, as paths (`customer_id`, `filters.customer`). Such a setting arrives without a value, exactly like one nobody configured. Ask with `wasUnresolved(ctx, 'customer_id')`, which also answers on an engine that does not send the list. A list or search node whose optional filter found nothing routes to its error port rather than list without the filter.
- `run.market` is the market the run works for (`de`, `se`), or `null` when the run is global. Ask with `runMarket(ctx)`, which answers `null` on an engine that does not send it. A node that works per market uses it before a market fixed in its credential, so one workflow serves every market it is started for.

---

### `INodeState`

Without it a node is amnesiac: every run starts from nothing and has to
re-derive what happened last time from the target system, or write its
bookkeeping back into somebody else's data model. The store gives a workflow
four things it can remember, and the role of a namespace decides **when a write
becomes visible** — which is why these are four operations and not one
`get`/`set`.

Name the namespace through a `state-ref` config field rather than hardcoding it.
A literal would be a contract nothing checks — the author has to type the same
word into the workflow's State dialog, and the mismatch shows up as a 403 in the
first production run. The field gives them a picker instead, and narrows what the
node may reach: **a namespace is reachable only from the node whose config names
it**, so a node that declares no `state-ref` field reaches nothing at all and
every state call is refused.

Each example below therefore carries the config field it reads its namespace
from, and passes that value to every call — including the writes. The reach is
per node rather than per call, so a stray literal that happens to match a
sibling field's value still resolves, which is what makes the mistake surface
late rather than immediately.

```ts
config: [
  { key: 'articleMap', label: 'Article mapping', type: 'state-ref', stateRole: 'mapping' },
]

// Create or update? The question every ERP/PIM sync opens with. One `const`, so
// the read and the write cannot drift onto different namespaces.
const articleMap = inputs.articleMap as string;
const known = await ctx.state.mapping.get(articleMap, `pim:${id}`);

if (known === null) {
  const erpId = await createInErp(payload);
  await ctx.state.mapping.put(articleMap, `pim:${id}`, `erp:${erpId}`);
} else {
  await updateInErp(known, payload);
}
```

```ts
config: [
  { key: 'customerCursor', label: 'Customer cursor', type: 'state-ref', stateRole: 'cursor' },
]

// Incremental sync: read from the watermark, advance it at the end.
const customerCursor = inputs.customerCursor as string;
const since = await ctx.state.cursor.get(customerCursor) as { updatedAfter?: string } | undefined;
const page = await crm.customers({ updatedAfter: since?.updatedAfter });

// Only advance on a page that held something. An `undefined` watermark does not
// survive the hop to the store — it arrives as `{}`, and the next run reads no
// `updatedAfter` and resyncs everything, which is the one thing a cursor exists
// to prevent.
if (page.maxUpdatedAt) {
  await ctx.state.cursor.set(customerCursor, { updatedAfter: page.maxUpdatedAt });
}
```

```ts
config: [
  { key: 'orderDedupe', label: 'Processed orders', type: 'state-ref', stateRole: 'dedupe' },
]

// At-least-once delivery: the second copy of this event stops here. Pick the TTL
// with care: it is how long a duplicate is suppressed, and — because a claim
// outlives the attempt that made it — also how long a retried attempt is told it
// lost. A week covers Stripe's redelivery window; it also means a node that
// fails after claiming stays silent for a week. See `claim` in `src/types.ts`.
const orderDedupe = inputs.orderDedupe as string;
if (!(await ctx.state.claim(orderDedupe, event.id, { ttlSeconds: 604800 }))) {
  return { outputs: {}, branch: 'duplicate' };
}
```

```ts
config: [
  { key: 'articleHash', label: 'Article digest', type: 'state-ref', stateRole: 'digest' },
]

// 40 000 articles, 300 of them actually changed.
const articleHash = inputs.articleHash as string;
if (await ctx.state.digest.unchanged(articleHash, `article:${id}`, hash)) {
  return { outputs: { skipped: true } };
}
await writeToErp(payload);
await ctx.state.digest.set(articleHash, `article:${id}`, hash);
```

| Operation | Visible | Why |
|-----------|---------|-----|
| `mapping.put` | immediately | If the run creates the record and *then* fails, a discarded correlation makes the next run create it twice |
| `claim` | immediately, to every run | A claim invisible to parallel runs protects against nothing |
| `cursor.set` | when the run completes | A watermark that advances on a failed run leaves exactly the gap it exists to prevent |
| `digest.set` | when the run completes | A hash may only count once the write it describes went through |

Two rules worth knowing before you reach for it:

- **Namespaces must be declared.** A workflow lists what it may touch in its
  `state[]` block (name, role, and `private` — the default — or `shared`). An
  undeclared namespace is not merely undocumented; the engine refuses it.
- **Author time is read-only.** Testing a node in the editor is a rehearsal, so
  the write calls reject there: a correlation created by a test click would be
  indistinguishable from one a production run made.

---

### `INodeResult`

What `execute()` must return.

```ts
interface INodeResult {
  outputs: Record<string, unknown>;  // keyed by output port name
  branch?: string;                   // which output port to route through
}
```

Output ports are alternatives: exactly one fires. A node with **more than one output**
(an `error` output counts; so does a `resolveOutputs` set) must name the one it took in
`branch`; only a node with a single output may leave it out. The worker fails such a step
from the integrations release that carries PO-751 — until then a missing `branch` fires
every output. Check a result in the node's own tests with `assertBranchNamed(node, result)`.
`rvnxx-nodes manifest` stops the build when a node's several outputs cannot be told apart
(an unnamed or repeated output name, a fallback name that repeats another output's, two
outputs named from the same setting), naming
the node and the output and writing no manifest — a warning up to 2.x, a failure from
3.0 (PO-762). Fix it by giving every fixed output a unique `name`, and a generated
output a fallback name no fixed output uses.

---

### `NodeError`

A typed error class for unexpected or system-level failures inside `execute()`.

```ts
class NodeError extends Error {
  readonly code: string;
  readonly meta?: Record<string, unknown>;
}

throw new NodeError('AUTH_FAILED', 'Token expired', { userId: '123' });
```

#### Error-handling contract

There are exactly **two** ways a node may signal an error. Using both for the same condition, or mixing them arbitrarily, is a contract violation.

| Situation | Mechanism |
|---|---|
| Unexpected / system error (network down, credentials invalid, bug) | `throw new NodeError(code, message, meta?)` |
| Expected, routable error (e.g. HTTP 4xx, record not found) | `return { branch: '<error-port>', outputs: { ... } }` via a declared `kind: 'error'` output port |

**Engine behaviour when a `NodeError` is thrown:** the engine catches it, attempts to route through any `kind: 'error'` output port on the node, and if none exists, marks the workflow execution as failed.

**Do not** add an `error` field to `INodeResult.outputs` as a third path — that bypasses engine-level error handling entirely.

---

### `safeFetch`

A drop-in wrapper around the global `fetch` that adds a **configurable timeout** and optional **retry** support, with correct `ctx.signal` integration.

```ts
import { safeFetch, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS } from '@revenexx/integrations-node-sdk';

const response = await safeFetch('https://api.example.com/data', {
  method: 'GET',
  signal: ctx.signal,            // workflow cancellation
  timeoutMs: 15_000,             // per-attempt timeout; capped at MAX_TIMEOUT_MS (120 s)
  retry: { attempts: 2, delayMs: 1_000 },  // optional: up to 2 retries
});
```

**Timeout constants:**

| Constant | Value | Meaning |
|---|---|---|
| `DEFAULT_TIMEOUT_MS` | 30 000 ms | Used when `timeoutMs` is omitted |
| `MAX_TIMEOUT_MS` | 120 000 ms | Hard cap — higher values are silently clamped |
| `DEFAULT_RETRY_ATTEMPTS` | 0 | No retries by default |
| `MAX_RETRY_ATTEMPTS` | 5 | Maximum allowed retry count |
| `DEFAULT_RETRY_DELAY_MS` | 1 000 ms | Default pause between retry attempts |

**Retry semantics:** retries happen only on thrown errors (network failures, timeouts). HTTP error responses are not retried — the node decides what to do with the status code. No retry occurs if `ctx.signal` has been aborted. If `ctx.signal` is aborted during the inter-attempt delay, the sleep is cut short immediately.

> **Idempotency:** `safeFetch` re-issues the full request on each retry. Only use `retry` with idempotent methods (GET, HEAD, OPTIONS, or explicitly idempotent POST/PUT endpoints). Retrying a non-idempotent write (e.g. a plain POST) risks duplicate side effects if the server already processed the first request before the connection failed.

**Error thrown on timeout:** `NodeError` with `code: 'TIMEOUT'` and a message that includes the actual effective timeout in milliseconds.

> **`timeoutMs` is one budget per attempt up to the answer, then a limit on how long the answer may go silent (IN-36).** One timer starts with the attempt and covers every DNS pre-flight, every redirect hop (up to `MAX_REDIRECTS` = 5) and the headers. Once the headers are in, the body is held to an inactivity limit of the same length: each read of it may wait `timeoutMs` for the next chunk, so a download that keeps arriving is never cut off, however long it takes in total, while one that stops arriving halfway errors with `NodeError('TIMEOUT')` in whatever reads it — `readArrayBuffer`, `readText`, `readJsonOrText`, or the response's own `text()`/`json()` — and its connection is closed. A cancellation during the read still ends it as the cancellation. A node needs to pass nothing beyond `timeoutMs` and `signal` for that. The timer stops when the body ends or is cancelled, so none outlives its answer. Each retry attempt starts a fresh budget, so with retries a call can run for the budget times the attempts plus the delays; there is no single wall-clock cap over the whole call. A stall in the body is not retried: the answer has already been returned to the node.

#### SSRF guard

`safeFetch` refuses to send a request to a private, loopback, link-local or otherwise reserved target — the classic **SSRF** foot-gun where an attacker-controlled URL steers a server-side request at internal infrastructure or the cloud metadata endpoint (`169.254.169.254`). The guard is **always on**; there is no per-node opt-out, because in Integration Studio every legitimate target is a public internet host — except the tenant's own VPN routes, which the run's allow-list below names one `ip:port` at a time.

What it does:

- Only `http:`/`https:` URLs are allowed; `localhost` (and `*.localhost`) and empty hosts are rejected outright.
- A literal-IP host is checked directly; a named host is resolved (`dns.lookup`, all addresses) and rejected if **any** resolved address is private/reserved. The classification comes from [`ipaddr.js`](https://github.com/whitequark/ipaddr.js) (`addr.range()`, the SDK's only runtime dependency — 0 transitive deps, +13.4 KB minified per workflow bundle, pinned to an exact version), and the rule over it is an **allow-list**: the address is refused unless it is public unicast. So loopback, `0/8`, the RFC 1918 private ranges, link-local (incl. the metadata address `169.254.169.254`), CGNAT `100.64/10`, multicast, broadcast, the documentation/benchmarking/future-use bands, IPv6 ULA `fc00::/7`, `fe80::/10`, deprecated site-local, and the transitional ranges 6to4 `2002::/16` and Teredo `2001::/32` are all refused — including the ones nobody here enumerated.
  - **`range() === 'unicast'` is not on its own the rule, because that verdict is a *default*.** `subnetMatch` falls back to `'unicast'` for an address no special range matched, which for IPv4 is the same as being publicly routable (the space is fully allocated) but for IPv6 is not: `1000::/4`, `4000::/2`, `8000::/1` and `fe00::/9` are unallocated and answer `'unicast'` too. So the IPv6 half additionally requires `addr.match(ipaddr.parseCIDR('2000::/3'))` — IANA's global unicast allocation. That constant is the one piece of classification still kept here, and it fails safe: space allocated outside it later reads as refused, which costs reachability rather than safety.
  - **The forms that embed one version in the other are judged on the address they carry, not on the wrapper** — none of them is `unicast`, and none sits in `2000::/3`, so without unwrapping the rule would refuse them all on the notation. IPv4-mapped `::ffff:a.b.c.d`, the deprecated IPv4-compatible `::a.b.c.d` (which the parser normalises to the mapped form, so `range()` reports `ipv4Mapped` for both), and the NAT64 well-known prefix `64:ff9b::/96` (`rfc6052`) are unwrapped via the low 32 bits — `ipaddr.fromByteArray(addr.toByteArray().slice(12))`, not `toIPv4Address()`, which is defined only for the mapped form and throws on the NAT64 prefix. NAT64 is unwrapped rather than refused because on an IPv6-only network with DNS64 (the standard AWS/GCP IPv6-only setup) it is what *every* IPv4-only host resolves to; refusing the prefix whole would make every IPv4-only API unreachable. A private address behind any of these forms is still refused. 6to4 and Teredo stay refused whole — legacy transition, not infrastructure anything here runs on.
  - An address `ipaddr.parse` throws on is blocked (fail-closed). PO-183 replaced the hand-rolled IPv4/IPv6 parsers and range checks this used to carry; the residuals are the pin's vintage (a range the registry sets aside inside the allocated block reads as `unicast` until the pin moves) and the allocation boundary above. Three assumptions this leans on — the `'unicast'` range name, the mapped/compatible conflation, and the `rfc6052` name — are asserted directly in `src/ssrf.test.ts`, so a dependency bump that changes one goes red as that assumption rather than as a matrix of addresses quietly changing sides.
- The address a connection is about to use is judged **before the socket opens** (IN-28). `safeFetch` hands every request to a dispatcher of its own — one undici `Agent` per process, `guardedDispatcher()` in `src/ssrf.ts`, passed last so a `dispatcher` in the caller's options cannot replace it — whose connector resolves the name through a `lookup` that applies `assertPublicUrl`'s rules: one refused answer refuses the name, a private answer passes only as an exact address-and-port pair on the run's allow-list (hence one connector per port; `lookup` is never told the port), and the local-development relaxation applies. A refused name opens no socket, so no TCP or TLS handshake reaches the address, and an open port and a closed one end in the same `BLOCKED_ADDRESS` — before this, the open one completed a handshake and the closed one came back as `fetch failed`, which let whoever controls a name's DNS map the ports that answer on the worker's network. `specs/ssrf-guard.md` AC-32.
- The address the connection actually lands on is judged too, as the second line behind that. `safeFetch` subscribes to undici's `undici:client:connected` diagnostics channel while a hop is in flight and, for a **host and port** it is currently reaching, runs `isBlockedAddress` over `socket.remoteAddress`; a private peer gets `socket.destroy(…)`. The channel is published **synchronously, before the request is written**, so a target refused there receives no request bytes at all. Through the guarded dispatcher this no longer fires — the lookup has refused first — so its test (AC-17) opens the connection through an undici `Agent` of its own. Host **and** port, because that is as narrow as the scope goes: the message names the target, never the caller, so the guard can say which connections are candidates and not which one is its own.
- Redirects are followed **manually** (`redirect: 'manual'`, up to `MAX_REDIRECTS` = 5) and the guard re-runs on **every hop**, so a public URL cannot bounce (via a 3xx `Location`) to a private one. A 3xx that downgrades `https`→`http` is rejected with `BLOCKED_REDIRECT`, as is one whose `Location` cannot be read. On a **cross-origin** hop only `Accept`, `Accept-Encoding`, `Accept-Language`, `Idempotency-Key`, the conditional and range headers (`If-Match`, `If-None-Match`, `If-Modified-Since`, `If-Unmodified-Since`, `If-Range`, `Range`), `SOAPAction` and `User-Agent` are kept, and every other header is dropped — browsers and undici strip only `Authorization`, `Cookie` and `Proxy-Authorization`, which misses a key sent in a header of its own (`X-API-Key`, `api-key`, `x-api-token`; PO-664). A header that is not on the list does not reach the other origin, and nothing lets a node ask for it: `safeFetch` follows every redirect itself and never hands a 3xx back, so a service that needs such a header must be configured with the URL it ends up at. The list is by name, so a credential whose header name the author chooses must refuse a name for which `headerCrossesOrigin(name)` is `true` — otherwise its key would travel as a harmless header. On 307/308, and on 301/302 for anything but POST, the method and the original `body` are kept and resent as-is on the same origin; to another origin such a hop is refused with `BLOCKED_REDIRECT` before the other host is looked up or sent anything, and not retried (PO-684; a code of its own since PO-758, because `BLOCKED_ADDRESS` means a private target). `Content-Type`, `Content-Encoding` and `Content-Language` are therefore not kept on a cross-origin hop: there is no body for them to describe. A hop whose body is empty (`''`, a zero-length buffer, blob or parameter list), or that has none, is followed to any origin; a stream or `FormData` counts as content, because it cannot be measured without being read. A one-shot `ReadableStream` body is already consumed by the first hop and will fail — use a `Buffer`/string body if the target may 307/308.

**Errors:** a blocked target throws `NodeError('BLOCKED_ADDRESS', …, { status: 0 })`; exceeding the redirect budget throws `NodeError('TOO_MANY_REDIRECTS', …)`; a redirect refused for anything but its target — one that would resend a body to another origin, downgrade `https` to `http`, or whose `Location` cannot be read — throws `NodeError('BLOCKED_REDIRECT', …, { status: 0 })`. A header value with a character the runtime will not send left in it after trimming — a C0 control character but the tab, DEL, or one beyond Latin-1; the C1 range is sent — or a header name that is not a token throws `NodeError('INVALID_HEADER', …, { status: 0 })` before any request or DNS lookup, naming the header but not the value — the runtime's own refusal quotes the whole value, which is usually a key (PO-752). None of the four is retried (retrying a deterministic refusal is pointless), nor is `CREDENTIAL_ORIGIN` (below). An address with a user name or password in it — the call's own, or a redirect's — and an address that cannot be read as a URL at all throw `NodeError('INVALID_URL', …, { status: 0 })` before anything is sent, quoting no part of it, and are not retried either; put the user and password in a credential instead (PO-763). The helpers `assertPublicUrl(url, { lookup })` and `isBlockedAddress(ip)` are exported for reuse.

**Whether a failed request was sent (PO-808).** A node that writes has to know whether a create may be repeated. `safeFetch` keeps one record per call of whether any hop of any attempt may have put a byte on the wire. It only ever turns on: an answered hop, or a failure that is not one of the never-connected kind, turns it on for good. If the call fails while it is still off, the thrown error gets `meta.sent = false`. That covers the pre-flight refusal and its lookup timeout, the connect-time refusal, `INVALID_HEADER`, `INVALID_URL`, a first-hop `CREDENTIAL_ORIGIN`, and the runtime's `TypeError('fetch failed')` whose `cause` (or every error of an `AggregateError` cause) is `ENOTFOUND`, `EAI_AGAIN` or `UND_ERR_CONNECT_TIMEOUT`, or is `ECONNREFUSED`, `EHOSTUNREACH` or `ENETUNREACH` raised by `connect` (its `syscall`). The kernel reports those three on an open socket too, once the request may already be written — an ICMP unreachable recorded while it retransmitted — and such an error, `syscall` `read` or `write`, is not marked. The runtime's error stays a `TypeError` with its `cause` intact, so code that reads `err.cause.code` keeps working. The marker is added beside it. Read it with `mayHaveBeenSent(err)`, which answers `true` for anything unmarked. A cancellation is the caller's own reason and is never marked. `specs/request-budget.md` AC-17 and AC-18.

**A connection `safeFetch` does not make (PO-698).** A node that opens its own socket — FTP, SFTP, a plain `node:http` stream — passes `guardedLookup(port, options)` as the socket's `lookup`, with the port it connects to. It is the judgement `safeFetch`'s dispatcher runs: every address a name resolves to, one refused answer refusing the name, a private one passing only as an address-and-port pair on the run's allow-list, the local-development switch honoured, and a refusal logged as `[ssrf] blocked <noun> to <host>: resolves to private/reserved address <ip>`. The options choose the words: `refusal(host)` builds the error a refused name fails with (default `safeFetch`'s; never put the address in it), `unroutable(host)` refuses a listed address too, for a client a VPN route cannot carry, and `noun` (`'connection'` by default) goes into the log line. A name that does not resolve fails as the resolver said. A host written as an address never reaches a lookup, so judge a literal yourself with `isBlockedAddress` and `isAllowedTarget` before opening the socket. `guardRelaxedForLocalDev()` reads the switch below the way every part of the guard does, with the same one-time warning.

**Binding a credential to its origin.** A node that sends a credential passes `credential: { origin }` — the origin the credential belongs to, such as `https://api.pipedrive.com` or the host the credential's configuration names. The whole request then counts as carrying a secret, wherever it sits (a header, the query, the path, the body), and it may reach that origin only: a call to another origin, and a redirect to one after any number of hops within its own, throws `NodeError('CREDENTIAL_ORIGIN', …, { status: 0 })` before the other host is looked up or sent anything, and is not retried. The message names the two origins and nothing else of the address. What to bind to decides what is protected. Bound to an origin the package fixes or the author's credential names, the request is protected on its first hop and on every redirect. Bound to the origin of the call's own URL — the only choice where the target is a setting, such as a SOAP endpoint — every redirect is still protected, but the first hop goes wherever the URL points; so where that URL can come from incoming data, bind to something the incoming data cannot choose. A download that its server hands out from another host (a content network, a signed storage link) passes `crossOriginRedirect: 'strip'`: such a hop is then followed without any header the caller set and with a body refused; a secret in the query or the path is not protected on it (PO-688).

**The run's allow-list (PO-828).** A tenant's VPN routes are served by the relay at a private overlay address, so the guard would refuse them. The process hosting a run therefore installs, **before any node bundle is imported**, the exact `"<ip>:<port>"` pairs the run may reach, as a non-writable, non-configurable, frozen property under `Symbol.for('revenexx.ssrf.allowedTargets')` on `globalThis` — a global and not a module-level setter, because every node bundle carries its own copy of this package. `installAllowedTargets` does that (one-shot; it throws on a second call or a malformed entry). An entry may only name an RFC 1918 IPv4 or an IPv6 unique-local (`fc00::/7`) address — loopback, link-local (the metadata service among it), CGNAT, multicast, broadcast, reserved and public space make the whole list read as empty. The test-only `RVNXX_SSRF_TARGETS_ALLOW_LOOPBACK` also admits `127.0.0.0/8` and `::1`, because a test can listen only on loopback; no production process sets it and the worker's sandbox does not pass it on. The validated list is cached per frozen array, `allowedTargets()` reads it, and `isAllowedTarget(ip, port)` answers for a caller with its own socket. A private address passes only when exactly that address **and** port are listed — in `assertPublicUrl` (the URL's port or its scheme's default), at connect time (the socket's `remoteAddress` and `remotePort`) and on every redirect hop; everything else is judged as before. A property under that name that is not shaped the way the host installs it reads as an empty list. Install the list on every run, empty when there are no routes: a process that never defines it leaves the name for the first code that runs — node code included. `specs/ssrf-guard.md` AC-26 to AC-31.

**Local-development opt-out.** Setting the environment variable `RVNXX_SSRF_ALLOW_PRIVATE` to a truthy value (`1`/`true`/`yes`) relaxes the guard so a developer can point a node at `localhost` or an internal service while testing. It relaxes **both halves** — the pre-flight check and the connected-socket judgement, which would otherwise drop the dev stack's own sockets after the check had let them through. It relaxes only the private-range/loopback checks — the `http(s)`-only protocol allowlist stays enforced (a `file://` URL is still rejected). It is **off by default**, logs a one-time warning when active, and is set only by the local stack (`integrations/docker-compose.dev.yml`). Production never sets it, so the guard stays fully active there. This is an infrastructure/dev switch — it is **not** exposed as node config and cannot be toggled by a workflow author.

> **Two halves, and the seam between them is where the race used to live.** The hostname is resolved to judge the target, and Node resolves it **again** when it opens the socket. Those two answers need not agree — **DNS rebinding, a TOCTOU race** — and here the workflow author supplies the URL *and* the DNS behind it, so the classic "the attacker must control DNS" precondition is met by default. Closed in PO-184 by judging the second answer as well: the peer address of every connection this package opens is checked, and a blocked one is destroyed before a request byte is written. `specs/ssrf-guard.md` AC-17 is the test, and it is also the canary — it reproduces the race with two scripted answers for one name, so if a future Node stops publishing that channel the suite goes red rather than the guard going quiet.
>
> Two things keep that canary honest. It runs on **every Node major `engines` claims** (the `engines` matrix job in `ci.yml`, beside the `test` job that pins the newest), because the message shape is Node's to change and a canary that only ever ran on one major is not watching the others. And the guard **says so when the shape has changed under it**: a `connected` message whose `hostname`, `port` or `protocol` it cannot read is logged once, as `the connect-time half of the SSRF guard is not judging connections`. It is let through rather than refused — a message with no target cannot be told apart from the host process's own traffic, and refusing both is the process-wide policy this must not become — so this warning is the only signal that the half went quiet in production.
>
> **What remains.** The handshake with a refused address is gone (AC-32), and so are two residuals of the connect-time half: the dispatcher's pool holds only connections a `safeFetch` call opened, each through the judging lookup, so a socket something else in the process opened is never reused; and a connect that lands after its fetch timed out was judged before it opened. One remains: while a call to a target is in flight, a connection *somebody else* opens to the same `host:port` is judged by the same rule and loses its socket if it lands somewhere private. It is recorded as a gap in the spec. A **network-level egress policy** on the worker is still the layer that does not depend on this code being right — it is the only one that covers code going around `safeFetch` (PO-672) — and is worth having regardless.
>
> **Why a dispatcher, and what it costs.** Judging the answer the connection is about to use was first dropped (PO-184) and then chosen (IN-28). It needs an `undici.Agent`, so `undici` is a runtime dependency, pinned exactly at an 8.x release — which is why the package needs Node `>=22.19` (IN-62; it was held at 6.x while the package still admitted Node 20). **The `Agent` is paired with undici's own `fetch`, never with the runtime's** (IN-40): the built-in `fetch` is built on whichever undici a Node release bundles, and a dispatcher from another undici major is not an input it supports. Node 20 to 24 happened to accept the undici 6 `Agent`; Node 26 refuses it (`UND_ERR_INVALID_ARG`, "invalid onError method"), and every request failed while every package's suite — all of them stubbing the global `fetch` — stayed green. `specs/request-budget.md` AC-16 makes a real request on each major CI runs, 26 included. The seam the packages' stubs rely on is kept: a `fetch` placed in the global after the SDK loaded is called in place of undici's, with the same options. Because the answer comes from undici's `fetch`, it is rebuilt as the runtime's own `Response` — with or without a body — so a caller's `instanceof Response` still holds. The same mismatch runs the other way for a body: a `FormData` the caller built is the runtime's, and undici 8's `fetch` sends it as the text `[object FormData]`, so `safeFetch` copies it into undici's own `FormData` first — every entry in order, a file with its name and type (IN-62). A test's stub still receives the caller's own `FormData`. A `Blob`, `File`, `URLSearchParams` or stream goes through undici 8 unchanged. Every workflow bundle carries the connector: undici 8 alone is about **729 KB minified** and about 35 ms to load, against 417 KB and 26 ms for undici 6, measured on 3 November 2026 (the first figure, +416 KB and about 27 ms more per step, was taken on 22 October 2026 with undici 6). Mutating `connectParams` on `undici:client:beforeConnect` to pin the address without the dependency was tried before and has no effect: the connection still resolves the original name.
>
> **The `lookup` option on `assertPublicUrl` is an internal test seam** — `safeFetch` deliberately exposes **no** such option (the guard is not caller-opt-outable); its tests drive the resolver via the `ssrfResolver` singleton instead. The connected-socket half is engaged by `safeFetch` only, and by design has no exported handle: a caller that runs `assertPublicUrl` and then opens its own request gets the check and not the second half.
>
> **Goes around a proxy the host installs.** Because `safeFetch` connects through its own dispatcher, a global dispatcher — `undici.setGlobalDispatcher(new ProxyAgent(…))`, a custom CA or TLS options set the same way, or the dispatcher Node builds from the proxy environment variables — does not carry its requests; they go out directly, with undici's connector defaults. That fails the safe way, since the guard judges the address the bytes really reach. But a deployment whose egress has to pass a proxy would find `safeFetch` going around it, and one that relies on a CA installed through the global dispatcher would see certificate errors. As far as is known there is none today. Such a proxy would have to be built into the guarded dispatcher, with the judgement moved to the proxy's side; treat installing one on the worker as a change that needs its own egress control **and** a test that `safeFetch` still works at all.

#### Config field factories

Use these to add standardised timeout, retry and response-size fields to a node's
`description.config`. Each returns a **finished** declaration: `label` and
`description` come in both `en` and `de`, so spreading one unchanged already
satisfies the node packages' rule that every field an author reads has a
sentence and is written in both languages. Up to 1.3.0 they did not — the label
was a plain English string and there was no description at all, so every node in
the stack that reaches a host shipped a field a German author could not read
(PO-497). What is still the node's own job is reading the configured value back
out in `execute` and passing it to `safeFetch`; the factory only declares the
setting.

```ts
import { timeoutConfigField, retryConfigFields } from '@revenexx/integrations-node-sdk';

const description: INodeDescription = {
  // …
  config: [
    timeoutConfigField({ default: 15_000 }),   // key: 'timeoutMs'
    ...retryConfigFields(),                     // keys: 'retryAttempts', 'retryDelayMs'
  ],
};

// In execute():
await safeFetch(url, {
  signal: ctx.signal,
  timeoutMs: config.timeoutMs as number,
  retry: {
    attempts: config.retryAttempts as number,
    delayMs: config.retryDelayMs as number,
  },
});
```

---

### `IOutputPort`

| Field | Type | Description |
|---|---|---|
| `kind` | `OutputKind` | `default \| branch \| error` — controls routing in the workflow engine |
| `dataType` | `DataType` | `any \| object \| array \| string \| number \| boolean` |
| `name` | `string?` | Port name, referenced in `INodeResult.branch` |
| `label` | `LocalizedString?` | Display label |
| `sourceFromConfig` | `string?` | Dynamically names the port from a config field value |
| `fallback` | `object?` | Fallback name/label when `sourceFromConfig` resolves to nothing |
| `fields` | `Record<string, IOutputField>?` | The values the port carries, by name — each `{ dataType, description? }`. A dotted name is a path into a value, see below |

**A value inside a record is declared under its path.** `IOutputField` stays
flat (PO-408), so a record and what is inside it are declared side by side:

```ts
fields: {
  counts:         { dataType: 'object', description: 'How many records fell into each group' },
  'counts.added': { dataType: 'number', description: 'Records only in the new dataset' },
}
```

Why a dotted name, and why that works, as of PO-408:

- **The studio** turns a field name into an expression by appending it to
  `nodes.<id>.outputs.<port>.`, so `counts.added` becomes a chip for the
  nested number.
- **The worker** resolves that expression by splitting it on `.` and walking
  the rest into the port's value. The emitted record must really be nested:
  a literal `"counts.added"` key is not found.
- **The registry** puts no pattern on field names, but closes every field to
  `dataType` and `description`. That closed schema is why a nested `fields`
  member was not the answer — it would be refused at publish, and the studio
  reads nothing beyond those two keys either.

A node whose record is shaped by paths the author configures (json-transform,
set-fields) cannot declare them statically at all. The promise is in
[`specs/output-fields.md`](../specs/output-fields.md).

Note the difference from a node that declares **no** ports at all — that is a
property of [`INodeDescription.outputs`](#inodedescription), not of a port.

---

### `IConfigField`

Describes a user-configurable input on the node. Rendered as a form field in the UI.

| `type` | Rendered as |
|---|---|
| `string` | Text input |
| `number` | Number input |
| `boolean` | Toggle |
| `select` | Dropdown (requires `options`) |
| `multiselect` | Multi-select (requires `options`) |
| `object` | Nested fields (requires `properties`) |
| `array` | Repeatable field (requires `items`) |
| `expression` | Expression editor |
| `date` | Calendar — the value is a day as text, `YYYY-MM-DD` |
| `datetime` | Calendar with a time of day — the value is an ISO 8601 date-time with its offset (`Z` or `±HH:MM`) |
| `secret-ref` | Secret-key picker — value is an opaque tenant secret key, resolved via `ctx.secrets.get()` at runtime |
| `credentials-ref` | Credential picker filtered by `credentialType` — value is a credential instance id, resolved via `ctx.credentials.get()` at runtime |
| `state-ref` | State-namespace picker filtered by `stateRole` — one of `mapping`, `cursor`, `dedupe`, `digest`. The value is the namespace NAME, passed to `ctx.state.*` at runtime. `dedupe` is the role behind `ctx.state.claim()`, which is the operation's name rather than the role's |

#### `showIf` — when a field applies, and how it differs from `dependsOn`

The two sit next to each other on a field and are easy to mistake for one another.
They answer different questions:

| | Question | Effect |
|---|---|---|
| `showIf` | Does this field apply at all? | The editor draws it, or does not |
| `dependsOn` | Whose change invalidates what this field resolved? | The editor re-resolves `loadOptions` / `resolveConfigSchema`, and clears the stale value |

```ts
{ key: 'source', label: 'Source', type: 'select', options: [
    { value: 'now',   label: { en: 'Now',        de: 'Jetzt' } },
    { value: 'field', label: { en: 'From field', de: 'Aus Feld' } },
] },
{ key: 'path', label: 'Path to the date', type: 'string',
  showIf: { key: 'source', op: 'equals', value: 'field' } },
```

- `op` is one of `OPERATORS`, the same fourteen a condition node offers an author:
  `equals`, `notEquals`, `contains`, `notContains`, `startsWith`, `endsWith`,
  `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`, `exists`,
  `notExists`, `isEmpty`, `isNotEmpty`. What each means is `evaluate`, and the answer
  table in `src/operators.test.ts` is the canonical statement of it.
- `value` is left out by the four that read presence rather than content (`exists`,
  `notExists`, `isEmpty`, `isNotEmpty`).
- The driving `key` must be a **literal** — a field that sets `expressionAllowed` may
  not be named by a condition, because applicability has to be decidable while the
  author is typing. The platform's manifest constraints refuse it.
- **A hidden field's value is cleared**, the same cascade `dependsOn` already runs.
  Switching away from a choice and back does not bring the old value with it.
- Ask `settingApplies(field, config)` for the answer rather than reading `showIf`
  yourself — a field with no condition always applies, and that default is what makes
  the key additive.

Do not reach for `dynamic-schema` to hide a declared field. It resolves a whole field
set from somewhere the node cannot know at build time; used for a condition it puts a
sandbox round trip, a loading state and a Retry button behind the question *should this
text box be drawn*.

---

### `LocalizedString`

All user-visible text fields accept either a plain string or a locale map:

```ts
type LocalizedString = string | Record<string, string>;

// both valid:
name: 'Download'
name: { en: 'Download', de: 'Herunterladen' }
```

---

## Writing a Node

```ts
import type { INode, INodeContext, INodeResult } from '@revenexx/integrations-node-sdk';
import { NodeError } from '@revenexx/integrations-node-sdk';

export class MyNode implements INode {
  description = {
    slug: 'revenexx:my-node',
    version: '1.0.0',
    category: 'action' as const,
    name: { en: 'My Node' },
    inputs: { in: { dataType: 'object' as const, required: true } },
    outputs: [
      { name: 'out', kind: 'default' as const, dataType: 'object' as const },
      { name: 'error', kind: 'error' as const, dataType: 'object' as const },
    ],
    config: [
      {
        key: 'credentials',
        label: { en: 'Credentials' },
        type: 'secret-ref' as const,
        required: true,
      },
    ],
  };

  async execute(ctx: INodeContext, inputs: Record<string, unknown>): Promise<INodeResult> {
    // Respect cancellation before starting I/O
    if (ctx.signal.aborted) throw ctx.signal.reason;

    const input = inputs['in'];

    let token: string;
    try {
      token = await ctx.secrets.get('my-secret-key');
    } catch {
      // Unexpected system error — throw NodeError, engine routes to error port
      throw new NodeError('SECRET_UNAVAILABLE', 'Could not resolve credentials');
    }

    ctx.logger.info('MyNode executing', { input });

    const response = await fetch('https://api.example.com/data', {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctx.signal,  // propagate cancellation to fetch
    });

    if (response.status === 404) {
      // Expected, routable error — use the error output port
      return {
        outputs: { message: 'Resource not found' },
        branch: 'error',
      };
    }

    if (!response.ok) {
      // Unexpected HTTP error — throw NodeError
      throw new NodeError('HTTP_ERROR', `Unexpected status ${response.status}`, {
        status: response.status,
      });
    }

    return {
      outputs: { result: await response.json() },
      branch: 'out',
    };
  }
}
```

> **Typed credentials variant.** For a structured, testable connection (SMTP,
> OAuth, …) declare a `credentials-ref` field instead of `secret-ref` and read
> it via `ctx.credentials.get()`:
>
> ```ts
> // config:
> { key: 'credentials', label: { en: 'SMTP' },
>   type: 'credentials-ref' as const, credentialType: 'revenexx:smtp', required: true }
>
> // execute:
> const smtp = await ctx.credentials.get(inputs['credentials'] as string);
> // smtp = { host, port, user?, password?, ... } resolved by the broker
> ```
>
> Credential *types* themselves are authored by extending the SDK base classes
> (`SimpleValueCredential`, `OAuth2ClientCredentialsCredential`, …) and exported
> as `CREDENTIALS`; see `docs/credentials.md` in the parent `integrations`
monorepo (not part of this SDK package).

Register the node in `integrations-nodes-core/src/index.ts`:

```ts
import { MyNode } from './nodes/my-node/MyNode.js';

export const NODES: INode[] = [
  new DownloadNode(),
  new MyNode(),
];
```

---

## Writing a Credential

A **credential type** describes a reusable, testable, multi-instance connection
(SMTP, an API key, an OAuth client, …). A node references it via a
`credentials-ref` config field; the broker resolves a live access-data blob at
execution time. Unlike a node, a credential's `test`/`resolve` logic runs in the
**credentials broker** (a side-container), never in workflow code.

You almost never implement `ICredential` from scratch — extend one of the SDK
base classes (`src/credentials.ts`), which supply the boilerplate for their
`authKind`:

| Base class | `authKind` | Use for |
|---|---|---|
| `SimpleValueCredential` | `static` | Non-expiring structured connections (SMTP, SFTP). `resolve` passes the config through unchanged. |
| `ApiKeyCredential` | `api-key` | Single-token systems (e.g. `revenexx:http-bearer`, `revenexx:deepl`). See the note below on `apiKeyField`/`credentialShape`. |
| `BasicAuthCredential` | `basic` | Username/password. |
| `OAuth2ClientCredentialsCredential` | `oauth2-client-credentials` | Service-to-service OAuth (2-legged); mints/refreshes access tokens. |
| `OAuth2AuthCodeCredential` | `oauth2-authcode` | Interactive 3-legged OAuth; also implement `ICredentialOAuthAuthorize` (`buildAuthorizeUrl` / `exchangeCode`). |
| `BaseCredential` | any | Lowest-level base the others extend; use directly only for a bespoke strategy. |

```ts
import { SimpleValueCredential } from '@revenexx/integrations-node-sdk';
import type {
  ICredentialContext,
  ICredentialDescription,
  ICredentialTestResult,
} from '@revenexx/integrations-node-sdk';

export class SmtpCredential extends SimpleValueCredential {
  readonly description: ICredentialDescription = {
    slug: 'revenexx:smtp',
    version: '1.0.0',
    name: { en: 'SMTP' },
    authKind: 'static',
    fields: [
      { key: 'host', label: { en: 'Host' }, type: 'string', required: true },
      { key: 'port', label: { en: 'Port' }, type: 'number', required: true },
      { key: 'user', label: { en: 'User' }, type: 'string' },
      { key: 'password', label: { en: 'Password' }, type: 'secret' },
    ],
  };

  // `resolve` is inherited from SimpleValueCredential (passthrough).
  async test(_ctx: ICredentialContext, config: Record<string, unknown>): Promise<ICredentialTestResult> {
    // … attempt a connection with `config`
    return { ok: true };
  }
}
```

Key contract points:

- `test(ctx, config)` returns `ICredentialTestResult` (`{ ok, message? }`) — it
  **does not** throw or return `void`. Called on-demand by the broker. `message`
  is a `LocalizedString`: write your own sentence as `{ de, en }` so the studio
  shows it in its language; a thrown error's text may pass through as a string.
- `resolve(ctx, config, durableCreds)` returns `ICredentialResolveResult`
  (`{ credentials, expiresAt? }`). `durableCreds` holds system-managed long-lived
  secrets (e.g. a rotated `refresh_token`) and is `null` until they exist.
- `ICredentialField.type` is `'string' | 'number' | 'boolean' | 'select' | 'secret'`;
  `secret` fields are masked in the UI and never returned in plaintext by the public API.
- `ctx.persistDurableCreds?(...)` writes rotated durable creds back to storage
  (absent during pre-save tests where no instance exists yet).

**`ApiKeyCredential`: the two hooks and how they used to come apart (PO-497).**
`apiKeyField()` names the *form* field the key is typed into — `botToken`,
`authKey`, `webhookUrl` — and `credentialShape()` decides what `resolve()`
*emits*. Before 1.4.0 they defaulted independently: `credentialShape()` returned
`{ apiKey }` whatever `apiKeyField()` said, so a credential that renamed only the
form field handed the node a blob keyed `apiKey`, the node found nothing under
the name it had been told to expect, and a perfectly good token was refused as a
bad credential. `credentialShape()` now defaults to `{ [apiKeyField()]: key }`,
so overriding `apiKeyField()` alone is correct on both sides; override
`credentialShape()` where the node needs a different name, or more than the key
(`DeeplCredential` derives a `baseUrl` from it, `PipedriveApiTokenCredential`
emits `accessToken`).

The reason this was worth changing rather than documenting: **no node test can
see the mismatch.** The devkit's `createMockContext({ credentials })` seeds the
*resolved* blob directly and never calls `resolve()`, so a full node suite passes
against a connection that is wired wrong. Only a credential test asserting the
whole resolved shape catches it — `assert.deepEqual`, not a property check, since
a partial match is happy with `apiKey` sitting beside the right key.

Export credential instances as `CREDENTIALS` so the manifest step picks them up:

```ts
export const CREDENTIALS: ICredential[] = [new SmtpCredential()];
```

The end-to-end credentials architecture (broker, storage, token lifecycle) is
described in `docs/credentials.md` in the parent `integrations` monorepo (not
part of this SDK package).

---

## Templates & Iteration

**Templates** (`ITemplateDescription`) are ready-made workflow blueprints a node
package can ship for the editor's template gallery. Unlike `INode`/`ICredential`
a template carries no executable code — it is plain data, so a package exports
its `ITemplateDescription`s directly (no class wrapper) under the name the
manifest tool looks for:

```ts
export const TEMPLATES: ITemplateDescription[] = [/* … */];
```

`rvnxx-nodes manifest` folds this optional export into the manifest's
`templates[]`. The `definition` is a workflow blob authored against the grammar
named by `blobVersion`; the integrations server validates it on publish.
Optional `triggers` (`ITemplateTrigger[]`) are instantiated alongside the
workflow.

**Iteration** — a node that loops over a collection may also implement
`INodeWithIteration` (`extractItems(inputs, config): unknown[]`, pure and
synchronous). The runtime detects it via the `isNodeWithIteration` type guard and
calls `extractItems` instead of relying on slug-based detection; it is the
designated dispatch point for future child-workflow execution. The manifest says
the same thing for the platform, which never sees a node's code: `buildManifest`
writes `iteration` on every node, `true` exactly when it has `extractItems`, and the
save check reads that instead of guessing a loop from its output names (PO-761). A
loop still names its outputs `item` and `done`, because the worker sends its records
and its result out of those two.

---

## Manifest Helpers

`extractManifest` / `extractManifests` pull the `INodeDescription` off node instances without executing them. Used by `integrations-nodes-core`'s build script to generate `dist/manifest.json`.

`rvnxx-nodes manifest` stops before writing anything when a node carries a name the registry would refuse on upload (PO-744), and names each one with its node, the field's path and the pattern. `nodeManifestProblems(descriptions)` is the same check as a function, returning those lines. The patterns are the registry schema's, exported as its text:

| Pattern | Applies to | Example |
| --- | --- | --- |
| `SLUG_PATTERN` | `outputs[].name`, `sourceFromConfig`, `fallback.name` | `not-found` — never `notFound` |
| `NAMESPACED_SLUG_PATTERN` | `slug`, a setting's `credentialType` | `core:http-request` |
| `SEMVER_PATTERN` | `version` | `1.2.0`, `1.2.0-beta.1` |
| `CONFIG_KEY_PATTERN` | `config[].key`, `dependsOn[]`, `showIf.key`, nested settings too | `postalCode` |

A setting's key may be camelCase; a port's name may not.

```ts
import { extractManifests } from '@revenexx/integrations-node-sdk';
import { NODES } from './index.js';

const manifests = extractManifests(NODES);
// → INodeDescription[]
```

---

## Publishing

The package is published to the public npm registry (`registry.npmjs.org`) under
the `@revenexx` scope. Releases are driven by [Changesets](https://github.com/changesets/changesets)
and triggered by a git tag — see [`versioning.md`](versioning.md) for the full
flow. In short:

```bash
npx changeset            # record the intended bump (patch/minor/major)
# main is protected — the version bump lands via a PR:
git switch -c release/next
npx changeset version    # bump package.json + CHANGELOG.md
git add -A && git commit -m "release: version packages" # -A also stages a first-time CHANGELOG.md
git push -u origin release/next   # open a PR → merge into main (CI `test` + 1 approval)
git switch main && git pull       # fast-forward to the merged version commit
npx changeset tag        # creates tag @revenexx/integrations-node-sdk@X.Y.Z (needs repo admin)
git push --follow-tags   # tag push runs .github/workflows/publish.yml → npm publish
```

The CI publish authenticates tokenlessly via OIDC trusted publishing (npmjs
trusts this repo's `publish.yml` workflow), so no secret is stored; nobody
publishes by hand.

---

## Consuming the Package

`@revenexx/integrations-node-sdk` lives on the default public npm registry, so no
`.npmrc` scope mapping or auth token is needed — just install it:

```bash
npm install @revenexx/integrations-node-sdk
```
