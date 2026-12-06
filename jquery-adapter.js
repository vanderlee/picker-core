/*! Picker Core | Copyright (c) Martijn van der Lee | MIT */
'use strict';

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
          $(element).remove();
        },
        buttons(container) {
          if ($.fn.button) {
            $(container).find('button').addBack('button').button();
          }
          const group = $(container).find(groupSelector);
          if ($.fn.controlgroup && $.fn.checkboxradio) group.controlgroup();
          else if ($.fn.buttonset) group.buttonset();
        },
        refreshButtons(container) {
          if ($.fn.button) $(container).find('button.ui-button').addBack('button.ui-button').button('refresh');
          if ($.fn.checkboxradio) $(container).find('input.ui-checkboxradio').checkboxradio('refresh');
          else if ($.fn.button) $(container).find('input.ui-button').button('refresh');
        }
    };
}

module.exports = {createJQueryPickerAdapter};
