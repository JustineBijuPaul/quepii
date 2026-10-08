# Component architecture

Web primitives stay in `packages/ui`: `BrandMark`, `Button`, `TextField`, `Panel`. `Panel` accepts `wide` for the conversation.

`AppShell` in `apps/web/src/components/AppShell.tsx` is the signed-in frame: Chat, Connect, Devices, Settings, and a Dark / Light / System control stored in `localStorage` key `quepii_theme`.

Message sending, the outbox, encryption, and call state are unchanged. The shell does not own that state.
