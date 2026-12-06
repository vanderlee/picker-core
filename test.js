const assert = require('node:assert/strict');
const test = require('node:test');
const {layoutTable, placePopup} = require('./index.js');

test('renders rows, gaps and spanning cells without sorting the caller’s parts', () => {
    const parts = [{pos: [2, 1, 1, 1]}, {pos: [0, 0, 1, 2]}];
    const html = layoutTable(parts, ({pos}, x, y) => '<td rowspan="' + pos[3] + '">' + x + ',' + y + '</td>');
    assert.match(html, /<tr><td rowspan="2">0,0<\/td><td colspan="1"><\/td><\/tr><tr><td rowspan="1">2,1<\/td><\/tr>/);
    assert.deepEqual(parts.map(({pos}) => pos[0]), [2, 0]);
});

test('flips a popup at the viewport edge and reports coordinates relative to its origin', () => {
    const dialog = {
        style: {},
        ownerDocument: {defaultView: {innerWidth: 200, innerHeight: 100}},
        getBoundingClientRect: () => ({left: 5, top: 10, width: 40, height: 30})
    };
    const anchor = {getBoundingClientRect: () => ({left: 20, top: 80, width: 30, height: 15})};
    placePopup(dialog, {
        of: anchor, my: 'left top', at: 'left bottom', collision: 'flipfit',
        using(position) {
            assert.equal(this, dialog);
            assert.deepEqual(position, {left: 15, top: 40});
        }
    });
});

test('renders only active parts with picker-specific classes and spans', () => {
    const {renderPartsTable} = require('./index.js');
    const html = renderPartsTable({
        first: [0, 0, 1, 2],
        second: [1, 1, 2, 1],
        omitted: [0, 2, 1, 1]
    }, {first: {}, second: {}}, 'ui-fontpicker');
    assert.match(html, /class="ui-fontpicker-first-container" rowspan="2"/);
    assert.match(html, /class="ui-fontpicker-second-container ui-fontpicker-padding-left ui-fontpicker-padding-top" colspan="2"/);
    assert.doesNotMatch(html, /omitted/);
});

test('positions immediately and stops observing when the popup closes', () => {
    const {observePopupPosition} = require('./index.js');
    const window = new EventTarget();
    const controller = new AbortController();
    let positions = 0;
    let observed;
    let disconnected = false;
    window.ResizeObserver = class {
        observe(dialog) { observed = dialog; }
        disconnect() { disconnected = true; }
    };
    const dialog = {ownerDocument: {defaultView: window}};
    observePopupPosition(dialog, () => positions++, controller.signal);
    assert.equal(observed, dialog);
    assert.equal(positions, 1);
    window.dispatchEvent(new Event('resize'));
    assert.equal(positions, 2);
    controller.abort();
    assert.equal(disconnected, true);
    window.dispatchEvent(new Event('resize'));
    assert.equal(positions, 2);
});

test('resolves named parts and invokes only supported lifecycle methods', () => {
    const {createPickerParts, callPickerParts} = require('./index.js');
    const picker = {};
    const calls = [];
    function Part(owner) {
        assert.equal(owner, picker);
        this.disable = function (disabled) {
            assert.equal(this, parts.control);
            calls.push(disabled);
        };
    }
    const parts = createPickerParts('missing', {popup: ['control', 'missing', 'constructor']},
        {control: Part}, false, picker);
    assert.deepEqual(Object.keys(parts), ['control']);
    callPickerParts(parts, 'init');
    callPickerParts(parts, 'disable', true);
    assert.deepEqual(calls, [true]);
});

test('rebinding a host trigger releases old listeners and destroy restores its attributes', () => {
    const {PickerDialog} = require('./index.js');
    const host = new EventTarget();
    const attributes = new Map([['aria-expanded', 'mixed'], ['aria-controls', 'original']]);
    Object.assign(host, {
        ownerDocument: {defaultView: {AbortController}},
        getAttribute: name => attributes.get(name) ?? null,
        setAttribute: (name, value) => attributes.set(name, value),
        removeAttribute: name => attributes.delete(name)
    });
    const dialog = new PickerDialog(host, {showOn: 'click'}, {
        prefix: 'test-picker', popup: {hostTrigger: true}, hooks: {}
    });
    let opens = 0;
    dialog.open = () => { opens++; };
    dialog.bindTriggers();
    dialog.bindTriggers();
    host.dispatchEvent(new Event('click'));
    assert.equal(opens, 1);
    assert.equal(host.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(host.getAttribute('aria-expanded'), 'false');

    dialog.destroy();
    host.dispatchEvent(new Event('click'));
    assert.equal(opens, 1);
    assert.equal(host.getAttribute('aria-haspopup'), null);
    assert.equal(host.getAttribute('aria-expanded'), 'mixed');
    assert.equal(host.getAttribute('aria-controls'), 'original');
});

test('captured pointers ignore unrelated input and release on cancellation or teardown', () => {
    const {capturePickerPointer} = require('./index.js');
    const control = new EventTarget();
    let captured;
    Object.assign(control, {
        ownerDocument: {defaultView: {AbortController}},
        setPointerCapture(id) { captured = id; },
        hasPointerCapture(id) { return captured === id; },
        releasePointerCapture() { captured = undefined; }
    });
    const dispatch = (type, pointerId) => control.dispatchEvent(Object.assign(new Event(type), {pointerId}));
    const calls = [];
    const scope = new AbortController();
    const hooks = {signal: scope.signal, move: () => calls.push('move'), finish: done => calls.push(done)};
    capturePickerPointer(control, {pointerId: 4}, hooks);
    dispatch('pointermove', 3);
    dispatch('pointermove', 4);
    dispatch('pointercancel', 4);
    dispatch('lostpointercapture', 4);
    assert.deepEqual(calls, ['move', false]);
    assert.equal(captured, undefined);

    capturePickerPointer(control, {pointerId: 5}, hooks);
    scope.abort();
    dispatch('pointermove', 5);
    assert.deepEqual(calls, ['move', false]);
    assert.equal(captured, undefined);
});

test('grid parts receive their cells and run the shared lifecycle', () => {
    const {PickerDialog} = require('./index.js');
    const createElement = () => ({
        style: {}, children: [],
        append(element) { this.children.push(element); }
    });
    const owner = {};
    const calls = [];
    const session = new AbortController();
    function Field(picker, cell, {signal}) {
        assert.equal(signal, session.signal);
        assert.equal(picker, owner);
        assert.equal(cell.className, 'ui-example-field-container');
        assert.equal(cell.style.gridColumn, '2 / span 2');
        assert.equal(cell.style.gridRow, '3 / span 1');
        this.init = () => calls.push('init');
        this.update = () => calls.push('update');
        this.repaint = active => calls.push(active);
    }
    const host = {ownerDocument: {defaultView: {AbortController}, createElement}};
    const dialog = new PickerDialog(host, {parts: 'custom', layout: {field: [1, 2, 2, 1]}}, {
        prefix: 'example',
        parts: {owner, presets: {custom: ['header', 'field']}, registry: {field: Field}, grid: true,
            before: names => calls.push(...names), after: () => calls.push('footer')},
        hooks: {repaint: () => calls.push('mixed')}
    });
    dialog.panel = createElement();
    dialog.session = session;
    dialog.mountParts();
    dialog.repaintParts('active');
    assert.equal(dialog.panel.children[0].className, 'ui-example-grid');
    assert.deepEqual(calls, ['header', 'field', 'init', 'update', 'footer', 'active', 'mixed']);
});

test('alternate output resolves current targets and preserves each update phase', () => {
    const {createAlternateOutput} = require('./index.js');
    const first = {nodeType: 1};
    const second = {nodeType: 1};
    const options = {altField: ':visible', altOnChange: false};
    const writes = [];
    let visible = first;
    const output = createAlternateOutput({}, options, {
        select(selector) {
            assert.equal(selector, ':visible');
            return [visible];
        },
        write: targets => writes.push(targets)
    });
    output.preview();
    assert.deepEqual(writes, []);
    visible = second;
    output.flushDeferred();
    assert.deepEqual(writes, [[second]]);
    options.altField = first;
    options.altOnChange = true;
    output.preview();
    output.flushDeferred();
    output.commit();
    assert.deepEqual(writes, [[second], [first], [first]]);
    options.altField = null;
    output.commit();
    assert.equal(writes.length, 3);
});
