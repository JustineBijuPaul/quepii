# Messaging sync model

`GET /v1/conversations/:id/messages` returns the newest page. `next_cursor` means older than that page, not newer than a timestamp.

Reconnect loads the latest page with no cursor and upserts by `message_id`. Older history uses the saved cursor after the page is applied.

Decrypt order inside a page is ascending `created_at`. Display order is newest at the bottom.

Inbound websocket `message.new` does not include the body. The client schedules a sync. `message.delivered` and `message.read` update one row through `applyReceipt`.

A sender's own row from the server is marked `sent` until a receipt event says otherwise. Inbound rows do not receive a tick.
