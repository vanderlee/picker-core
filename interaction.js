/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

function dragPickerPopup(panel, handle, containment, resolve, signal, enabled) {
    const {ownerDocument: document} = panel;
    const window = document.defaultView;
    let drag;
    const options = {signal};
    handle.addEventListener('pointerdown', event => {
        if (!enabled() || event.button !== 0 || event.target.closest('button, input, a')) return;
        const rect = panel.getBoundingClientRect();
        const style = window.getComputedStyle(panel);
        const left = rect.left + window.scrollX;
        const top = rect.top + window.scrollY;
        drag = {
            left, top, x: event.pageX, y: event.pageY, pointer: event.pointerId,
            originLeft: left - (parseFloat(style.left) || 0),
            originTop: top - (parseFloat(style.top) || 0)
        };
        handle.setPointerCapture(event.pointerId);
        event.preventDefault();
    }, options);
    handle.addEventListener('pointermove', event => {
        if (!enabled() || !drag || drag.pointer !== event.pointerId) return;
        let left = drag.left + event.pageX - drag.x;
        let top = drag.top + event.pageY - drag.y;
        let limits = Array.isArray(containment) ? containment : null;
        const bounds = containment === 'parent' ? panel.parentElement :
            containment === 'window' || containment === 'document' || limits ? null : resolve(containment);
        if (bounds || containment === 'window' || containment === 'document') {
            const rect = bounds?.getBoundingClientRect();
            const viewport = containment === 'window';
            const x = rect ? rect.left + window.scrollX : viewport ? window.scrollX : 0;
            const y = rect ? rect.top + window.scrollY : viewport ? window.scrollY : 0;
            const width = rect?.width ?? (viewport ? window.innerWidth : document.documentElement.scrollWidth);
            const height = rect?.height ?? (viewport ? window.innerHeight : document.documentElement.scrollHeight);
            limits = [x, y, x + width - panel.offsetWidth, y + height - panel.offsetHeight];
        }
        if (limits) {
            left = Math.max(limits[0], Math.min(limits[2], left));
            top = Math.max(limits[1], Math.min(limits[3], top));
        }
        panel.style.left = left - drag.originLeft + 'px';
        panel.style.top = top - drag.originTop + 'px';
    }, options);
    handle.addEventListener('lostpointercapture', () => { drag = null; }, options);
    signal.addEventListener('abort', () => {
        if (drag && handle.hasPointerCapture(drag.pointer)) handle.releasePointerCapture(drag.pointer);
        drag = null;
    }, {once: true});
}

function eventPoint(event) {
    const original = event.originalEvent || event;
    return original.touches?.[0] || original.changedTouches?.[0] || event;
}

class PickerDragSession {
    stop() {
        this.active?.abort();
        this.active = this.control = null;
    }

    bind(control, layer, width, height, {signal, enabled, update, finish}) {
        const document = control.ownerDocument;
        const window = document.defaultView;
        const consume = event => {
            event.stopImmediatePropagation();
            event.preventDefault();
        };
        const start = event => {
            if (this.active || !enabled()) return;
            const point = eventPoint(event);
            const rect = layer.getBoundingClientRect();
            const x = point.pageX - rect.left - window.scrollX;
            const y = point.pageY - rect.top - window.scrollY;
            if (!(x >= 0 && x < width && y >= 0 && y < height)) return;

            const session = new window.AbortController();
            this.active = session;
            this.control = control;
            const options = {signal: session.signal, passive: false};
            let previous = point;
            const move = event => {
                consume(event);
                const next = eventPoint(event);
                const last = previous;
                previous = next;
                update(next, last);
            };
            const end = event => {
                consume(event);
                this.stop();
                finish();
            };
            for (const type of ['mouseup', 'touchend', 'touchcancel']) document.addEventListener(type, end, options);
            for (const type of ['mousemove', 'touchmove']) document.addEventListener(type, move, options);

            consume(event);
            control.focus();
            if (!session.signal.aborted) update(point);
        };
        if (signal.aborted) return;
        signal.addEventListener('abort', () => {
            if (this.control === control) this.stop();
        }, {once: true});
        control.addEventListener('mousedown', start, {signal});
        control.addEventListener('touchstart', start, {signal, passive: false});
    }
}

module.exports = {dragPickerPopup, PickerDragSession, eventPoint};
