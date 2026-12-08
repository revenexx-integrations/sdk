---
feature: run-market
title: The market of the run a step belongs to
where:
  - INodeContext.run — what a node may know about the run it is a step of
  - runMarket — asking for the run's market
docs:
  - docs/overview.md
updated: 2026-12-08
---

# The market of the run a step belongs to

**The market of the run a step belongs to** decides which rows a node that works
per market reads and writes. A run is started for a market, such as Sweden, or
for none, and then it is global. A node that only knew the market in its
credential would need one credential and one workflow per market.

So the engine hands the run's market to every step, and a node asks for it
before it falls back to a market fixed anywhere else.

## Acceptance criteria

### AC-1 — A run for a market names it

- **Given** a run context whose run works for the market `se`
- **When** `runMarket` is asked
- **Then** `runMarket` answers `se`
- **And** whitespace around the code is not part of the answer
- **Because** a node sends the code on to a service as it is, and a header with a
  stray space names no market that exists
- verify: unit

### AC-2 — A global run names no market

- **Given** a run context whose run is global, or which says nothing about the run
- **When** `runMarket` is asked
- **Then** `runMarket` answers `null`
- **And** a blank code also answers `null`
- **Because** an engine deployed before the run's market and a global run look the
  same to a node; a node built on this answer behaves there as every node did before
  it could ask
- verify: unit

## Gaps

**Known**

- **Which market a run has is not this package's to promise.** Who may start a run
  for a market, and which market a retried or resumed run keeps, is promised by the
  engine in *integrations*, in its spec on runs, which no test here can reach.
- **Nothing here makes a node ask.** Which nodes use the run's market, and what wins
  when a node setting or a credential names another one, is a rule of each node
  package.

## Tickets

- [IN-187](https://linear.app/revenexx/issue/IN-187) — the run's market reaches the
  node, so one workflow serves every market it is started for
