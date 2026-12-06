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

### Dialog controller

`PickerDialog` owns the host triggers, inline and popup panels, header and
footer, modal overlay, positioning, effects, and listener lifetimes. Supply a
host element, picker options, and a configuration with a CSS prefix, inline
mode, optional UI adapter, element resolver, and hooks. The picker supplies
`label`, `targets`, `prepare`, `render`, `repaint`, `finish`, and `emit`.
The finish hook applies the picker’s commit or rollback while its panel still
exists. The controller dispatches the lifecycle in order and removes the
panel after its close effect.

`PickerDragSession` handles press, move, release, and cancel for picker
controls. Keep one session per picker to prevent competing drags. Stop it
when disabling or closing the picker. `createPickerParts` resolves a parts
preset and instantiates its registered controls. `callPickerParts` invokes
optional lifecycle methods on those controls.

The optional jQuery UI adapter owns selector resolution, host key events,
positioning and effects, button decoration, and removal. Widget registration
and payload translation stay with the picker. The sync command also generates
the shared ColorPicker dialog styles from `dialog.css`, using its existing
CSS class prefix.
