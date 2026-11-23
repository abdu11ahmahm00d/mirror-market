---
inclusion: always
---

# Technical rules — Mirror Market

- Browser-only static site. TypeScript, HTML and CSS only. No backend runtime, no database, no auth.
- Code decides findings; the model only extracts claims. Rules use hard numbers and named decision rules.
- Finding shape: claim, source with snapshot, SHA-256 digest, categorical confidence, KNOWN/UNKNOWN/CONTRADICTORY.
- Compute digests with Web Crypto SubtleCrypto over canonical bytes. Verify mutation, then verify revert, before emitting a digest.
- Attention is the maximum tri-state rank and CONTRADICTORY dominates. Never show a safe or legit label.
- Tests use fast-check. A falsified property must change the product, not just turn red.