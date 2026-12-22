# @revenexx/integrations-node-sdk

## 3.9.0

### Minor Changes

- bc281e7: A node may declare a `tagline`: one line, about 80 characters, that tells it apart from its neighbours in the palette, as a `LocalizedString`. The studio shows it instead of the description where an author picks a node. The registry refuses the key on upload until it lists it.

## 3.8.0

### Minor Changes

- 88ede0a: A node can ask which market its run works for: `runMarket(ctx)` answers the run's market code (`de`, `se`), or `null` when the run is global or the engine does not say. The engine hands it over as `INodeContext.run.market`.

## 3.7.0

### Minor Changes

- a71d99d: A node may declare `keywords`: words an author might search for without knowing the node's name, such as "loop" or "Schleife" on an iterator, each as a `LocalizedString`. They are never drawn and are meant for the studio's palette search. The registry refuses the key on upload until it lists it.

## 3.6.0

### Minor Changes

- 51ae9a0: A node setting may be of type `date` or `datetime`, so the studio can offer a calendar instead of a text field. A `date` holds a day as `YYYY-MM-DD`, a `datetime` an ISO 8601 date-time with its offset. The registry refuses either on upload until it lists the two types.

## 3.5.0

### Minor Changes

- 7345fb8: `safeFetch` reports every answered request — address, request headers, status — to a reporter the host installs under `CREDENTIAL_USE_REPORTER_SYMBOL` (IN-146), so the worker can tell a credential the service refused from one it accepted. Without a reporter nothing changes, and the body of the answer is never read.

## 3.4.0

### Minor Changes

- dc5c265: A credential type's `tcp` network declaration may name a `portMapField`, which a VPN route fills with the relay port of every route of its connection to the same host — so FTP can reach a server behind a VPN connection, data connections included.

## 3.3.0

### Minor Changes

- 23b58d5: `toErrorOutput` names why a request failed. A `REQUEST_FAILED` whose cause carries a system error code now says it in its message — `fetch failed (ECONNRESET)`, or each distinct code once where several addresses were tried — and an error raised while looking a name up or connecting reads as its call and code, `getaddrinfo ENOTFOUND`, without the host or address its own message named. So a refused connection, a dropped one, a certificate problem and a name that did not resolve can be told apart in the run. Only codes are added; `code` and `status` are unchanged.

## 3.2.0

### Minor Changes

- a241097: A connection test can answer in the studio's language: `ICredentialTestResult.message` is a `LocalizedString` now, like every other text a package shows (PO-400). A credential type returns `{ de, en }` for its own sentence; a plain string keeps working, for a pass-through such as a thrown error's text. The base class's missing-field message and the OAuth "configuration valid" message carry both languages. Code that reads `result.message` as a `string` has to accept the map — the platform resolves it per language rather than flattening it.

## 3.1.0

### Minor Changes

- 908a688: An author-time resolver can keep an expensive result for the next call: `INodeAuthorContext.cache`, with `get` and `set` of JSON values (IN-82). The node runtime runs every `loadOptions`, `resolveConfigSchema` and `resolveOutputs` call in a fresh process, so a node's own memory never reached the second call — a settings dialog asking for a dropdown, a field set and the output ports did the same work three times. The store is optional and best-effort: it may be absent or miss, and a node reads it before doing the work, never instead of it. The runtime scopes it to the tenant, the node and its bundle.

## 3.0.0

### Major Changes

- 1bd530e: A redirect refused for anything but where it points has a code of its own, `BLOCKED_REDIRECT`, instead of `BLOCKED_ADDRESS`: one that would resend a request body to another origin, one that downgrades `https` to `http`, and one whose `Location` cannot be read. `BLOCKED_ADDRESS` stays the code of a refused target — a private or reserved address, a host that does not resolve, a port not on the run's list. Neither is retried. A node that ends its run on `BLOCKED_ADDRESS` and routes every other code now routes these three refusals.
  
  `Content-Type`, `Content-Encoding` and `Content-Language` no longer survive a redirect to another origin, and `headerCrossesOrigin` answers `false` for all three: they describe a body, and no body crosses an origin.
- 0fa28b2: `rvnxx-nodes manifest` stops the build when a node with several outputs has outputs a branch cannot tell apart — a fixed output without a name, two with the same name, a generated output whose fallback name repeats another output's, or two outputs named from the same setting — naming the node and the output, and writes no manifest. Up to 2.x the first three were a warning and the last two were not checked. To migrate, give every fixed output a unique `name`, every generated one a fallback name no other output uses, and each its own setting. `buildManifest` does not refuse such a node, and `outputWarnings` keeps its name.

### Minor Changes

- fafbbe6: The manifest says whether each node is a loop: `buildManifest` writes `iteration` on every node, `true` exactly when the node has `extractItems`, and `false` otherwise. It is derived from the code rather than declared, so the platform's save check and the worker recognise a loop by the same sign. The registry has to accept the key before a package built on this release can be registered.

## 2.1.0

### Minor Changes

- bf759b8: A node can ask whether a setting's placeholder found nothing in this record: `INodeContext.unresolvedSettings` and `wasUnresolved(ctx, path)` (IN-63). Such a setting arrives without a value, like one nobody configured; a list node checks before it drops an empty filter.

## 2.0.0

### Major Changes

- a495b07: The SDK now requires Node 22.19 or newer and sends through undici 8 (IN-62). `engines.node` rises from `>=20.3.0` to `>=22.19.0`, because undici 8 does not run on older Node; Node 20 has been end of life since April 2026. Nothing else in the API changes. A `FormData` body built with the runtime's `FormData` is copied into undici's own before it is sent, so forms and file uploads go out as `multipart/form-data` as before. A package that moves to this release should raise its own `engines` to `>=22.19.0`.

## 1.15.0

### Minor Changes

- ebcc7bc: A failed `safeFetch` says whether the request was sent (PO-808). When no hop of any attempt put a byte on the wire — a refused address before the lookup or at connect time, a lookup timeout, an unsendable header or URL, a credential bound to another origin, or a connection that was refused, unresolved, unreachable or timed out while connecting — the error carries `meta.sent = false`. The new `mayHaveBeenSent(err)` reads it, and answers `true` for everything else. Errors from the runtime stay `TypeError`s with their `cause` unchanged.

### Patch Changes

- ebcc7bc: `safeFetch` works on Node 26 again (IN-40). It sends through undici's own `fetch`, the one its guarded dispatcher belongs to, instead of the runtime's built-in `fetch` — Node 26 refused the SDK's undici 6 dispatcher and every request failed with `fetch failed`. A `fetch` a test puts in the global's place is still called instead, so package suites that stub `globalThis.fetch` keep working, and every answer is still the runtime's own `Response`.

## 1.14.0

### Minor Changes

- 77bc5ee: `safeFetch`'s `timeoutMs` now also bounds the answer's body, as a limit on how long it may go silent (IN-36). Up to the headers it is one budget per attempt, shared by the lookup and every redirect hop instead of starting again at each hop. Once the headers are in, each read of the body may wait `timeoutMs` for the next chunk: an answer that starts and then stalls ends as `NodeError('TIMEOUT')` in whatever reads it — `readArrayBuffer`, `readText`, `readJsonOrText` or the response's own `text()`/`json()` — and its connection is closed; until now it held the step until the run was cancelled. A download that keeps arriving is not cut off, however long it takes in total. A cancellation during the answer still ends it as the cancellation. The response `safeFetch` returns is now a copy of the runtime's, with the same status, headers and `url`. `timeoutConfigField`'s description says what the setting covers to the workflow author.
- f608870: New exports for a connection `safeFetch` does not make (PO-698). `guardedLookup(port, options)` is a socket lookup, shaped like `net.LookupFunction`, that judges every address a name resolves to by the rule `safeFetch` connects under: one private or reserved answer refuses the name with `BLOCKED_ADDRESS`, an address on the run's allow-list passes for its port, the refusal is logged for the operator, and an approved name answers every address so a socket can fall back from one to the next. The caller may choose the refusal's words (`refusal`), refuse listed addresses for a client a VPN route cannot carry (`unroutable`) and name the log line's noun (`noun`). `guardRelaxedForLocalDev()` is the `RVNXX_SSRF_ALLOW_PRIVATE` switch as every part of the guard reads it, announced once per process. `safeFetch`'s own dispatcher now runs on the same judgement; what it refuses and how it says so are unchanged. The switch's one-time warning now reads "allowing private/loopback targets for web requests and connections" instead of "fetch targets".
- e965f51: `rvnxx-nodes manifest` now stops when a node carries a name the registry would refuse on upload, before it writes `dist/manifest.json` (PO-744). That covers the slug, the version, a port's name, `sourceFromConfig` and fallback name, and a setting's key, `dependsOn`, `showIf` key and `credentialType`, nested settings included. Each refused value is printed with its node, the field's path and the pattern; until now such a package built, tested and previewed green and failed only on upload with a `422`. A port called `notFound` is the usual case: a setting may be camelCase, a port name must be kebab-case (`not-found`). This is an error rather than a warning, because the registry already refuses these names: none of the 364 nodes in the 25 node packages, checked against their local builds, trips it. The check is exported as `nodeManifestProblems`, and the four patterns as `SLUG_PATTERN`, `NAMESPACED_SLUG_PATTERN`, `SEMVER_PATTERN` and `CONFIG_KEY_PATTERN`, in the registry schema's own text.

## 1.13.0

### Minor Changes

- 36b4b0c: `safeFetch` judges the address a connection is about to use before the socket is opened, so a refused address gets no TCP or TLS handshake, and an open port and a closed one end in the same `BLOCKED_ADDRESS` (IN-28). Until now the connection was refused only once it stood, which let whoever controls a name's DNS tell open internal ports from closed ones. Requests go through a dispatcher of the SDK's own, which adds `undici` as a dependency, and a dispatcher installed as Node's global one — a proxy, or a custom CA or TLS settings — no longer carries `safeFetch`'s requests.

## 1.12.0

### Minor Changes

- 76555c1: A run can reach its own tenant's VPN routes (PO-828). The process hosting a run installs the exact `"<ip>:<port>"` pairs it may reach on `globalThis` under `Symbol.for('revenexx.ssrf.allowedTargets')` before any node bundle is loaded — `installAllowedTargets` does that once, `allowedTargets` reads it back, and `isAllowedTarget(ip, port)` answers for a caller with its own socket. `assertPublicUrl`, the connect-time check in `safeFetch` and every redirect hop let a private address through only when exactly that address and port are listed; the same address on another port, any other private address and a redirect off the listed target are refused as before, and a list that is absent, malformed or still writable allows nothing. A credential kind can declare which of its fields a VPN route replaces (`network` on `ICredentialDescription`, PO-829), a setting can pick a route (`type: 'vpn-route'` with `routeKind`, PO-831), a node receives it as a `ResolvedVpnRoute`, and the two failure codes are exported as `VPN_UNAVAILABLE` and `VPN_ROUTE_MISSING` (with `VpnErrorCode` and `isVpnErrorCode`). **`network`, `vpn-route` and `routeKind` are accepted by the registry only once integrations#406 is deployed**; until then a package declaring them is refused on upload. An allow-list entry may only name an RFC 1918 or IPv6 unique-local address.

## 1.11.0

### Minor Changes

- 6aa55de: A node with more than one output must name the one it took: `INodeResult.branch` is documented as required for such a node, because a result without it makes every output fire (PO-751). New exports: `isMultiPort` (more than one declared output — an `error` output counts — or an output marked `resolveOutputs`; a single output of any kind is one way out), `assertBranchNamed(node, result, config?)` for a node's own tests, `outputProblems`, `outputWarnings` and the type `IBranchedNodeResult`. A node with one output may still omit `branch`. Nothing breaks.
  
  `rvnxx-nodes manifest` now **warns** (the build continues; `buildManifest` is unchanged) when a node with several outputs has a fixed output without a `name`, two with the same `name`, or a generated output whose `fallback` name repeats a fixed one. From the next major version this is an error (PO-762). To fix it, give every fixed output a unique `name` and keep fallback names distinct from them.

## 1.10.0

### Minor Changes

- bf3f5a2: `safeFetch` can bind a request to the origin of the credential it carries: `credential: { origin }`. The request is then refused with `CREDENTIAL_ORIGIN` anywhere else, on the first hop and on every redirect, before the other host is looked up or sent anything, and wherever the secret sits: header, query, path or body. `crossOriginRedirect: 'strip'` lets a download follow its server to another host without any header it set (PO-688).

### Patch Changes

- 2d84927: A URL with a user name or password in it, as the address of a call or of a redirect, is refused with `INVALID_URL` before anything is sent, and the message quotes no part of it; so is an address that cannot be read as a URL at all, which the runtime refused with the whole string attached and which was then retried. Until now the runtime refused it with the whole URL in the message, password and query string included, and that message reached the error port. A token exchange that its endpoint refuses names the endpoint by origin and path only (PO-763).

## 1.9.1

### Patch Changes

- a9baae3: Built with TypeScript 7 (PO-803). The declarations now come as one `.d.ts` per module instead of a single bundled file, written by TypeScript 7's own compiler, because tsup's declaration build still needs the compiler API TypeScript 7 no longer ships. The API is unchanged: read with TypeScript 5.9, the old and the new declarations export the same 100 names with the same types, and the JavaScript is byte for byte the same. `dist/index.d.cts`, which no export pointed at, is gone.

## 1.9.0

### Minor Changes

- c56dee9: `safeFetch` refuses a redirect that would resend a request body to another origin: a 307 or 308, and a 301 or 302 on PUT, PATCH or DELETE, which keep their method and body as well (a POST still becomes a bodiless GET on 301/302/303). The call fails with `BLOCKED_ADDRESS` before the other host is looked up or sent anything, and is not retried. The same redirect on the same origin is still followed with its body, and one whose body is empty, or that has none, is followed to any origin. Before, the body, an OAuth client secret or customer data included, went to whatever host the redirect named. A node whose target moves a POST to another host now fails with a message naming that host.

## 1.8.1

### Patch Changes

- 2073fd7: `safeFetch` refuses a header value with a character the runtime will not send inside it (a C0 control character but the tab, DEL, or one beyond Latin-1), a header name that is not a token, and headers that are not a record or a list of pairs (`null` among them) as `INVALID_HEADER`, naming the header and not the value, before any request or DNS lookup and without retrying. The runtime's own refusal quoted the whole value — usually a key — and a node's error output carried it into the run history. A value with a line break only at either end is still sent, as before (PO-752).

## 1.8.0

### Minor Changes

- cd56d54: `safeFetch` no longer sends a key in a header of its own to another host when a redirect points there (PO-664). On a redirect to another origin it used to drop only `Authorization`, `Cookie` and `Proxy-Authorization`, so an `X-API-Key`, Brevo's `api-key`, Pipedrive's `x-api-token` or a header named in an HTTP Header Auth credential went along to the redirect target. Such a hop now keeps only `Accept`, `Accept-Encoding`, `Accept-Language`, `Content-Encoding`, `Content-Language`, `Content-Type`, `Idempotency-Key`, the conditional and range headers (`If-Match`, `If-None-Match`, `If-Modified-Since`, `If-Unmodified-Since`, `If-Range`, `Range`), `SOAPAction` and `User-Agent`, and drops every other header. The request body is still resent on a 307 or 308, to another origin too; that is PO-684. A redirect within the same origin keeps every header, as before.
  
  `headerCrossesOrigin(name)` says whether a header of that name is kept on such a hop. The list is by name, so a credential whose header name the author chooses — the HTTP Header Auth credential in core — should refuse a name it answers `true` for, or a key sent as, say, `User-Agent` crosses with the harmless headers.

## 1.7.0

### Minor Changes

- 1ae2adc: A package can declare the icon that marks its folder in the studio's palette, as `revenexx.icon` in its `package.json` beside `displayName` — a `lucide:<kebab-name>` such as `lucide:bell` (PO-640). It is meant for a package holding several services, such as Notifications, which has no one vendor logo for its folder; a package that is one vendor leaves it out and keeps its logo.
  
  `parsePackageMeta` returns it as `icon`, and `rvnxx-nodes manifest` stops the build when it is not a Lucide name, because the registry refuses such a package on upload. `packageIconProblem(icon)` gives that same verdict for other tooling.

## 1.6.0

### Minor Changes

- abef459: `IConfigField.accepts` says what a value mapped into a setting has to be, such as `'array'` for a setting that wants an earlier step's list. The editor uses it to point the author at the outputs that fit (PO-594).
  
  `IOutputField.label` names an output value for the author picking it in the editor, such as "Rechnungen" where the key is `invoices`.

## 1.5.1

### Patch Changes

- 332fea7: PO-408: a declared output value says what is inside it by naming its path.
  
  **`IOutputField` stays flat**, and that is now the decision rather than an
  accident. A value inside a record is declared beside the record under a dotted
  name: `counts` as `object` and `counts.added` as `number`. The studio offers
  that name as a path into the value and the worker resolves it as one, so the
  record a node emits must really be nested; a literal `"counts.added"` key is not
  reached.
  
  A nested member on `IOutputField` was weighed and set aside: the registry's
  manifest schema refuses any key beside `dataType` and `description`, and the
  studio reads nothing else, so it would have been three codebases changed for what
  a dotted name already buys.
  
  No type change, and nothing changes for an existing package. The manifest
  carrying a dotted name through as one name is now promised
  (`output-fields` AC-1). Declaring `counts.*` on compare-datasets, and recording
  why json-transform and set-fields cannot declare their author-configured paths,
  follows in *core*.
- fd11f46: The `icon` of a node, credential and template is documented as a Lucide name, `lucide:<kebab-name>`, which the studio draws as named; the README and overview examples use it (PO-566). No type changes.

## 1.5.0

### Minor Changes

- 2f00155: PO-537: a node package decides the order of its nodes inside a palette folder.
  
  **`INodeDescription.paletteOrder`** is an optional number: where a node stands
  inside its innermost palette folder, among the nodes of the same package, lower
  first. Nodes that declare one come before those that do not, and those that do
  not keep the order the package lists them in `NODES`. So a package that lists
  its main node first needs nothing at all; the field is for the case where the
  array order is not the palette order.
  
  The manifest already kept the order of `NODES`; that is now promised
  (`package-manifest` AC-11), because the registry reads it as the fallback. The
  field itself is carried as written, and nothing fills in a default (AC-12).
  
  Additive: no package has to set it, and an older registry ignores it. The
  registry and the palette start using it in *integrations* and
  *studio-integrations* under the same ticket.

## 1.4.2

### Patch Changes

- 17fb19a: PO-516: the release toolchain moves to Changesets CLI v3, and the action that drives it to v2.
  
  Nothing this package exports changes. The release is deliberate rather than a
  side effect: `publish.yml` runs only on `push: main`, so the one thing no pull
  request can check is whether the new action opens the "Version Packages" pull
  request as the GitHub App and pushes the protected release tag. An empty
  changeset would have taken that path away — the action returns on
  `All changesets are empty. Not creating PR` — and left PO-516 to roll out to
  eleven further repositories on the strength of a green PR that never exercised
  the release at all.

## 1.4.1

### Patch Changes

- db5ede8: PO-497: `maxBytesConfigField` says what the size cap is counted over.

  The description 1.4.0 shipped — _"The limit this package enforces applies above
  whatever is set here"_ — read worse in English than its German did, and neither
  half said the thing a workflow author needs before changing the number: the cap
  bounds one answer, not a run. It now says so, in both languages, and says plainly
  that a value above this package's own ceiling buys nothing.

  Wording only. The key, the default and the bounds are untouched, and no other
  setting changed.

## 1.4.0

### Minor Changes

- a91b03f: PO-497: two helpers stop handing back something the caller has to correct.

  **`timeoutConfigField`, `retryConfigFields` and `maxBytesConfigField` return a
  finished declaration.** `label` was a plain English string and there was no
  `description` at all, in a stack whose node packages require every field an
  author reads to carry a sentence and to be written in both languages — so a node
  that spread a helper unchanged broke that rule at the moment it used the thing
  built to help it. Every node package in the stack that reaches a host did — 74
  files across six of them as of this release. All four
  settings the three factories produce now carry `label` and `description` as
  `{ en, de }`. Nothing else about them changed: the keys, the defaults and the
  bounds are what they were, so upgrading is enough and no call site has to move.

  `maxBytesConfigField` was not named in the ticket and is included anyway — it
  sits three lines above the other two with the identical defect, and leaving it
  would have left the next caller one trap to walk into.

  **`ApiKeyCredential.credentialShape()` now defaults to the name
  `apiKeyField()` returns**, instead of always `{ apiKey }`. Overriding
  `apiKeyField()` alone used to change only which form field was _read_; `resolve()`
  went on emitting `apiKey`, so a credential whose form says `botToken` handed the
  node a blob it could not read the key out of, and a perfectly good token was
  refused as a bad credential. No node test can see this — the devkit seeds the
  _resolved_ blob and never calls `resolve()` — which is why it is fixed rather
  than documented.

  **This is a behaviour change, and the one case it alters is the broken one.** It
  changes what a subclass emits only where `apiKeyField()` is overridden and
  `credentialShape()` is not. All nine `ApiKeyCredential` subclasses in the stack
  override both — `core` (`token`), `deepl` (`authKey`), `pipedrive` (`apiToken`),
  `shipcloud` (`apiKey`) and `notifications` (`botToken` ×3, `webhookUrl` ×2) — so
  nothing in-tree moves. Two places read `apiKey` out of a resolved blob and
  neither is touched: `revenexx:api`, whose credential extends
  `SimpleValueCredential` and genuinely has a field of that name, and `shipcloud`,
  whose credential is an `ApiKeyCredential` that overrides both hooks and calls its
  field `apiKey` anyway. Released as a minor rather than a major on that evidence — a subclass outside this stack that renames its form
  field and relies on the `{ apiKey }` default would change, and that combination
  is the defect itself.

  The doc comment on `apiKeyField()` now says what it does _not_ do, and each
  config-field factory says what a node still has to supply: reading the configured
  value back out in `execute` and passing it to `safeFetch`.

## 1.3.0

### Minor Changes

- 5dca91b: The error shape and the `error` output every node package was building separately now
  live here: `NodeErrorOutput`, `toErrorOutput`, `errorResult`, `toErrorResult`,
  `httpErrorResult` and `errorPort`. It is the copy `integrations-nodes-core` has been
  carrying, with two deliberate changes: `status` is now taken from a `NodeError` only
  where it is a _finite_ number, so a `NaN` no longer reaches the author as an empty
  field; and `toErrorResult` / `httpErrorResult` take the port name as an optional second
  argument, so a node whose failure output is not called `error` no longer branches to a
  port it does not declare. `specs/error-handling.md` states the rule the shape exists
  under, which until now was written twice in two places that disagreed.

## 1.2.0

### Minor Changes

- 33ace6a: Judge the address a connection lands on, not only the one that was checked (PO-184).

  `assertPublicUrl` resolves a target's hostname and approves its addresses; the
  connection that follows resolves the name **again**, on its own. A DNS answer
  that differs the second time — public while the guard looks, private when the
  socket opens — walked past the guard. That is DNS rebinding, and in this product
  the workflow author supplies the URL _and_ the DNS behind it, so the usual
  precondition for it is met by default rather than by exception.

  `safeFetch` now judges that second answer too. While a hop is in flight it
  watches undici's `undici:client:connected` diagnostics channel for the host it is
  reaching, runs the same address ruling over the connected socket's peer address,
  and destroys the socket when it is private or reserved. The channel is published
  synchronously, before the request is written, so a refused target receives no
  request bytes — the refusal still surfaces as
  `NodeError('BLOCKED_ADDRESS', …, { status: 0 })`, and still is not retried.

  What this does not do: the TCP handshake — and for `https:` the TLS handshake —
  with the refused address has already completed when the connection is judged.
  Nothing of the request follows it, but a bare connection is observable to
  whoever aimed the call there. `specs/ssrf-guard.md` records that, and the
  worker's network egress policy remains the layer that does not depend on this
  code being right.

  Four things a consumer can observe, which is why this is not a patch:

  - A call that only got through by rebinding now throws. No consumer could have
    depended on that without depending on a bypass of a documented refusal.
  - The first `safeFetch` call installs a `diagnostics_channel` subscriber in the
    host process. It judges only the **host and port** a `safeFetch` call is
    currently reaching, so the worker's own connections to internal services are
    untouched — that promise has two tests of its own, one for another host and one
    for another port on the same host. What it cannot do is tell whose connection a
    socket is: the announcement names the target, not the caller. A connection
    somebody else opens to a target a call is reaching is judged too, and
    `specs/ssrf-guard.md` records that.
  - The subscriber logs one warning, once per process, if it is ever handed a
    message it cannot read — the shape of that message belongs to Node's bundled
    undici, and a rename would otherwise take this half of the guard away in
    silence. The suite now runs on every Node major `engines` claims for the same
    reason.
  - `RVNXX_SSRF_ALLOW_PRIVATE` now relaxes both halves. Without that the local
    stack would pass the check and then lose its sockets.

  Not a major, although the SemVer table would read "changed semantics" that way:
  the behaviour that disappears is behaviour `specs/ssrf-guard.md` always refused,
  and a security fix that every consumer has to opt into by hand is a security fix
  that does not arrive.

- 56c2957: Refuse an address unless a maintained classification calls it public (PO-183).

  `isBlockedAddress` decided what was public by classifying the address **by
  hand** — its own IPv4 and IPv6 parsers plus a list of range checks. That was a
  deliberate limitation when the guard shipped: the list covered the ranges that
  mattered most, and it was accurate about being incomplete. What it left out was
  reserved address space that read as public and would have passed — carrier-grade
  NAT `100.64.0.0/10`, multicast, the broadcast address, the documentation,
  benchmarking and future-use bands, IPv6 deprecated site-local, and the
  transitional ranges 6to4 `2002::/16`, Teredo `2001::/32` and NAT64
  `64:ff9b::/96`, each of which can carry a private IPv4 address inside an IPv6
  one, and every IPv6 band nobody has been allocated.

  The classification now comes from `ipaddr.js`, and the rule over it is stated the
  other way round: an address is refused **unless** it is public unicast. That is
  what makes the gap close for good rather than by one list getting longer —
  nobody has to remember which reserved range was left out, and a range the
  classification learns about later is refused without a change here.

  Being public unicast is _determined_, not defaulted to. Asked which special range
  an address is in, the classification answers "none" for space it has no range
  for, and unallocated space answers that way — so for IPv6, where most of the
  space is unallocated, the criterion is that the address also sits inside
  `2000::/3`, the block IANA has handed out. Without that, `1000::/4`, `4000::/2`,
  `8000::/1` and `fe00::/9` would all read as public.

  The forms that carry one version inside the other are judged on the address they
  carry rather than on the wrapper: IPv4-mapped `::ffff:a.b.c.d`, the deprecated
  IPv4-compatible `::a.b.c.d`, and the NAT64 well-known prefix `64:ff9b::/96` — the
  last because on an IPv6-only network with DNS64 it is what every IPv4-only host
  resolves to, so refusing the prefix whole would refuse them all. A private
  address behind any of them is still refused; a public one stays reachable. 6to4
  and Teredo are refused whole, being legacy transition rather than infrastructure.
  An address that cannot be parsed is still blocked.

  Two things a consumer can observe, which is why this is not a patch:

  - **Targets that used to be allowed now throw `BLOCKED_ADDRESS`.** Every one of
    them is in reserved, non-public address space; none is a host anybody can
    legitimately serve an API from. `2001:db8::/32` — the documentation prefix — is
    the case the test matrix used to assert was allowed, and it is now refused.
  - **The SDK has a runtime dependency for the first time.** `ipaddr.js` has no
    transitive dependencies and adds ~13.4 KB minified to a bundled workflow. That
    cost is the reason the classification is being handed over rather than extended:
    the alternative was keeping a parser and a range table correct here, in a
    package whose consumers cannot see it.

  What this does not change: which addresses are checked, or when. Both halves of
  the guard — the pre-flight ruling and the connected-socket judgement from PO-184
  — run the same ruling as before, so the refusals arrive at exactly the same
  points and in the same error shape. `RVNXX_SSRF_ALLOW_PRIVATE` still relaxes both.

  The residual is now mostly the dependency's vintage rather than our attention:
  `ipaddr.js` is pinned to an exact version, so a range the address registry sets
  aside inside the allocated block after that version was published reads as
  `unicast` until the pin moves forward. What is still kept by hand is the one
  constant above — the boundary of the allocated block — which fails the safe way
  (space allocated outside it reads as refused, costing reachability and not
  safety) but is nonetheless ours to move. `specs/ssrf-guard.md` records both as
  _Known_ gaps, in place of the _Undecided_ one this closes.

### Patch Changes

- 65796f3: `BaseCredential.postForm` now reads the token endpoint's answer through
  `readText` under a 1 MiB cap instead of a bare `res.text()` (PO-185), so an
  OAuth token exchange can no longer read an answer of any size into the worker.

  This is the half of PO-185 that the previous change did not close. `safeFetch`
  hands back a `Response`; reading it is the caller's job, so routing `postForm`
  through the guard bounded where the request could go and how long it could take,
  but not how much came back. It is the one answer in the package that no node's
  settings stand in front of — nobody chooses a cap for a credential resolve — and
  it is read on every first use and every refresh, in a worker every workflow
  shares.

  **An answer past the cap now fails** with `NodeError('RESPONSE_TOO_LARGE')`
  where it previously succeeded, and the same holds for a refusal: both branches
  read one string, and an error body from a token endpoint is the less predictable
  of the two. The figure is deliberately far below `DEFAULT_MAX_RESPONSE_BYTES` —
  an OAuth token response is a small JSON object, and even an `id_token` with a
  fat claim set is tens of kilobytes — and it is not a setting, because there is no
  node author and no workflow author in front of this call to offer it to. Nothing
  that ships today comes near it.

  The RFC 6749 §5.2 error extraction is unchanged: a failure still carries only
  `error` and `error_description`, never the raw body.

  Alongside it, `readArrayBuffer`'s `Content-Length` fast-reject now discards the
  body before it throws, so a refused answer releases its connection instead of
  leaving it held. That exit was the only one out of a read that did not — the
  streaming overrun cancels, and `safeFetch` already cancels a redirect body ahead
  of every throw path — and it was unreachable until now, because `res.text()`
  always consumed the body on its way to the same failure. Routing `postForm`
  through a capped read is what reaches it, on the call this changeset is about.

## 1.1.0

### Minor Changes

- 180f2d1: A setting nested inside another one is typed as a full setting (PO-436).

  `IConfigField.properties` and `IConfigField.items` were typed as
  `IConfigFieldBase`, which carries no `properties` and no `items` of its own — so a
  nested setting could not itself group or repeat. That is the ordinary case, not an
  exotic one: `items.type: 'object'` plus `items.properties` is the repeating row
  every mapping-style setting is built from, and it needed a cast (`as IConfigField`)
  to type-check. The base's own members (`options`, `default`, `required`,
  `description`, `showIf`) were always available on a nested setting; only the
  nesting stopped at one level. The manifest schema permits it and the platform's
  config walker reads nested fields as first-class, so the type was the only place
  saying otherwise.

  Both are now `IConfigField`. Additive: a node that declared the narrower shape
  still type-checks, and the casts written to get around it can go.

## 1.0.0

### Major Changes

- 44382c9: Add `ctx.state` — the tenant state store a workflow remembers between runs (PO-374).

  `INodeContext` gains a `state` property, typed by the new `INodeState`: id
  mappings (`mapping.get` / `mapping.put`), incremental watermarks (`cursor.get` /
  `cursor.set`), processed-once claims (`claim`) and change detection
  (`digest.unchanged` / `digest.set`). The runtime has provided these since the
  engine-side change landed; this makes them typed and discoverable for node
  authors.

  The role of a namespace decides when a write becomes visible — mappings and
  claims immediately, cursors and digests only once the run completes — so these
  are four operations rather than a generic get/set.

  Nodes name a namespace through a new `state-ref` config field type (with
  `stateRole` narrowing it to one of the four roles), not through a literal in
  `execute`: the editor gives the author a picker, and the engine only lets a node
  reach the namespaces its own config names.

  Additive for node authors. Anything that _implements_ `INodeContext` (test
  helpers, mock contexts) must now supply `state`.

  **Major, and therefore 1.0.0.** `state` is a required member on `INodeContext`,
  which `docs/versioning.md` puts under Major — and the pre-1.0 stance is to follow
  that matrix as if the leading zero were not there. A required member on a minor
  is the one combination the policy rules out, and making `state` optional to earn
  the smaller bump would mean every node author writing `ctx.state?.` for something
  the engine always supplies, while mock contexts kept compiling without it — the
  exact gap this changeset exists to announce. So the version follows the type
  rather than the other way round.

### Minor Changes

- 2698bb2: Add `showIf` — a setting that says when it applies (PO-410).

  `IConfigField` gains an optional `showIf`: another setting's `key`, an `op` from
  the shared comparison vocabulary, and the `value` to compare against. A node
  that has a **Source** select and a field only read under one of its choices now
  says so once in its manifest, instead of explaining it in prose under the field
  — which the author reads last, having already filled it in.

  ```ts
  { key: 'path', label: 'Path to the date', type: 'string',
    showIf: { key: 'source', op: 'equals', value: 'field' } }
  ```

  New exports beside it:

  - `OPERATORS` / `Operator` / `isOperator` / `takesValue` — the fourteen
    comparison words, which are the same ones a condition node offers an author.
    They were written for those nodes and lived in `integrations-nodes-core`; a
    settings condition needs the same list, so it moved here and the node package
    re-exports it. One vocabulary, three readers.
  - `evaluate(left, op, right)` — what each word means. The answer table in
    `src/operators.test.ts` is the canonical statement of it, and is what the two
    implementations outside this package (the editor drawing the field, the
    platform validator deciding whether to demand it) are checked against.
  - `settingApplies(field, config)` — whether a setting applies given what is
    filled in so far. A field with no condition always applies.

  Additive: a node that says nothing behaves exactly as before, and so does a
  reader of the manifest that does not know the key. **Minor**, not major —
  `showIf` is optional and nothing existing changes shape.

  Two limits worth knowing before reaching for it. The driving key must be a
  literal, the same rule `dependsOn` already carries, and the platform's manifest
  constraints refuse a condition against an `expressionAllowed` field. And the
  editor honours this only from the studio version that ships PO-410's second
  half; until then a conditioned field is simply drawn as it is today.

### Patch Changes

- 73268de: The behaviour this package has always had is now written down and held to it. Eleven
  feature specs state 94 promises across the egress guard, redirect following, the request
  budget, response reading, the retry primitive, the credential base classes, the manifest
  envelope, the shipped image files, and the three helpers that settle what a node
  declares. Every
  promise names a test that proves it, and `npm run spec:check` refuses a change that
  moves one without the other.

  **No shipped code changed in this release.** `dist/` is byte-for-byte what the previous
  version published; the diff is specs, the gate that enforces them, and the tests that
  carry the new tags. The version exists to mark the point from which a change to what
  this package promises its consumers cannot land silently — from here, a promise that
  moves brings its spec and its test with it, or the gate is red.

  Three tests were found to be passing for the wrong reason while binding them, and are
  fixed:

  - **The redirect-bypass test never exercised the address guard.** It redirected
    `https` → `http` at a private target, which trips the downgrade check first — and both
    paths throw `BLOCKED_ADDRESS`, which was all the test asserted. It stayed green with
    the address guard switched off entirely. The hop now stays on `https`, so only the
    guard can refuse it.
  - **`OAuth2AuthCodeCredential.resolve` with no refresh token** asserted only _that_ it
    rejected. Without the guard clause the resolve goes on to post a refresh carrying no
    token, which fails against the network anyway. It now asserts the reason.
  - **The manifest's "credentials are omitted when empty" promise** was bound to a test
    proving the opposite half. Emitting an empty block left it green.

  None of the three changes behaviour — they close holes in the proofs of behaviour that
  was already correct.

- 9e6b950: `BaseCredential.postForm` now goes through `safeFetch` instead of a raw `fetch`
  (PO-185), so the `assertPublicUrl` SSRF guard covers every OAuth token exchange
  the SDK offers — client-credentials, auth-code and refresh all funnel through it.
  The token endpoint is not a constant: it comes from `tokenUrl(config)`, i.e. from
  a value typed into a credential form, so without the guard a credential could
  post its client secret at an internal address.

  Three behaviour changes come with it.

  **A token endpoint that resolves to a private or reserved address now fails**
  with `NodeError('BLOCKED_ADDRESS')` where it previously completed. That is the
  point of the change, but it is a break for anyone pointing an OAuth credential at
  an internal STS — and there is no production opt-out: `safeFetch` exposes no
  `lookup` option, and `RVNXX_SSRF_ALLOW_PRIVATE` is local-development only. Both
  credentials that ship today are unaffected, because both take their host from a
  hardcoded public constant rather than from config
  (`login.microsoftonline.com` in `business-central`, `oauth.pipedrive.com` in
  `pipedrive`); only the tenant path segment is config-derived. A credential that
  does derive its _host_ from config should expect the guard to apply.

  A token exchange is now bounded by `DEFAULT_TIMEOUT_MS` in addition to
  `ctx.signal`.

  Redirects are followed manually with each hop re-checked and `Authorization`
  dropped across an origin boundary — which means a 301/302 answer to the POST is
  downgraded to a bodiless GET, per the usual redirect rules. Real token endpoints
  do not redirect.

## 0.18.1

### Patch Changes

- d80e235: Document that `INodeDescription.outputs` may be an empty array (PO-201). An
  empty array marks a **terminal node**: the path ends there and no edge may
  leave it — the mirror image of `inputs: {}` on a trigger. The canonical case is
  `StopAndErrorNode`, which always throws and therefore has no success path to
  wire; before this it declared a dummy port labelled "Never" purely to satisfy
  the manifest schema, which left a dead handle on the editor canvas.

  No type change: `outputs: IOutputPort[]` stays required and already accepted
  `[]`. The actual constraint lived in the Integrations node-manifest schema
  (`minItems: 1`), which has been relaxed on the server side; publishing a node
  with `outputs: []` requires that change to be deployed first.

## 0.18.0

### Minor Changes

- 26a52ef: Add an always-on SSRF guard to `safeFetch`. Requests to private, loopback,
  link-local or reserved targets (incl. the cloud metadata address) are now
  rejected with `NodeError('BLOCKED_ADDRESS')`, and redirects are followed
  manually with the guard re-checked on every hop (`NodeError('TOO_MANY_REDIRECTS')`
  past 5 hops). On a cross-origin hop the `Authorization`, `Cookie` and
  `Proxy-Authorization` headers are dropped, and an `https`→`http` downgrade is
  refused. A hostname that resolves to a private address no longer echoes the
  resolved IP back to the caller. Exports the new `assertPublicUrl` and
  `isBlockedAddress` helpers (the guard is always on and not caller-opt-outable —
  there is no public resolver override). Best-effort: a DNS-rebinding (TOCTOU) gap
  remains — see the README.

## 0.17.0

### Minor Changes

- d0f8625: Add optional `search` to `INodeAuthorContext` — the operator's type-to-search term for the option list being resolved. Set only for `loadOptions` calls; providers may use it server-side or to filter the returned options.

## 0.16.0

### Minor Changes

- 1edd7b3: Add optional `groups` to `INodeDescription`: a curated node-picker group path
  (localized labels, outermost first, max 4 levels), e.g.
  `[{ en: "Business Central" }, { en: "Sales Orders" }]`. The manifest CLI
  carries it verbatim; pickers without it keep deriving groups from the package
  and category.

## 0.15.0

### Minor Changes

- f51f001: Add response body size-cap + parsing helpers to the fetch module (PO-137): `readArrayBuffer`, `readText` and `readJsonOrText` enforce a hard byte cap (fast-reject on `Content-Length`, plus streaming enforcement since the header can be absent or lie), throwing `NodeError('RESPONSE_TOO_LARGE', …, { status })` on overrun. Adds `DEFAULT_MAX_RESPONSE_BYTES` (25 MiB) plus a `MAX_RESPONSE_BYTES` hard ceiling (100 MiB) that no per-node `maxBytes` can lift — enforced both in `maxBytesConfigField()`'s validation and at runtime in the `read*` helpers (via `clampResponseBytes`), mirroring `safeFetch`'s timeout clamp. `readJsonOrText` surfaces malformed JSON as `NodeError('RESPONSE_PARSE_ERROR', …, { status })` instead of a raw `SyntaxError`, keeping to the SDK error contract, and detects the JSON content type robustly (case-insensitive, `;`-parameters stripped, `+json` structured-syntax suffixes recognised, `application/jsonp` not mis-detected). These centralise the content-type sniffing previously duplicated across the HTTP/Upload/DeepL node sinks and guard the shared worker against a single oversized response exhausting its memory.
- bb3f945: Add a transport-agnostic retry/backoff primitive (PO-139): `withRetry`, `RetryableError`, `sleepWithSignal`, `backoffDelay`, `RetryPolicy` and `DEFAULT_RETRY_POLICY`, re-exported from the barrel. Connectors throw `RetryableError` (optionally carrying a server-dictated `retryAfterMs`) to opt an attempt into a retry; everything else is rethrown and terminal API errors modelled as values flow through unchanged. Backoff is exponential with full jitter, capped at `maxDelayMs`, and `Retry-After` takes precedence. The wait is abort-aware — cancelling the workflow (`ctx.signal`) stops the sleep and prevents any further attempt. No consumer changes; this is the shared mechanism connectors (BC/core/pipedrive) will adopt in follow-ups.

## 0.14.0

### Minor Changes

- 72aa7a0: Read the node package's bundle label from the `package.json` `revenexx` group (`revenexx.displayName`, e.g. `{ "revenexx": { "displayName": "Business Central" } }`). `parsePackageMeta` exposes it and the CLI warns when it is absent. The label is read directly from `package.json` by the integrations registry — it is not carried in the built manifest, so `buildManifest` takes no `displayName` argument and emits no `package` block.

## 0.13.0

### Minor Changes

- 936e807: Add image definitions to nodes, credentials, and templates. A new `IImage` type
  lets a package declare associated images (screenshots, logos, banners) via the
  optional `images?: IImage[]` field on `INodeDescription`, `ICredentialDescription`,
  and `ITemplateDescription`. The `rvnxx-nodes manifest` CLI now copies every
  declared image file into `dist/` (preserving its sub-path) so `npm pack` ships
  it automatically, warning — rather than failing — for declarations whose file is
  missing on disk.
- 983de47: Add the dynamic-node author-time contract (PO-143): config fields may set `dynamic` / `dependsOn` and the new `dynamic-schema` type; outputs may set `resolveOutputs`; and `INode` gains optional `loadOptions` / `resolveConfigSchema` / `resolveOutputs` resolvers (with `INodeAuthorContext`) that run in the node-runtime host at author time. All additions are optional and backwards-compatible.

## 0.12.1

### Patch Changes

- 859f577: docs: correct and expand the node-authoring examples in the README

## 0.12.0

### Minor Changes

- b662169: Add `safeFetch` helper with unified timeout (configurable, hard-capped at 120 s) and optional retry support. Exports `timeoutConfigField` and `retryConfigFields` factories for consistent node config declarations.

### Patch Changes

- b48f860: Update release process
