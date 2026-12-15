# Backtester contributor guide

## Reproduce

Use the [README](README.md) installs, then run `bun run --silent verify` for one JSON object. A nonzero exit means the audit failed. Run `bun run test` to include the engine suite, `bun run check` for TypeScript and `(cd ui && bun run check && bun run build)` for the application. No provider credentials are needed. The market example is opt-in and may consume API quota.

## Edit

- Keep shared calculations in `src/`, the Svelte app in `ui/` and runnable examples in `examples/`. Add a failing regression test before behavior changes.
- Use small index files, numbered children in workflow order and shared services in `_shared/`. Keep entry files under 71 lines and implementations under 251. Document any necessary exception on line one.
- Run `bun test tests/layout.test.ts` after edits. Keep the guard enabled.
- Update [validation notes](docs/acceptance/README.md) when evidence changes. Distinguish generated inputs, observed data, modeled fills and replay evidence. Record missing coverage explicitly.
- Keep keys, private snapshots, upstream caches and deployment settings out of Git. Push and deploy only with maintainer approval.
