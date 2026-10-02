# Module 89 — Web Performance

## Status: PARTIAL

## Audit findings

- Large client chat page; no route-level code splitting
- Message list capped at 280px height; all loaded messages in DOM
- Double fetch on WS `message.new`

## Implemented

- Debounced sync after incremental WS apply  
- Chat layout uses flex + taller viewport  
- Render window of 120 messages (pagination for older)  
- `@quepii/tokens` for shared copy  
- `pnpm perf:client-budgets`  
- CI: web typecheck + client budgets  

## Core Web Vitals

**NOT VERIFIED** (no Lighthouse CI run this session).

## Bundle

`.next/static` size **NOT_TESTED** until production build artifact present.

## Known limitations

- No `next/dynamic` for CallOverlay/MediaViewer yet  
- No react-window library (simple slice windowing)  
- Service worker caching strategy unchanged  
