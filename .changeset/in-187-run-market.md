---
"@revenexx/integrations-node-sdk": minor
---

A node can ask which market its run works for: `runMarket(ctx)` answers the run's market code (`de`, `se`), or `null` when the run is global or the engine does not say. The engine hands it over as `INodeContext.run.market`.
