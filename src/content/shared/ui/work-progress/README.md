# Work Progress

## Agents: shared presentation

- `WorkProgress` owns the Worker Monitor button, tooltip, keyboard focus, border, background, and internal padding in every host (toolbar, Auditor, Graph, and Monitor). Do not wrap it in another button or duplicate that chrome in host styles.
- Shared progress uses 5px vertical / 8px horizontal padding in all modes. Background work uses warm amber (`#ffedc7`); foreground uses a stronger red-orange (`#ffd2c2`), avoiding pink. Idle retains the existing light surface. No animated color changes or attention-grabbing hover fills.
- The component remains an inline-size container; its inner body switches from two rows to one at 560px. Keep button content valid phrasing elements and preserve truncation and the fixed-width track.
- The Worker Monitor toggle event belongs to this shared component's constants; the window listens to that contract without introducing a shared-to-toolbar dependency.
- Idle presentation clears the previous session label, counts, tooltip job details, and bar fill immediately; only `Idle` remains in the task row. Keep both rows mounted to avoid height changes. Retained registry snapshots remain available for diagnostics, but must not keep completed job details visible in this component.
- Worker Monitor renders progress components directly inside its sessions layout; no additional per-session bordered/padded wrapper.