# Responsive chat layout

| Width | Behavior |
| --- | --- |
| Under 720px | Compact header, bubbles up to 78% of the row, composer pinned to the bottom with safe-area padding. |
| 720–899px | Same structure, navigation can wrap. |
| 900px and up | Chat column is the full workspace under the nav. Bubbles cap at 42rem. Header and composer stay fixed while the log scrolls. |

The chat page sets `qp-shell-main--chat` so the old centered panel padding is removed. Settings stay in a column of at most 720px.
