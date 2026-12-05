/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

function layoutTable(layout, renderCell) {
    var bitmap,
        x, y,
        width, height,
        columns,
        index,
        cell,
        html,
        w, h,
        colspan,
        walked;

    layout = layout.slice().sort(function (a, b) {
        if (a.pos[1] === b.pos[1]) {
            return a.pos[0] - b.pos[0];
        }
        return a.pos[1] - b.pos[1];
    });

    // Determine dimensions of the table
    width = 0;
    height = 0;
    for (const part of layout) {
        width = Math.max(width, part.pos[0] + part.pos[2]);
        height = Math.max(height, part.pos[1] + part.pos[3]);
    }

    // Initialize bitmap
    bitmap = [];
    for (x = 0; x < width; ++x) {
        bitmap.push([]);
    }

    // Mark columns which have layout assigned
    columns = [];
    for (const part of layout) {
        // mark columns
        for (x = 0; x < part.pos[2]; x += 1) {
            columns[part.pos[0] + x] = true;
        }
    }

    // Generate the table
    html = '';
    cell = layout[index = 0];
    for (y = 0; y < height; ++y) {
        html += '<tr>';
        x = 0;
        while (x < width) {
            if (typeof cell !== 'undefined' && x === cell.pos[0] && y === cell.pos[1]) {
                // Create a "real" cell
                html += renderCell(cell, x, y);

                for (h = 0; h < cell.pos[3]; h += 1) {
                    for (w = 0; w < cell.pos[2]; w += 1) {
                        bitmap[x + w][y + h] = true;
                    }
                }

                x += cell.pos[2];
                cell = layout[++index];
            } else {
                // Fill in the gaps
                colspan = 0;
                walked = false;

                while (x < width && bitmap[x][y] === undefined && (cell === undefined || y < cell.pos[1] || (y === cell.pos[1] && x < cell.pos[0]))) {
                    if (columns[x] === true) {
                        colspan += 1;
                    }
                    walked = true;
                    x += 1;
                }

                if (colspan > 0) {
                    html += '<td colspan="' + colspan + '"></td>';
                } else if (!walked) {
                    x += 1;
                }
            }
        }
        html += '</tr>';
    }

    return '<table cellspacing="0" cellpadding="0" border="0"><tbody>' + html + '</tbody></table>';
}

function placePopup(dialog, options) {
    const anchor = options.of;
    if (!anchor) return;
    const document = dialog.ownerDocument;
    const window = document.defaultView;
    const viewport = {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight};
    const target = anchor === window || anchor === document ? viewport : anchor.getBoundingClientRect();
    const bounds = options.within?.getBoundingClientRect?.() || viewport;
    const popup = dialog.getBoundingClientRect();
    const ratios = {left: 0, top: 0, center: 0.5, right: 1, bottom: 1};

    function alignment(value, axis, size) {
        const words = (value || 'center').trim().split(/\s+/);
        if (words.length === 1) {
            if (/^(top|bottom)/.test(words[0])) words.unshift('center');
            else words.push('center');
        }
        const word = words[axis];
        const match = /^(left|right|top|bottom|center)?([+-][\d.]+%?)?$/.exec(word);
        const offset = parseFloat(match?.[2]) || 0;
        return {ratio: ratios[match?.[1]] ?? 0.5, offset: match?.[2]?.endsWith('%') ? offset * size / 100 : offset};
    }

    const collisions = (options.collision || 'flip').split(/\s+/);
    const coordinates = ['left', 'top'].map((side, index) => {
        const dimension = index === 0 ? 'width' : 'height';
        const at = alignment(options.at, index, target[dimension]);
        const my = alignment(options.my, index, popup[dimension]);
        const collision = collisions[index] || collisions[0];
        const min = bounds[side];
        const max = min + bounds[dimension] - popup[dimension];
        const overflow = value => Math.max(min - value, 0) + Math.max(value - max, 0);
        let position = target[side] + at.ratio * target[dimension] - my.ratio * popup[dimension] + at.offset + my.offset;
        if (collision.includes('flip')) {
            const flipped = target[side] + (1 - at.ratio) * target[dimension] -
                (1 - my.ratio) * popup[dimension] - at.offset - my.offset;
            if (overflow(flipped) < overflow(position)) position = flipped;
        }
        return collision.includes('fit') ? Math.max(min, Math.min(max, position)) : position;
    });
    dialog.style.left = '0px';
    dialog.style.top = '0px';
    const origin = dialog.getBoundingClientRect();
    const position = {left: coordinates[0] - origin.left, top: coordinates[1] - origin.top};
    if (options.using) options.using.call(dialog, position);
    else {
        dialog.style.left = position.left + 'px';
        dialog.style.top = position.top + 'px';
    }
}

module.exports = {layoutTable, placePopup};
