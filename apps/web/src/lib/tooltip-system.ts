/**
 * Shared Tooltip System
 * 
 * Manages a single, global tooltip element in the DOM that dynamically repositions
 * itself when elements with a `data-tooltip` attribute are hovered or focused.
 */

let tooltipEl: HTMLDivElement | null = null;
let activeTrigger: HTMLElement | null = null;
let showTimeoutId: ReturnType<typeof setTimeout> | null = null;
let observer: MutationObserver | null = null;

const TOOLTIP_DELAY = 300; // ms
const OFFSET = 8; // px from target

/**
 * Initializes the global tooltip element in the DOM if it doesn't exist.
 */
function createTooltipElement(): HTMLDivElement {
  if (tooltipEl) return tooltipEl;

  tooltipEl = document.createElement("div");
  tooltipEl.id = "global-shared-tooltip";
  tooltipEl.setAttribute("role", "tooltip");
  
  // Style utilizing the theme variables, matching existing popover/card styling
  tooltipEl.className = `
    fixed z-[9999] pointer-events-none max-w-xs px-2.5 py-1 text-[11px] font-medium
    bg-zinc-950 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-950
    border border-zinc-800 dark:border-zinc-200 rounded shadow-md
    opacity-0 scale-95 transition-all duration-150 ease-out origin-bottom
  `.replace(/\s+/g, " ").trim();

  document.body.appendChild(tooltipEl);
  return tooltipEl;
}

/**
 * Positions the tooltip above (or below, if offscreen) the target element.
 */
function positionTooltip(target: HTMLElement) {
  if (!tooltipEl) return;

  const targetRect = target.getBoundingClientRect();
  
  // Temporarily show to calculate actual width/height
  tooltipEl.style.display = "block";
  tooltipEl.style.visibility = "hidden";
  const tooltipRect = tooltipEl.getBoundingClientRect();
  tooltipEl.style.visibility = "visible";

  let top = targetRect.top - tooltipRect.height - OFFSET;
  let left = targetRect.left + targetRect.width / 2 - tooltipRect.width / 2;

  // Vertical collision check: if offscreen top, show below the element
  if (top < OFFSET) {
    top = targetRect.bottom + OFFSET;
    tooltipEl.style.transformOrigin = "top";
  } else {
    tooltipEl.style.transformOrigin = "bottom";
  }

  // Horizontal boundary checks
  const maxLeft = window.innerWidth - tooltipRect.width - OFFSET;
  if (left < OFFSET) {
    left = OFFSET;
  } else if (left > maxLeft) {
    left = maxLeft;
  }

  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}

/**
 * Shows the tooltip for a target element.
 */
function showTooltip(target: HTMLElement) {
  const text = target.getAttribute("data-tooltip");
  if (!text || !tooltipEl) return;

  activeTrigger = target;
  tooltipEl.textContent = text;
  
  positionTooltip(target);
  
  // Animate in
  tooltipEl.classList.remove("opacity-0", "scale-95");
  tooltipEl.classList.add("opacity-100", "scale-100");
}

/**
 * Hides the active tooltip.
 */
function hideTooltip() {
  if (showTimeoutId) {
    clearTimeout(showTimeoutId);
    showTimeoutId = null;
  }
  
  activeTrigger = null;
  
  if (tooltipEl) {
    tooltipEl.classList.remove("opacity-100", "scale-100");
    tooltipEl.classList.add("opacity-0", "scale-95");
    
    // Completely hide display after transition ends
    const handleTransitionEnd = () => {
      if (tooltipEl && tooltipEl.classList.contains("opacity-0")) {
        tooltipEl.style.display = "none";
      }
      tooltipEl?.removeEventListener("transitionend", handleTransitionEnd);
    };
    tooltipEl.addEventListener("transitionend", handleTransitionEnd);
  }
}

/**
 * Scans a node and its children for [data-tooltip] elements and adds tabindex
 * to make them keyboard-accessible if they aren't naturally focusable.
 */
function makeElementsFocusable(node: Node) {
  if (!(node instanceof HTMLElement)) return;

  const elements = node.hasAttribute("data-tooltip") 
    ? [node] 
    : Array.from(node.querySelectorAll("[data-tooltip]"));

  for (const el of elements) {
    if (el instanceof HTMLElement) {
      // If it is not natively focusable and doesn't have a tabIndex, make it focusable
      const tagName = el.tagName.toLowerCase();
      const isNativeFocusable = ["button", "input", "select", "textarea", "a"].includes(tagName);
      if (!isNativeFocusable && !el.hasAttribute("tabindex")) {
        el.setAttribute("tabindex", "0");
        // Style keyboard-focused tooltip elements
        el.classList.add("focus-visible:outline-none", "focus-visible:ring-1", "focus-visible:ring-ring");
      }
    }
  }
}

/**
 * Global event listener handlers.
 */
function handleEvent(event: Event) {
  const target = (event.target as HTMLElement).closest?.("[data-tooltip]") as HTMLElement | null;

  if (!target) {
    if (activeTrigger) hideTooltip();
    return;
  }

  // Handle entry/focus
  if (event.type === "mouseover" || event.type === "focusin") {
    if (activeTrigger === target) return;
    
    if (showTimeoutId) clearTimeout(showTimeoutId);
    
    showTimeoutId = setTimeout(() => {
      showTooltip(target);
    }, TOOLTIP_DELAY);
  } 
  // Handle leave/blur
  else if (event.type === "mouseout" || event.type === "focusout") {
    hideTooltip();
  }
}

/**
 * Initializes the tooltip system. Can be safely called multiple times.
 */
export function initTooltipSystem() {
  if (typeof window === "undefined") return;

  // 1. Create the global tooltip container
  createTooltipElement();

  // 2. Setup event delegation on document root
  document.addEventListener("mouseover", handleEvent, true);
  document.addEventListener("mouseout", handleEvent, true);
  document.addEventListener("focusin", handleEvent, true);
  document.addEventListener("focusout", handleEvent, true);

  // 3. Scan existing elements on page load
  makeElementsFocusable(document.body);

  // 4. Setup MutationObserver to ensure dynamically loaded elements are accessible
  if (observer) observer.disconnect();
  
  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const addedNode of Array.from(mutation.addedNodes)) {
        makeElementsFocusable(addedNode);
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

/**
 * Cleans up listeners and DOM elements.
 */
export function destroyTooltipSystem() {
  if (typeof window === "undefined") return;

  document.removeEventListener("mouseover", handleEvent, true);
  document.removeEventListener("mouseout", handleEvent, true);
  document.removeEventListener("focusin", handleEvent, true);
  document.removeEventListener("focusout", handleEvent, true);

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  if (tooltipEl && tooltipEl.parentNode) {
    tooltipEl.parentNode.removeChild(tooltipEl);
    tooltipEl = null;
  }
}
