# Pantry web style

Use the shared classes in `apps/web/src/app/globals.css` for new signed-in screens.

| Element | Standard |
| --- | --- |
| Page container | `.pantry-page` (72rem) for all main pages; add `.pantry-page-form` (48rem) for focused forms |
| Page gutters | Provided by `SignedInShell`; do not add another horizontal page gutter |
| Page title | `.pantry-page-title` (Georgia, 2.25–2.75rem) |
| Header to content | `.pantry-page-content` (1.5rem) |
| Major sections | 2rem between sections; 1rem between cards |
| Main actions | `.pantry-button-primary`, `.pantry-button-secondary`, `.pantry-button-destructive` |
| Dialog | `.pantry-dialog` (42rem); compact picker 36rem; long form 48rem |
| Dialog close | `.pantry-dialog-close`, with a visible “Close” label |
| Loading area | `.pantry-loading` with `role="status"` |

Keep the cream canvas, forest-green actions, serif titles, and warm terracotta accents. Recipe titles should sit below page titles in the type hierarchy.

For editable dialogs, route Close, Cancel, and Escape through the same close request. If a draft has changes, offer **Keep editing** and **Discard changes** before closing. Keep focus on the confirmation when it opens and return focus to the original control when it closes. Dialogs that only select existing items can close immediately.
