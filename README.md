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
