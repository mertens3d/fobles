# Runtime Settings

## Agents: tuning contracts

- Schema/types and defaults live in `runtime-settings.types.ts` and `runtime-settings.const.ts`; normalization, loading, and live storage observation live in `runtime-settings.ts`. Import types/constants directly; do not add re-export barrels.
- The Runtime Settings JSON editor uses the same normalizer and local `fobles-runtime-settings` object. New fields appear automatically when loading older stored objects.
- `structuralCache.maxUnvalidatedAgeHours`: positive safe-integer hours, default 168 (seven days). Runtime consumers convert hours to milliseconds through `getStructuralCacheMaxUnvalidatedAgeMs()`.
- `workerPool.backgroundIntertaskCooldownMs`: integer milliseconds from 0 through 2147483647, default 3000; zero disables the delay. Pool snapshots report the actual scheduled cooldown; shared progress shows `Cooldown` only for the affected background sessions, with normal task text restored on resumption. Active background/foreground progress uses muted warm backgrounds; idle keeps its existing styling.
- `ui.temporaryOffDurationMs`: positive integer milliseconds through 2147483647, default 30000. Ctrl+clicking the toolbar close button hides Fobles in the current document without changing persisted activation; it returns on refresh or timer expiry. Ordinary close/popup visibility changes remain persistent and cancel temporary restoration.
- Visibility applies to every Fobles window, including Worker Iframes. Hide rather than unmount running iframe hosts so UI visibility does not reload workers.
- A minimized History window restores when its trigger is clicked; an expanded window hides. Minimized windows can be dragged without losing their expanded restore geometry, but a subsequent minimize/restore or window registration recalculates their docking positions.
