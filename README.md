# kiro - Mirror Market (BUILD)

Folder name note: Windows does not allow `:` in paths, so `kiro: Mirror Market` is stored as `kiro - Mirror Market`.

Deadline: **4 December 2026, 2:00 PM PST / 5:00 PM EST**.

## Status: BUILD — research frozen 2026-11-22, build started 2026-11-23

## Folder map

- `01_DECISION/` — the frozen decision, addendum, prior-art register, injection candidates, archive-price feasibility, pitch and score. Read these first.
- `02_REFERENCE/` — the original idea file, idea-bank index, both takeaway corpora, 2026 logistics/submissions and credit plan.
- `03_COMPETITORS/` — full documentation for the highest-signal 2025 winners and 2026 submissions (collisions and steals).
- `04_BUILD/` — empty. The actual project code and `.kiro/` artifacts go here.

## The one-paragraph brief

A buyer-side secondhand-listing x-ray. Paste a listing; show what the PAGE HIDES — photo provenance, seller account age, comparable-sale prices, archived retail price history (Wayback), pressure language, removed fields. Every finding is a receipt with a source, never a bare score. Unknown is first-class; green means "no known red flags found", never "legit". Output includes a downloadable "what to ask the seller" card. Kiro mechanism: one generator hook proven firing on camera, deterministic engine, PBT, read-only MCP tools, Kiro feature table in the writeup.

## Do NOT headline (all occupied in 2025/2026)

Severity ghosts, trust scores, graveyards, one-engine-two-apps novelty, "risk with reasons" as the differentiator, configured-but-unfiring hooks.

## Build order

1. Repo hygiene + `.kiro/` foundation (public first commit, `.kiro` never gitignored)
2. Evidence contract + correctness properties first
3. Three pure signals + analyzer rendering on five preloaded listings
4. The hook and steering; generate the fourth signal THROUGH the hook on camera
5. Ghost DOM (DOM -> truth map) + receipts rail + seller-handoff card + Price Past timeline
6. Sub-3-minute video, Kiro feature table, writeup with prior-art citations

See `01_DECISION/BUILD_DECISION_ADDENDUM.md` and `01_DECISION/INJECTION_CANDIDATES.md` for the full rationale.

## Hook-generated signal row

| Feature | How | Why It Mattered |
| --- | --- | --- |
| Photo scope (hook-generated fourth signal) | `.kiro/hooks/generate-signal.json` fires on `.kiro/specs/photo-scope.signal.json` and emits analyzer + PBT test + registry entry | Proves the Kiro hook fires with a reviewer-checkable before/after artifact diff, not just a configured hook |
