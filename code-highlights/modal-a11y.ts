// modal-a11y.ts — shared accessibility helpers for modal/dialog elements.
//
// Extracted from the private KaTrainer codebase and published under MIT.
//
// Browsers don't give us a free focus trap or focus-restore for custom
// `<div role="dialog">` — only the native `<dialog>` element does that, and
// migrating every modal here to <dialog> is out of scope. So we implement the
// minimum WCAG-compliant trio: move focus into the dialog on open, trap Tab
// inside it while open, restore focus to the opener on close. Esc closes via
// the caller-supplied callback.
//
// `inert` would be cleaner than juggling aria-hidden, but it ships unevenly
// across older Safari, so we toggle aria-hidden on the panel itself and rely
// on the focus trap to keep keyboard users inside while open.

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

interface ModalA11yState {
  trapHandler: (e: KeyboardEvent) => void;
  escHandler: (e: KeyboardEvent) => void;
  previouslyFocused: HTMLElement | null;
}

// Each open modal keeps its own state until closed. Map keyed by DOM node.
const _state = new WeakMap<HTMLElement, ModalA11yState>();

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter(function(el) {
      // Skip elements that are hidden via CSS — they can't actually be focused
      return el.offsetParent !== null || el === document.activeElement;
    });
}

export interface OpenModalOpts {
  // CSS selector for the element to receive focus first. Defaults to the
  // first focusable inside the modal.
  initialFocus?: string;
  // Callback invoked when the user presses Escape inside the modal. Use this
  // to close the modal via your existing close path so any other teardown
  // (cache state, parent overlay, etc.) still runs.
  onEscape?: () => void;
}

// Open a modal: remember the opener, move focus inside, trap Tab, wire Esc.
// Safe to call before the modal is actually visible — focus lands on the
// initial target as soon as the element is in the DOM.
export function openModal(modal: HTMLElement, opts: OpenModalOpts = {}): void {
  if (!modal || _state.has(modal)) return;

  const previouslyFocused = document.activeElement as HTMLElement | null;
  modal.removeAttribute('aria-hidden');

  // Move focus inside the modal. Try the explicit target first, then fall
  // back to the first focusable element, then the modal itself.
  const focusables = getFocusable(modal);
  let toFocus: HTMLElement | null = null;
  if (opts.initialFocus) toFocus = modal.querySelector<HTMLElement>(opts.initialFocus);
  if (!toFocus) toFocus = focusables[0] || modal;
  // requestAnimationFrame so CSS transitions (display:none → flex) settle.
  requestAnimationFrame(function() {
    try { (toFocus as HTMLElement).focus({ preventScroll: false }); } catch (_e) {}
  });

  // Focus trap: when Tab would leave the modal, wrap to the other end.
  function trapHandler(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const list = getFocusable(modal);
    if (list.length === 0) { e.preventDefault(); return; }
    const first = list[0];
    const last  = list[list.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function escHandler(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    if (opts.onEscape) opts.onEscape();
  }

  modal.addEventListener('keydown', trapHandler);
  if (opts.onEscape) modal.addEventListener('keydown', escHandler);

  _state.set(modal, { trapHandler, escHandler, previouslyFocused });
}

// Close a modal: tear down the trap, restore focus to the opener, mark
// aria-hidden. Safe to call even if openModal was never called.
export function closeModal(modal: HTMLElement): void {
  if (!modal) return;
  const state = _state.get(modal);
  if (state) {
    modal.removeEventListener('keydown', state.trapHandler);
    modal.removeEventListener('keydown', state.escHandler);
    _state.delete(modal);
    // Restore focus to whatever the user was on before opening. If that
    // element is gone (e.g. the modal closed itself by removing parent),
    // fall back to body so the cursor isn't stranded inside the hidden modal.
    if (state.previouslyFocused && document.body.contains(state.previouslyFocused)) {
      try { state.previouslyFocused.focus({ preventScroll: true }); } catch (_e) {}
    }
  }
  modal.setAttribute('aria-hidden', 'true');
}

// Convenience: is this modal currently tracked as open?
export function isModalOpen(modal: HTMLElement): boolean {
  return _state.has(modal);
}
