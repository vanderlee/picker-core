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
