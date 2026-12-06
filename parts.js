/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

function createPickerParts(selection, presets, registry, inline, picker) {
    const names = typeof selection === 'string' ? (Object.hasOwn(presets, selection) ? presets[selection] : presets[inline ? 'inline' : 'popup']) : selection;
    const parts = {};
    for (const name of Object.values(names || {})) {
        if (Object.hasOwn(registry, name)) parts[name] = new registry[name](picker);
    }
    return parts;
}

function callPickerParts(parts, method, ...args) {
    for (const part of Object.values(parts || {})) part[method]?.(...args);
}

module.exports = {createPickerParts, callPickerParts};
