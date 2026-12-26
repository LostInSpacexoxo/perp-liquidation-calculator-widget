# Perpetual liquidation calculator 0.1.0

## Goal
Ship an offline-capable Web Component and iframe demo, a shared ESM calculator, and a keyless CLI and local snapshot server for the ten requested Siebly SDKs.

## Decisions
- Model one linear quote-margined position. Solve equity against maintenance plus a closing fee reserve. Cross adds available wallet collateral. Show distance from mark and clearly label estimates.
- Separate a self-contained browser bundle with illustrative fixtures from Node SDK imports. Use public SDK methods with default attribution. Identify missing metadata and failed reads explicitly.
- Serve static assets and validated, bounded market selections on loopback. Keep live exchange checks opt-in.

## Acceptance criteria
- All ten venues support BTC, ETH and SOL mappings. Offline and live modes support interactive long/short, isolated/cross, editable assumptions, tier changes, target PnL and visual price levels in both themes.
- CLI exposes calc, exchanges, snapshot and serve. Package installs on Node 20+ with ESM exports, executable, static files, usage and model limitations.
- No credentials, trading, raw exchange requests, telemetry or attribution changes.

## Test plan
Check numeric examples and edge cases, browser behavior and bundle isolation, CLI and HTTP responses, and real SDK requests against loopback fixtures. Run strict typecheck, lint, build, offline suite and packed install smoke tests. Verify the live test refuses to run without explicit opt-in. Do not call production during implementation.
