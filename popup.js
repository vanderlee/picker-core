/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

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

function observePopupPosition(dialog, position, signal) {
    if (signal.aborted) return;
    const window = dialog.ownerDocument.defaultView;
    position();
    if (signal.aborted) return;

    if (window.ResizeObserver) {
        const observer = new window.ResizeObserver(position);
        observer.observe(dialog);
        signal.addEventListener('abort', () => observer.disconnect(), {once: true});
    }
    window.addEventListener('resize', position, {signal});
    window.addEventListener('scroll', position, {signal, capture: true});
}

module.exports = {placePopup, observePopupPosition};
