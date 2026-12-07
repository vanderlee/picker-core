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

There is no build step. Node.js users can import or require
`@vanderlee/picker-core`. For classic browsers, load `index.js` to expose
`PickerCore`. Browser modules can import `index.mjs`.

`observePopupPosition(dialog, position, signal)` positions an open dialog
immediately and refreshes it on size changes, viewport resizes, and scroll.
Abort the signal when removing the dialog to clean up its observers and listeners.

### Dialog controller

`PickerDialog` owns the host triggers, inline and popup panels, header and
footer, modal overlay, positioning, effects, and listener lifetimes. Supply a
host element, picker options, and a configuration with a CSS prefix, inline
mode, optional UI adapter, element resolver, and hooks. The picker supplies `label`, `targets`, `prepare`, `finish`, and `emit`.
Pass a parts plugin with an owner, presets, and a registry to let the
controller instantiate, mount, update, and disable the controls. The
plugin can override the default table renderer.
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
and payload translation stay with the picker.

Call `bindTriggers()` to manage host and button activation, keyboard shortcuts,
alternate-element triggers, and listener cleanup. A picker can supply a
keyboard matcher, a preferred control to focus, and a handler for input
changes. Set `popup.hostTrigger` to let the controller manage and restore the
host’s dialog ARIA attributes. Rebinding replaces the old listeners.

Use the controller’s `header()` and `footer()` for standard dismissal and
commit actions. The footer accepts extra picker controls and custom labels
and classes. `dispatchPickerEvent()` sends the picker’s existing DOM event
name and payload. `capturePickerPointer()` scopes pointer moves and completion
to one captured pointer and releases it when the session is aborted.

Set `parts.grid` to use CSS Grid. Core passes each part constructor its
allocated cell using the same zero-based position tuples as the table
layout. Optional `before` and `after` hooks receive the resolved part names
so a picker can place a header or footer around the grid.

Load the optional `@vanderlee/picker-core/style.css` before a picker’s theme
for shared overflow, title bar, action row, and keyboard focus rules.
Pickers can override these rules and set `--picker-core-focus-color`.
Set `popup.positionMode` to `fixed` for viewport positioning and
`popup.scrollable` for a scrollable panel.

Core passes a third argument, `{signal}`, to registered part constructors.
Use it for listeners or work scoped to the mounted panel. Core aborts the
signal on close, refresh, or destroy. The second argument is the grid cell
when the grid renderer is active.

`createAlternateOutput(document, options, {select, write})` resolves the
current `altField` and passes its targets to the picker’s writer. Use
`preview()` for live updates, `flushDeferred()` on close when live updates
are disabled, or `commit()` when the picker always writes the final value.
The optional selector adapter handles framework-specific selectors.

### Building a picker

ColorPicker, FontPicker, and GradientPicker use the same `picker-core-build`
command. Each picker pins a Picker Core Git tag and an esbuild version as development dependencies
and declares its source and distribution paths in `package.json` under
`pickerBuild`. Run `npm run build` in the picker checkout, then commit the
generated script and stylesheet. `npm run build:check` checks for stale output.

The generated assets contain Picker Core and its structural CSS. Consumers
can install and load a picker without installing Picker Core. The lockfiles resolve the Git tag to a commit.
Bundles built from the same Core runtime source share one controller runtime
when loaded in the same JavaScript realm.
