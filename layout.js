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
    layout.forEach(function (part) {
        width = Math.max(width, part.pos[0] + part.pos[2]);
        height = Math.max(height, part.pos[1] + part.pos[3]);
    });

    // Initialize bitmap
    bitmap = [];
    for (x = 0; x < width; ++x) {
        bitmap.push([]);
    }

    // Mark columns which have layout assigned
    columns = [];
    layout.forEach(function (part) {
        // mark columns
        for (x = 0; x < part.pos[2]; x += 1) {
            columns[part.pos[0] + x] = true;
        }
    });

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

function renderPartsTable(layout, parts, classPrefix) {
    var cells = [];
    Object.keys(layout || {}).forEach(function (part) {
        if (parts[part]) cells.push({part: part, pos: layout[part]});
    });

    return layoutTable(cells, function (cell, x, y) {
        var classes = [classPrefix + '-' + cell.part + '-container'];
        if (x > 0) classes.push(classPrefix + '-padding-left');
        if (y > 0) classes.push(classPrefix + '-padding-top');

        return '<td class="' + classes.join(' ') + '"'
            + (cell.pos[2] > 1 ? ' colspan="' + cell.pos[2] + '"' : '')
            + (cell.pos[3] > 1 ? ' rowspan="' + cell.pos[3] + '"' : '')
            + ' valign="top"></td>';
    });
}

module.exports = {layoutTable, renderPartsTable};
