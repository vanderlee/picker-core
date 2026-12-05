/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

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

module.exports = {observePopupPosition};
