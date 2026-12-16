/**
 * Popup window geometry (CONCEPT.md §4).
 * Shared because main sizes the window and the renderer grows it when the
 * optional session-details block expands.
 */

export const POPUP_WIDTH = 320
/** Room for the instruction as well as the title and controls. */
export const POPUP_BASE_HEIGHT = 460
/** Height with the details row visible but collapsed. */
export const POPUP_EXTRAS_COLLAPSED_HEIGHT = 490
/** Height with the optional details block expanded. */
export const POPUP_EXTRAS_HEIGHT = 520
export const POPUP_MAX_HEIGHT = 520
/** Gap between the popup and the screen edge. */
export const POPUP_SCREEN_MARGIN = 16
