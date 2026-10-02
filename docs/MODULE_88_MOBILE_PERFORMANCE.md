# Module 88 — Mobile Performance

## Status: PARTIAL

## Audit findings

- Expo Router + single chat FlatList (no FlashList)
- Full sync on every `message.new` (pre-change)
- Voice/attachment receive was label-only
- Startup FSM already solid (`bootstrap.ts`)

## Implemented

- FlatList `initialNumToRender` / `windowSize` / `maxToRenderPerBatch` / `removeClippedSubviews`
- `applyInboundWsMessage` + 400 ms debounced sync
- Voice/attachment “Play” / “Open securely” (decrypt on device)
- Sound cleanup on unmount
- Theme from `@quepii/tokens`

## Benchmarks

Device Instruments / Flipper memory: **NOT VERIFIED**  
Budgets recorded in `docs/PERFORMANCE_BASELINES.md`

## Known limitations

- No FlashList  
- Call overlay still without RTCView  
- Cold-start timings not measured on physical devices  
- 5k–10k message lists NOT VERIFIED  
