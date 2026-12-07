/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        if (typeof __PICKER_CORE_BUILD_ID__ === 'string') {
            const entry = Symbol.for('vanderlee-picker-core:' + __PICKER_CORE_BUILD_ID__);
            module.exports = root[entry] ??= factory();
        } else {
            module.exports = factory();
        }
    } else {
        const entry = Symbol.for('vanderlee-picker-core');
        root[entry] ??= factory();
        root.PickerCore = root[entry];
    }
}(globalThis, function () {
    'use strict';

    // layout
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

    // popup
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

    // observe-position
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

    // interaction
    function capturePickerPointer(control, event, {signal, move, finish}) {
        if (signal.aborted) return;
        const id = event.pointerId;
        const controller = new control.ownerDocument.defaultView.AbortController();
        const options = {signal: controller.signal};
        const release = () => {
            if (controller.signal.aborted) return;
            controller.abort();
            signal.removeEventListener('abort', release);
            if (control.hasPointerCapture(id)) control.releasePointerCapture(id);
        };
        control.setPointerCapture(id);
        signal.addEventListener('abort', release, {once: true});
        control.addEventListener('pointermove', next => {
            if (next.pointerId === id) move(next);
        }, options);
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            control.addEventListener(type, next => {
                if (next.pointerId !== id) return;
                release();
                finish(type === 'pointerup', next);
            }, options);
        }
        return release;
    }

    function dragPickerPopup(panel, handle, containment, resolve, signal, enabled) {
        const {ownerDocument: document} = panel;
        const window = document.defaultView;
        let drag;
        const options = {signal};
        handle.addEventListener('pointerdown', event => {
            if (drag || !enabled() || event.button !== 0 || event.target.closest('button, input, a')) return;
            const rect = panel.getBoundingClientRect();
            const style = window.getComputedStyle(panel);
            const left = rect.left + window.scrollX;
            const top = rect.top + window.scrollY;
            drag = {
                left, top, x: event.pageX, y: event.pageY,
                originLeft: left - (parseFloat(style.left) || 0),
                originTop: top - (parseFloat(style.top) || 0)
            };
            capturePickerPointer(handle, event, {
                signal, move, finish: () => { drag = null; }
            });
            event.preventDefault();
        }, options);
        function move(event) {
            if (!enabled() || !drag) return;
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
        }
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

    // parts
    function resolvePickerParts(selection, presets = {}, inline) {
        if (typeof selection !== 'string') return Object.values(selection || {});
        return Object.values((Object.hasOwn(presets, selection) ? presets[selection] :
            presets[inline ? 'inline' : 'popup']) || {});
    }

    function instantiatePickerParts(names, registry, picker, containerFor, context) {
        const parts = {};
        for (const name of names) {
            if (Object.hasOwn(registry, name)) {
                parts[name] = context ? new registry[name](picker, containerFor?.(name), context) :
                    new registry[name](picker);
            }
        }
        return parts;
    }

    function createPickerParts(selection, presets, registry, inline, picker) {
        return instantiatePickerParts(resolvePickerParts(selection, presets, inline), registry, picker);
    }

    function callPickerParts(parts, method, ...args) {
        for (const part of Object.values(parts || {})) part[method]?.(...args);
    }

    function resolvePickerTargets(document, value, select) {
        if (!value) return [];
        const targets = typeof value === 'string' ?
            select?.(value) ?? document.querySelectorAll(value) : value;
        if (!targets) return [];
        if (targets.nodeType || targets === document.defaultView) return [targets];
        return Array.from(targets);
    }

    function createAlternateOutput(document, options, {select, write}) {
        const targets = () => resolvePickerTargets(document, options.altField, select);
        const commit = () => {
            const current = targets();
            if (current.length) write(current);
        };

        return {
            targets,
            commit,
            preview() {
                if (options.altOnChange) commit();
            },
            flushDeferred() {
                if (!options.altOnChange) commit();
            }
        };
    }

    // dialog
    const popupStacks = new WeakMap();
    let nextDialogId = 0;

    class PickerDialog {
        constructor(host, options, {prefix, inline, adapter, hooks, resolve, parts, popup = {}}) {
            this.host = host;
            this.document = host.ownerDocument;
            this.window = this.document.defaultView;
            this.options = options;
            this.prefix = prefix;
            this.inline = inline;
            this.adapter = adapter;
            this.hooks = hooks;
            this.partsPlugin = parts;
            this.popup = popup;
            this.resolve = resolve;
            this.initiallyDisabled = host.disabled;
            this.lifetime = new this.window.AbortController();
            this.opened = false;
            this.closing = false;
            this.panel = this.button = this.image = this.overlay = null;
        }

        uses(option, name) {
            return String(this.options[option] || '').split(/\s+/).some(value =>
                value === name || value === 'all' || value === 'both');
        }

        create(tag, classes, text) {
            const element = this.document.createElement(tag);
            element.className = classes;
            if (text != null) element.textContent = text;
            return element;
        }

        listenToHostKey(type, handler) {
            const {signal} = this.lifetime;
            if (this.adapter?.listenForHostKey) this.adapter.listenForHostKey(type, handler, signal);
            else this.host.addEventListener(type, handler, {signal});
        }

        bindTriggers() {
            if (this.lifetime.signal.aborted) return;
            this.clearTriggers();
            this.triggerListeners = new this.window.AbortController();
            const {signal} = this.triggerListeners;
            const {host, popup} = this;
            const toggle = (name, event) => {
                if (this.opened && this.uses('hideOn', name)) this.close(false, {event});
                else this.open(false, event);
            };
            if (this.uses('showOn', 'focus')) host.addEventListener('focus', event => {
                if (popup.toggleOnFocus) toggle('focus', event);
                else this.open(false, event);
            }, {signal});
            if (this.uses('hideOn', 'focus')) host.addEventListener('focusout', event => {
                const inside = this.panel?.contains(event.relatedTarget) || this.button?.contains(event.relatedTarget);
                if (!(popup.keepFocusWithin || this.options.modal) || !inside) this.close(false, {event});
            }, {signal});
            if (this.uses('showOn', 'click')) host.addEventListener('click', event => toggle('click', event), {signal});
            if (popup.hostTrigger) this.bindHostTrigger();
            if (this.hooks.keyboardTrigger) host.addEventListener('keydown', event => {
                if (event.defaultPrevented || event.isComposing || !this.hooks.keyboardTrigger(event)) return;
                event.preventDefault();
                this.open(false, event);
                this.focusFromTrigger('keyboard', event);
            }, {signal});
            if (this.hooks.hostInput) host.addEventListener('input', this.hooks.hostInput, {signal});
            if (this.uses('showOn', 'button')) this.bindTriggerButton(toggle, signal);
            if (this.uses('showOn', 'alt')) {
                if (popup.delegateTargets) {
                    this.document.addEventListener('click', event => {
                        if (this.hooks.targets().some(field => field.contains(event.target))) toggle('alt', event);
                    }, {signal});
                } else {
                    for (const field of this.hooks.targets()) {
                        field.addEventListener('click', event => toggle('alt', event), {signal});
                    }
                }
            }
        }

        bindHostTrigger() {
            const names = ['aria-haspopup', 'aria-expanded', 'aria-controls'];
            if (this.popup.readOnlyHost && 'readOnly' in this.host) names.push('readonly');
            this.hostTriggerAttributes = new Map(names.map(name => [name, this.host.getAttribute(name)]));
            this.host.setAttribute('aria-haspopup', 'dialog');
            if (names.includes('readonly')) this.host.readOnly = true;
            this.syncTrigger(this.opened);
        }

        bindTriggerButton(toggle, signal) {
            const {host, options, popup} = this;
            const label = options.buttonText || this.hooks.label('button');
            const labeled = popup.labelButton;
            if (options.buttonImage) {
                this.image = this.create('img', labeled ? '' : options.buttonClass || '');
                this.image.src = options.buttonImage;
                this.image.alt = labeled ? '' : label;
                if (!labeled) this.image.title = label;
            }
            const activate = event => {
                if (options.disabled) return;
                toggle('button', event);
                if (event.detail === 0) this.focusFromTrigger('button', event);
            };
            if (options.buttonImageOnly && this.image && !labeled) {
                this.button = this.image;
                this.button.tabIndex = 0;
                this.button.setAttribute('role', 'button');
                this.button.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        activate(event);
                    }
                }, {signal});
            } else {
                const classes = labeled ? [popup.buttonClass, options.buttonClass].filter(Boolean).join(' ') : '';
                this.button = this.create('button', classes);
                this.button.type = 'button';
                if (this.image) this.button.append(this.image);
                if (labeled) {
                    this.button.setAttribute('aria-label', label);
                    if (!options.buttonImageOnly || !this.image) this.button.append(label);
                } else if (!this.image) {
                    this.button.innerHTML = options.buttonText || '';
                }
                this.adapter?.buttons?.(this.button);
            }
            this.button.setAttribute('aria-haspopup', 'dialog');
            this.syncTrigger(this.opened);
            host.after(this.button);
            this.button.addEventListener('click', activate, {signal});
            this.hooks.triggerCreated?.();
        }

        focusFromTrigger(source, event) {
            const focus = this.hooks.triggerFocus?.(source, event);
            if (focus && !focus.disabled) focus.focus();
        }

        syncTrigger(opened) {
            const trigger = this.trigger;
            trigger?.setAttribute('aria-expanded', String(opened));
            if (!this.popup.hostTrigger) return;
            if (opened && this.panel) {
                this.panel.id ||= this.prefix + '-' + ++nextDialogId;
                this.host.setAttribute('aria-controls', this.panel.id);
            } else {
                this.host.removeAttribute('aria-controls');
            }
        }

        clearTriggers() {
            this.triggerListeners?.abort();
            if (this.button) this.remove(this.button);
            this.button = this.image = null;
            for (const [name, value] of this.hostTriggerAttributes ?? []) {
                if (value === null) this.host.removeAttribute(name);
                else this.host.setAttribute(name, value);
            }
            this.hostTriggerAttributes = null;
        }

        mount() {
            this.session = new this.window.AbortController();
            this.dragEnabled = false;
            const {inline, prefix, options} = this;
            const frame = !inline || options.inlineFrame;
            this.panel = this.create('div', [
                'picker-core-panel',
                !inline && this.popup.scrollable ? 'picker-core-scrollable' : '',
                'ui-' + prefix,
                'ui-' + prefix + (inline ? '-inline' : '-dialog'),
                frame ? 'ui-dialog ui-widget ui-widget-content ui-corner-all' : '',
                prefix + (this.adapter ? '-themed' : '-native')
            ].filter(Boolean).join(' '));
            if (inline) {
                if (this.popup.appendInline) this.host.append(this.panel);
                else this.host.replaceChildren(this.panel);
            }
            else {
                this.panel.style.display = 'none';
                this.panel.style.position = this.popup.positionMode || 'absolute';
                this.panel.setAttribute('role', 'dialog');
                this.panel.setAttribute('aria-label', this.title);
                if (options.modal) {
                    this.panel.setAttribute('aria-modal', 'true');
                    this.panel.tabIndex = -1;
                }
                this.document.body.append(this.panel);
            }
            if (this.partsPlugin) this.mountParts();
            this.hooks.render?.(this.panel);
        }

        mountParts() {
            const {owner, presets, registry, render, grid, before, after} = this.partsPlugin;
            const names = resolvePickerParts(this.options.parts, presets, this.inline);
            before?.(names);
            const containerFor = grid ? this.gridContainers() : null;
            const context = {signal: this.session.signal};
            const parts = instantiatePickerParts(names, registry, owner, containerFor, context);
            owner.parts = parts;
            if (render) {
                render(this.panel, parts);
            } else if (!grid) {
                const template = this.document.createElement('template');
                template.innerHTML = renderPartsTable(this.options.layout, parts, 'ui-' + this.prefix);
                const table = template.content.firstElementChild;
                if (this.options.inlineFrame) table.classList.add('ui-dialog-content', 'ui-widget-content');
                this.panel.append(table);
            }
            this.callParts('init');
            this.callParts('update');
            after?.(names);
            if (this.options.disabled) this.setDisabled(true);
        }

        gridContainers() {
            const prefix = 'ui-' + this.prefix;
            const grid = this.create('div', prefix + '-grid');
            this.panel.append(grid);
            return name => {
                const cell = this.create('div', prefix + '-' + name + '-container');
                const position = this.options.layout?.[name];
                if (position) {
                    const [column, row, columns, rows] = position;
                    cell.style.gridColumn = (column + 1) + ' / span ' + columns;
                    cell.style.gridRow = (row + 1) + ' / span ' + rows;
                }
                grid.append(cell);
                return cell;
            };
        }

        callParts(method, ...args) {
            callPickerParts(this.partsPlugin?.owner.parts, method, ...args);
        }

        repaintParts(...args) {
            this.callParts('repaint', ...args);
            this.hooks.repaint?.(...args);
        }

        get title() {
            return this.options.title || this.hooks.label('title');
        }

        header({closeLabel, nativeButton = false, drag} = {}) {
            const header = this.create('div', 'ui-dialog-titlebar ui-widget-header ui-corner-all ui-helper-clearfix');
            if (nativeButton || !this.adapter) header.classList.add('picker-core-titlebar');
            const title = this.create('span', 'ui-dialog-title');
            if (nativeButton) title.textContent = this.title;
            else title.innerHTML = this.title;
            header.append(title);
            if (!this.inline && this.options.showCloseButton) {
                const close = this.create(nativeButton ? 'button' : 'a', 'ui-dialog-titlebar-close ui-corner-all');
                if (nativeButton) {
                    close.type = 'button';
                    close.textContent = closeLabel || 'Close';
                } else {
                    close.href = '#';
                    close.setAttribute('role', 'button');
                    close.setAttribute('aria-label', this.hooks.label('close') || 'Close');
                    close.append(this.create('span', 'ui-icon ui-icon-closethick', 'close'));
                }
                close.addEventListener('mouseenter', () => close.classList.add('ui-state-hover'));
                close.addEventListener('mouseleave', () => close.classList.remove('ui-state-hover'));
                close.addEventListener('focus', () => close.classList.add('ui-state-focus'));
                close.addEventListener('blur', () => close.classList.remove('ui-state-focus'));
                close.addEventListener('click', event => {
                    event.preventDefault();
                    if (!this.options.disabled) this.close(this.options.revert, {event});
                });
                header.append(close);
            }
            this.panel.prepend(header);
            if (!this.inline && this.options.draggable) {
                this.dragEnabled = true;
                header.classList.add('picker-core-drag-handle');
                if (!drag || drag(this.panel, header, this.options) === false) {
                    dragPickerPopup(this.panel, header, this.options.containment, this.resolve, this.session.signal,
                        () => !this.options.disabled);
                }
            }
            return header;
        }

        footer(content, {className = 'ui-dialog-buttonpane ui-widget-content', flat = false, text = false} = {}) {
            const footer = this.create('div', className);
            if (flat || !this.adapter) footer.classList.add('picker-core-actions');
            if (content) footer.append(content);
            if (!this.inline) {
                const actions = flat ? footer : this.create('div', 'ui-dialog-buttonset picker-core-action-group');
                for (const [name, cancel] of [['cancel', true], ['ok', false]]) {
                    if (cancel && !this.options.showCancelButton) continue;
                    const button = this.create('button', 'ui-' + this.prefix + '-' + name);
                    button.type = 'button';
                    if (text) button.textContent = this.hooks.label(name);
                    else button.innerHTML = this.hooks.label(name);
                    button.addEventListener('click', event => this.close(cancel, {event}));
                    actions.append(button);
                }
                if (!flat) footer.append(actions);
            }
            this.panel.append(footer);
            this.adapter?.buttons?.(footer);
            return footer;
        }

        get trigger() {
            return this.popup.hostTrigger ? this.host : this.popup.trigger?.() || this.button;
        }

        open(initial = false, event) {
            if (this.opened || this.opening || this.restoringFocus || this.lifetime.signal.aborted ||
                (!initial && (this.options.disabled || this.hooks.canOpen?.() === false))) return;
            this.opening = true;
            this.previousFocus = this.document.activeElement;
            try {
                this.hooks.prepare();
                if (this.lifetime.signal.aborted) return;
                this.mount();
                if (this.lifetime.signal.aborted) return;
                if (!this.inline) this.openPopup();
                if (this.lifetime.signal.aborted) return;
                this.opened = true;
                this.syncTrigger(true);
                if (!this.inline) {
                    const initialFocus = this.popup.focus?.(this.panel) || (this.options.modal ? this.panel : null);
                    initialFocus?.focus();
                }
                if (!initial) {
                    this.hooks.emit('open', event);
                    if (this.opened && !this.closing) this.repaintParts();
                }
            } catch (error) {
                this.teardown();
                this.opened = false;
                throw error;
            } finally {
                this.opening = false;
            }
        }

        openPopup() {
            const {host, document, window, panel, session: {signal}} = this;
            const stack = popupStacks.get(document) || [];
            popupStacks.set(document, stack);
            const zIndex = this.popupZIndex(stack);
            panel.style.zIndex = zIndex;
            stack.push(this);
            signal.addEventListener('abort', () => stack.splice(stack.indexOf(this), 1), {once: true});

            if (this.options.modal) {
                const classes = 'ui-widget-overlay ' + this.prefix + '-overlay' +
                    (this.adapter ? '' : ' ' + this.prefix + '-native-overlay');
                this.overlay = this.create('div', classes);
                this.overlay.style.zIndex = zIndex - 1;
                document.body.append(this.overlay);
                if (this.popup.positionMode === 'fixed') {
                    Object.assign(this.overlay.style, {position: 'fixed', inset: '0', width: 'auto', height: 'auto'});
                } else {
                    Object.assign(this.overlay.style, {position: 'absolute', inset: '0 auto auto 0'});
                    const resize = () => {
                        this.overlay.style.width = document.documentElement.scrollWidth + 'px';
                        this.overlay.style.height = document.documentElement.scrollHeight + 'px';
                    };
                    resize();
                    window.addEventListener('resize', resize, {signal});
                }
            }

            const position = () => this.positionPopup();
            panel.style.display = '';
            if (this.dragEnabled) position();
            else observePopupPosition(panel, position, signal);
            if (signal.aborted) return;
            panel.style.display = 'none';
            this.effect(true);

            const outside = event => {
                if (!this.opened || this.closing || this.overlay) return;
                if (host.contains(event.target)) return;
                if (event.composedPath().includes(panel)) {
                    if (this.popup.blurInside !== false && document.activeElement === host && !this.uses('hideOn', 'focus')) host.blur();
                    return;
                }
                if (stack.at(-1) !== this || !this.options.closeOnOutside) return;
                if (this.trigger?.contains(event.target) ||
                    ((this.popup.keepTargets || this.uses('showOn', 'alt')) &&
                     this.hooks.targets?.().some(field => field.contains(event.target)))) return;
                this.close(this.options.revert, {outside: true, event});
            };
            for (const type of this.popup.outsideEvents || ['touchstart', 'click']) {
                document.addEventListener(type, outside, {signal});
            }
            document.addEventListener('keydown', event => {
                if (!this.opened || this.closing || stack.at(-1) !== this || event.defaultPrevented || event.isComposing) return;
                if ((event.key === 'Escape' || event.keyCode === 27) && this.options.closeOnEscape) {
                    event.preventDefault();
                    this.close(this.popup.cancelOnEscape?.() ?? this.options.revert, {event});
                } else if ((event.key === 'Enter' || event.keyCode === 13) && this.options.okOnEnter &&
                    (!this.popup.scopedEnter || panel.contains(event.target) || event.target === host) &&
                    !event.target.closest?.('button, a, textarea, summary, select, [role=combobox]')) {
                    event.preventDefault();
                    this.close(false, {event});
                } else if (event.key === 'Tab' && this.overlay) {
                    this.trapFocus(event);
                }
            }, {signal});
            if (!this.hostKeysBound) {
                this.hostKeysBound = true;
                this.listenToHostKey('keydown', event => {
                    if (this.popup.closeOnHostTab !== false && !this.overlay && (event.key === 'Tab' || event.keyCode === 9)) {
                        this.close(false, {event});
                    }
                });
                if (this.hooks.hostKeyUp) this.listenToHostKey('keyup', this.hooks.hostKeyUp);
            }
        }

        popupZIndex(stack) {
            let highest = 0;
            const z = element => Number.parseInt(this.window.getComputedStyle(element).zIndex, 10);
            for (let parent = this.host.parentElement; parent; parent = parent.parentElement) {
                const level = z(parent);
                if (level > highest) {
                    highest = level;
                    break;
                }
                if (Number.isNaN(level)) {
                    for (const sibling of parent.parentElement?.children || []) {
                        if (sibling !== parent) highest = Math.max(highest, z(sibling) || 0);
                    }
                }
            }
            for (const popup of stack) highest = Math.max(highest, Number(popup.panel.style.zIndex));
            return highest + 2;
        }

        positionPopup() {
            const {host, panel} = this;
            let placeholder;
            let anchor = this.popup.anchor?.() || host;
            if (anchor === host && !host.getClientRects().length && host.parentNode) {
                placeholder = this.create('div', '');
                host.before(placeholder);
                anchor = placeholder;
            }
            const position = this.popup.positionDefaults ?
                {...this.popup.positionDefaults, ...this.options.position} :
                this.options.position ? {...this.options.position} :
                    {my: 'left top', at: 'left bottom', collision: 'flip'};
            if (!position.of || position.of === 'element') position.of = anchor;
            try {
                if (!this.adapter?.position?.(panel, position)) {
                    placePopup(panel, {...position, of: this.resolve(position.of), within: this.resolve(position.within)});
                }
            } finally {
                placeholder?.remove();
            }
        }

        trapFocus(event) {
            const controls = [...this.panel.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
                .filter(control => !control.matches(':disabled') && control.tabIndex >= 0 && control.getClientRects().length);
            const first = controls[0] || this.panel;
            const last = controls.at(-1) || this.panel;
            if (!controls.includes(event.target) || event.target === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }

        effect(show, complete) {
            this.animation?.cancel();
            const panel = this.panel;
            if (this.adapter?.effect?.(panel, show, this.options, complete)) return;
            if (show) panel.style.display = '';
            const finish = () => {
                if (!show) panel.style.display = 'none';
                complete?.();
            };
            const {showAnim, duration} = this.options;
            const milliseconds = ({fast: 200, slow: 600})[duration] ?? Number(duration);
            if (!panel.animate || this.window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
                !(milliseconds > 0) || !['fadeIn', 'slideDown'].includes(showAnim)) {
                finish();
                return;
            }
            const frames = showAnim === 'slideDown' ? [{clipPath: 'inset(0 0 100% 0)'}, {clipPath: 'inset(0)'}] :
                [{opacity: 0}, {opacity: 1}];
            this.animation = panel.animate(show ? frames : frames.reverse(), milliseconds);
            this.animation.onfinish = finish;
        }

        close(cancel = false, {outside = false, event, restoreFocus} = {}) {
            if (!this.opened || this.closing || this.lifetime.signal.aborted) return;
            this.closing = true;
            try {
                this.hooks.finish(cancel, outside, event);
                if (this.lifetime.signal.aborted) return;
                this.hooks.emit(cancel ? 'cancel' : 'ok', event);
                if (this.lifetime.signal.aborted) return;
                this.hooks.afterFinish?.();
            } catch (error) {
                this.closing = false;
                throw error;
            }
            const restore = restoreFocus ?? (!outside && this.panel.contains(this.document.activeElement));
            const closingPanel = this.panel;
            this.session.abort();
            this.removeOverlay();
            const done = () => {
                if (this.lifetime.signal.aborted || this.panel !== closingPanel) return;
                this.teardown();
                this.opened = this.closing = false;
                this.syncTrigger(false);
                if (restore && [this.document.body, this.previousFocus].includes(this.document.activeElement)) {
                    this.restoringFocus = true;
                    try { (this.popup.restoreTarget?.() || this.previousFocus)?.focus(); }
                    finally { this.restoringFocus = false; }
                }
                this.hooks.emit('close', event);
            };
            if (this.popup.animateClose === false) done();
            else this.effect(false, done);
        }

        refresh() {
            if (!this.opened || this.closing) return;
            this.animation?.cancel();
            this.teardown();
            this.mount();
            if (!this.inline) {
                this.openPopup();
                this.syncTrigger(true);
                if (this.options.modal) this.panel.focus();
            }
        }

        setDisabled(disabled) {
            this.options.disabled = disabled;
            if ('disabled' in this.host) this.host.disabled = disabled;
            if (this.button) {
                this.button.disabled = disabled;
                if (this.button === this.image) {
                    this.button.tabIndex = disabled ? -1 : 0;
                    this.button.setAttribute('aria-disabled', String(disabled));
                }
            }
            this.panel?.classList.toggle('ui-' + this.prefix + '-disabled', disabled);
            if (this.button) this.adapter?.refreshButtons?.(this.button);
            const selector = this.partsPlugin?.disableControls;
            if (selector && this.panel) {
                for (const control of this.panel.querySelectorAll(selector)) control.disabled = disabled;
            }
            this.callParts('disable', disabled);
        }

        removeOverlay() {
            this.overlay?.remove();
            this.overlay = null;
        }

        teardown() {
            this.session?.abort();
            this.removeOverlay();
            if (this.panel) this.remove(this.panel);
            this.panel = null;
        }

        remove(element) {
            if (this.adapter?.remove) this.adapter.remove(element);
            else element.remove();
        }

        destroy() {
            if (this.lifetime.signal.aborted) return;
            this.lifetime.abort();
            if (this.initiallyDisabled !== undefined) this.host.disabled = this.initiallyDisabled;
            this.animation?.cancel();
            if (this.panel) this.adapter?.stop?.(this.panel);
            this.opened = this.closing = false;
            this.teardown();
            this.clearTriggers();
        }
    }

    function dispatchPickerEvent(host, type, detail, {cancelable = false} = {}) {
        const event = new host.ownerDocument.defaultView.CustomEvent(type, {detail, bubbles: true, cancelable});
        host.dispatchEvent(event);
        return event;
    }

    function emitPickerEvent(host, prefix, name, detail, callback, adapter) {
        const event = dispatchPickerEvent(host, prefix + ':' + name, detail, {cancelable: true});
        const accepted = !event.defaultPrevented;
        const handled = adapter?.trigger ? adapter.trigger(name, detail) : callback?.call(host, event, detail);
        return handled !== false && accepted;
    }

    // jquery-adapter
    function createJQueryPickerAdapter($, host, groupSelector) {
        return {
            select(selector) {
              return $(selector).get();
            },
            listenForHostKey(type, handler, signal) {
              $(host).on(type, handler);
              signal.addEventListener('abort', () => $(host).off(type, handler), {once: true});
            },
            position(dialog, options) {
              if (!$.ui?.position) return false;
              $(dialog).position(options);
              return true;
            },
            effect(dialog, show, options, complete) {
              const effect = options.showAnim;
              if (!($.effects?.effect?.[effect] || $.effects?.[effect])) return false;
              $(dialog)[show ? 'show' : 'hide'](effect, options.showOptions, options.duration, complete);
              return true;
            },
            stop(dialog) {
              $(dialog).stop(true, false);
            },
            remove(element) {
              $(element).stop(true, false).remove();
            },
            buttons(container) {
              if ($.fn.button) {
                $(container).find('button').addBack('button').button();
              }
              if (!groupSelector) return;
              const group = $(container).find(groupSelector);
              if ($.fn.controlgroup && $.fn.checkboxradio) group.controlgroup();
              else if ($.fn.buttonset) group.buttonset();
            },
            draggable(dialog, handle, options) {
              if (!$.fn.draggable) return false;
              $(dialog).draggable({handle, containment: options.containment});
              return true;
            },
            refreshButtons(container) {
              if ($.fn.button) $(container).find('button.ui-button').addBack('button.ui-button').button('refresh');
              if ($.fn.checkboxradio) $(container).find('input.ui-checkboxradio').checkboxradio('refresh');
              else if ($.fn.button) $(container).find('input.ui-button').button('refresh');
            }
        };
    }

    return {
        layoutTable, renderPartsTable, placePopup, observePopupPosition, resolvePickerTargets, createAlternateOutput,
        PickerDialog, dispatchPickerEvent, emitPickerEvent, PickerDragSession, capturePickerPointer, createPickerParts, callPickerParts, createJQueryPickerAdapter
    };
}));
