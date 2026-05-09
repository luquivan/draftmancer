# WORKLOG — Pod Overview Feature

## Session: 2026-05-09

### Context
Fork of Senryoku/Draftmancer at luquivan/draftmancer.
Goal: implement Pod Overview — a post-draft view showing where every card went across all 8 seats.

### Architecture findings

**Data model (server-side `src/DraftLog.ts`):**
- `DraftLog.users` — per-user pick history in seat order (insertion order = seat order)
- `DraftLog.boosters` — all original boosters, flat array: `boosters[packNum * N + seatIndex]`
- `DraftPick.booster` — full booster state at time of pick (CardID[])
- `DraftPick.pick` — indices of picked cards in booster
- `DraftPick.packNum / pickNum` — pack and pick number

**Booster passing direction (from `DraftState.ts`):**
```ts
nextPlayer: idx += boosterNumber % 2 ? -1 : 1
```
- packNum even (0, 2): passes to higher seat index → `openedBySeat = (seat - pickNum + N) % N`
- packNum odd (1): passes to lower seat index → `openedBySeat = (seat + pickNum) % N`

**Client import path:**
- `@/*` resolves to `client/src/*` then `dist/types/src/*` (compiled type declarations)
- Server types are available as `@/DraftLog`, `@/CardTypes`, etc.

**Webpack alias:** No explicit `@/` alias in webpack.config.js — ts-loader resolves paths via client/tsconfig.json.

### Decisions

1. **Client-side computation** (no server changes): all data needed for pod flow already exists in DraftLog. Avoids server-side risk.
2. **Seat order from `Object.keys(draftLog.users)`**: consistent with `doDistributeBoosters` iteration order.
3. **Booster identity**: `draftLog.boosters[packNum * N + openedBySeat]` gives the original booster. Verified from `doDistributeBoosters` source.
4. **Card display**: reuse existing `CardImage.vue` component with `Card` type from `draftLog.carddata`.

### Baseline
- Build: OK (2 warnings, no errors)
- Tests: 3154 passing, 0 failing (PORT=3098)

### Files created/modified
- `client/src/PodFlowUtils.ts` — pod flow computation
- `client/src/components/PodOverview.vue` — visualization component
- `client/src/components/DraftLog.vue` — added "Pod Overview" tab

### Known limitations / pending
- `boosterNumber % 2` direction formula assumes standard 3-pack draft without custom booster settings that invert passing direction. If a set uses non-standard booster routing, `openedBySeat` may be wrong. Non-blocking for MVP.
- No server-side tracking: can't show undrafted cards per booster if discardRemainingCardsAt < boosterSize. Currently shows cards from original booster that don't appear in any pick.
- Pod Overview only shown for type === "Draft" (not Rochester, Winston, etc.)

### Final state — Fase 0 + Fase 1 complete

**Build**: OK — `npm run build-server` + webpack dev mode, 0 errors.
**Tests**: 3163 passing (3154 baseline + 9 new pod flow tests), 0 failing.
**Branch**: `feature/pod-view` pushed to `luquivan/draftmancer`.

**Commits en esta rama:**
1. `920408c4` — setup: add WORKLOG and verify local development baseline
2. `72b2e0dd` — feat: add pod flow computation utility
3. `3a5d94f1` — feat: add Pod Overview component
4. `f225dcbf` — feat: integrate Pod Overview into DraftLog view
5. `fdd9ae1a` — test: cover pod overview computation logic

**Archivos nuevos/modificados:**
- `client/src/PodFlowUtils.ts` — algoritmo de cómputo del pod flow (puro, sin side effects)
- `client/src/components/PodOverview.vue` — componente Vue con grid por pack, cartas por booster, panel de detalle
- `client/src/components/DraftLog.vue` — agregado toggle "Pod Overview" / "Player View"
- `test/podFlowUtils.ts` — 9 unit tests del algoritmo
- `WORKLOG.md` — este archivo

### Next steps (Phase 2)
- Rating Editor UI for custom set cards
- 17lands API auto-import for rated sets
