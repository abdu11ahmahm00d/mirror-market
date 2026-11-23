---
inclusion: always
---

# Repository structure — Mirror Market

- `04_BUILD/contracts/` — evidence contract and receipt types. Shared by every consumer.
- `04_BUILD/signals/` — registry plus pure signal analyzers. Generated signals join the generated registry list.
- `04_BUILD/fixtures/` — five labelled listing snapshots with explicit provenance.
- `04_BUILD/ui/` — DOM rendering, tokens, Ghost DOM, Price Past, seller handoff.
- `04_BUILD/mcp/` — read-only MCP server and tool definitions.
- `04_BUILD/tests/` — property suites, one per contract or signal.
- `.kiro/hooks/` and `.kiro/specs/` — generator hook and signal specs. Commit these; never gitignore them.
- `.kiro/steering/` — these rules. Keep them current when architecture changes.