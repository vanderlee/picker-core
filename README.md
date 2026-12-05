# Picker Core

Dependency-free dialog primitives shared by the picker projects.

- `layoutTable(parts, renderCell)` returns a table as HTML. Each part has a
  zero-based `pos` tuple of `[column, row, columnSpan, rowSpan]`. The callback
  returns trusted table-cell markup and receives the part, column, and row.
- `placePopup(dialog, options)` positions a measurable DOM element against
  `options.of`, with optional `within` bounds. Use `my` and `at` for alignment,
  `collision` for flip or fit behavior, and `using` to apply coordinates yourself.
  Pass actual elements, a document, or a window for the anchor.

Run `npm test` to check layout and positioning.

Use `renderPartsTable(layout, parts, classPrefix)` for the standard picker
table. The layout maps names to position tuples. Only parts present in the
active parts map are rendered, with picker-prefixed container and padding
classes.

To refresh a picker bundle, check out the desired Picker Core revision and run
`node scripts/sync.js colorpicker ../colorpicker` or
`node scripts/sync.js fontpicker ../fontpicker` from this repository. The
generator reads the committed source and records its SHA in the output.

`observePopupPosition(dialog, position, signal)` positions an open dialog
immediately and refreshes it on size changes, viewport resizes, and scroll.
Abort the signal when removing the dialog to clean up its observers and listeners.
