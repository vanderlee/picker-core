import * as runtime from './index.js';

const PickerCore = runtime.default || globalThis.PickerCore;
export default PickerCore;
export const {
    layoutTable, renderPartsTable, placePopup, observePopupPosition,
    PickerDialog, emitPickerEvent, PickerDragSession,
    createPickerParts, callPickerParts, createJQueryPickerAdapter
} = PickerCore;
