# Stylesheets

All stylesheets are loaded through `app.scss`, in this order:

| File / folder                                                                               | What goes there                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_design_tokens.scss`                                                                       | Design tokens (`--eviz-*`): colors, tints, radii, shadows, font sizes, control heights. The only place for literal colors.                                                            |
| `_bootstrap_theme.scss`                                                                     | Bootstrap's CSS variables set from the tokens, so react-bootstrap's buttons, form controls, modals, dropdowns, popovers, tooltips and toasts match the shared look without overrides. |
| `_main.scss`                                                                                | Page-wide basics and utility classes.                                                                                                                                                 |
| `ui/`                                                                                       | Shared building blocks (`eviz-*` classes): cards, rows, buttons, inputs, badges, segmented controls (`_controls.scss`) and tables of records (`_data_table.scss`).                    |
| `app-shell/`, `left-panel/`, `right-panel/`, `canvas/`, `bottom-bar/`, `chatbot/`, `pages/` | Styles of one part of the UI, mostly the layout specific to it.                                                                                                                       |

## Rules of thumb

- Build new UI from the `eviz-*` building blocks first; write a stylesheet of its own only for its layout.
- Use tokens (`var(--eviz-accent)`, `var(--eviz-border)`, …) rather than literal values or Bootstrap's `--bs-*` variables.
  A tint of a color is a token mixed from it (`--eviz-accent-soft`), so it follows when the color changes.
- A value that is needed in more than one place becomes a token; a pattern that is needed in more than one part of
  the UI becomes a building block in `ui/`.
- Sizes go in steps of 0.125rem (2px).
