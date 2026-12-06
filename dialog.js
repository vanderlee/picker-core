/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

const {placePopup} = require('./popup.js');
const {observePopupPosition} = require('./observe-position.js');
const {dragPickerPopup} = require('./interaction.js');

const popupStacks = new WeakMap();

class PickerDialog {
    constructor(host, options, {prefix, inline, adapter, hooks, resolve}) {
        this.host = host;
        this.document = host.ownerDocument;
        this.window = this.document.defaultView;
        this.options = options;
        this.prefix = prefix;
        this.inline = inline;
        this.adapter = adapter;
        this.hooks = hooks;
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
        const {host, options, lifetime: {signal}} = this;
        const toggle = name => {
            if (this.opened && this.uses('hideOn', name)) this.close();
            else this.open();
        };
        if (this.uses('showOn', 'focus')) host.addEventListener('focus', () => this.open(), {signal});
        if (this.uses('hideOn', 'focus')) host.addEventListener('focusout', event => {
            if (!this.options.modal || !this.panel?.contains(event.relatedTarget)) this.close();
        }, {signal});
        if (this.uses('showOn', 'click')) host.addEventListener('click', () => toggle('click'), {signal});
        if (this.uses('showOn', 'button')) {
            if (options.buttonImage) {
                this.image = this.create('img', options.buttonClass || '');
                this.image.src = options.buttonImage;
                this.image.alt = this.image.title = options.buttonText || this.hooks.label('button');
            }
            if (options.buttonImageOnly && this.image) {
                this.button = this.image;
                this.button.tabIndex = 0;
                this.button.setAttribute('role', 'button');
                this.button.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        if (!options.disabled) toggle('button');
                    }
                }, {signal});
            } else {
                this.button = this.create('button', '');
                this.button.type = 'button';
                if (this.image) this.button.append(this.image);
                else this.button.innerHTML = options.buttonText || '';
                this.adapter?.buttons?.(this.button);
            }
            this.button.setAttribute('aria-haspopup', 'dialog');
            this.button.setAttribute('aria-expanded', 'false');
            host.after(this.button);
            this.button.addEventListener('click', () => {
                if (!options.disabled) toggle('button');
            }, {signal});
            this.hooks.triggerCreated?.();
        }
        if (this.uses('showOn', 'alt')) {
            for (const field of this.hooks.targets()) {
                field.addEventListener('click', () => toggle('alt'), {signal});
            }
        }
    }

    mount() {
        this.session = new this.window.AbortController();
        this.dragEnabled = false;
        const {inline, prefix, options} = this;
        const frame = !inline || options.inlineFrame;
        this.panel = this.create('div', [
            'ui-' + prefix,
            'ui-' + prefix + (inline ? '-inline' : '-dialog'),
            frame ? 'ui-dialog ui-widget ui-widget-content ui-corner-all' : '',
            prefix + (this.adapter ? '-themed' : '-native')
        ].filter(Boolean).join(' '));
        if (inline) this.host.replaceChildren(this.panel);
        else {
            this.panel.style.display = 'none';
            this.panel.setAttribute('role', 'dialog');
            this.panel.setAttribute('aria-label', this.title);
            if (options.modal) {
                this.panel.setAttribute('aria-modal', 'true');
                this.panel.tabIndex = -1;
            }
            this.document.body.append(this.panel);
        }
        this.hooks.render(this.panel);
    }

    get title() {
        return this.options.title || this.hooks.label('title');
    }

    header() {
        const header = this.create('div', 'ui-dialog-titlebar ui-widget-header ui-corner-all ui-helper-clearfix');
        const title = this.create('span', 'ui-dialog-title');
        title.innerHTML = this.title;
        header.append(title);
        if (!this.inline && this.options.showCloseButton) {
            const close = this.create('a', 'ui-dialog-titlebar-close ui-corner-all');
            close.href = '#';
            close.setAttribute('role', 'button');
            close.setAttribute('aria-label', this.hooks.label('close') || 'Close');
            close.append(this.create('span', 'ui-icon ui-icon-closethick', 'close'));
            close.addEventListener('mouseenter', () => close.classList.add('ui-state-hover'));
            close.addEventListener('mouseleave', () => close.classList.remove('ui-state-hover'));
            close.addEventListener('focus', () => close.classList.add('ui-state-focus'));
            close.addEventListener('blur', () => close.classList.remove('ui-state-focus'));
            close.addEventListener('click', event => {
                event.preventDefault();
                if (!this.options.disabled) this.close(this.options.revert);
            });
            header.append(close);
        }
        this.panel.prepend(header);
        if (!this.inline && this.options.draggable) {
            this.dragEnabled = true;
            dragPickerPopup(this.panel, header, this.options.containment, this.resolve, this.session.signal,
                () => !this.options.disabled);
        }
        return header;
    }

    footer(content) {
        const footer = this.create('div', 'ui-dialog-buttonpane ui-widget-content');
        if (content) footer.append(content);
        if (!this.inline) {
            const actions = this.create('div', 'ui-dialog-buttonset');
            for (const [name, cancel] of [['cancel', true], ['ok', false]]) {
                if (cancel && !this.options.showCancelButton) continue;
                const button = this.create('button', 'ui-' + this.prefix + '-' + name);
                button.type = 'button';
                button.innerHTML = this.hooks.label(name);
                button.addEventListener('click', () => this.close(cancel));
                actions.append(button);
            }
            footer.append(actions);
        }
        this.panel.append(footer);
        this.adapter?.buttons?.(footer);
        return footer;
    }

    open(initial = false) {
        if (this.opened || this.opening || this.restoringFocus || this.lifetime.signal.aborted ||
            (!initial && this.options.disabled)) return;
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
            this.button?.setAttribute('aria-expanded', 'true');
            if (!this.inline && this.options.modal) this.panel.focus();
            if (!initial) {
                this.hooks.emit('open');
                if (this.opened && !this.closing) this.hooks.repaint();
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
            const resize = () => {
                this.overlay.style.width = document.documentElement.scrollWidth + 'px';
                this.overlay.style.height = document.documentElement.scrollHeight + 'px';
            };
            resize();
            window.addEventListener('resize', resize, {signal});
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
            if (event.target === host) return;
            if (event.composedPath().includes(panel)) {
                if (document.activeElement === host && !this.uses('hideOn', 'focus')) host.blur();
                return;
            }
            if (stack.at(-1) !== this || !this.options.closeOnOutside) return;
            if (this.button?.contains(event.target) ||
                (this.uses('showOn', 'alt') && this.hooks.targets().some(field => field.contains(event.target)))) return;
            this.close(this.options.revert, {outside: true});
        };
        document.addEventListener('touchstart', outside, {signal});
        document.addEventListener('click', outside, {signal});
        document.addEventListener('keydown', event => {
            if (!this.opened || this.closing || stack.at(-1) !== this || event.defaultPrevented || event.isComposing) return;
            if ((event.key === 'Escape' || event.keyCode === 27) && this.options.closeOnEscape) {
                event.preventDefault();
                this.close(this.options.revert);
            } else if ((event.key === 'Enter' || event.keyCode === 13) && this.options.okOnEnter &&
                !event.target.closest?.('button, a, textarea, select, [role=combobox]')) {
                event.preventDefault();
                this.close();
            } else if (event.key === 'Tab' && this.overlay) {
                this.trapFocus(event);
            }
        }, {signal});
        if (!this.hostKeysBound) {
            this.hostKeysBound = true;
            this.listenToHostKey('keydown', event => {
                if (!this.overlay && (event.key === 'Tab' || event.keyCode === 9)) this.close();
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
        const {host, panel, document} = this;
        let placeholder;
        let anchor = host;
        if (!host.getClientRects().length && host.parentNode) {
            placeholder = this.create('div', '');
            host.before(placeholder);
            anchor = placeholder;
        }
        const position = this.options.position ? {...this.options.position} :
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

    close(cancel = false, {outside = false} = {}) {
        if (!this.opened || this.closing || this.lifetime.signal.aborted) return;
        this.closing = true;
        try {
            this.hooks.finish(cancel, outside);
            if (this.lifetime.signal.aborted) return;
            this.hooks.emit(cancel ? 'cancel' : 'ok');
            if (this.lifetime.signal.aborted) return;
            this.hooks.afterFinish?.();
        } catch (error) {
            this.closing = false;
            throw error;
        }
        const restore = !outside && this.panel.contains(this.document.activeElement);
        const closingPanel = this.panel;
        this.session.abort();
        this.removeOverlay();
        this.effect(false, () => {
            if (this.lifetime.signal.aborted || this.panel !== closingPanel) return;
            this.teardown();
            this.opened = this.closing = false;
            this.button?.setAttribute('aria-expanded', 'false');
            if (restore && [this.document.body, this.previousFocus].includes(this.document.activeElement)) {
                this.restoringFocus = true;
                try { this.previousFocus?.focus(); }
                finally { this.restoringFocus = false; }
            }
            this.hooks.emit('close');
        });
    }

    setDisabled(disabled) {
        this.options.disabled = disabled;
        this.host.disabled = disabled;
        if (this.button) {
            this.button.disabled = disabled;
            if (this.button === this.image) {
                this.button.tabIndex = disabled ? -1 : 0;
                this.button.setAttribute('aria-disabled', String(disabled));
            }
        }
        this.panel?.classList.toggle('ui-' + this.prefix + '-disabled', disabled);
        if (this.button) this.adapter?.refreshButtons?.(this.button);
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
        if (this.button) this.remove(this.button);
        this.button = this.image = null;
    }
}

function emitPickerEvent(host, prefix, name, detail, callback, adapter) {
    const event = new host.ownerDocument.defaultView.CustomEvent(prefix + ':' + name, {
        detail, bubbles: true, cancelable: true
    });
    const accepted = host.dispatchEvent(event);
    const handled = adapter?.trigger ? adapter.trigger(name, detail) : callback?.call(host, event, detail);
    return handled !== false && accepted;
}

module.exports = {PickerDialog, emitPickerEvent};
