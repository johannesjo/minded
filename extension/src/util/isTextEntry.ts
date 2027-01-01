// Input types that never summon a keyboard (toggles, pickers, buttons):
// focusing one - e.g. tapping a settings checkbox - must not count as text
// entry.
const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** Whether focusing `target` brings up a soft keyboard. */
export const isTextEntry = (target: EventTarget | null): boolean => {
  const el = target as Partial<HTMLInputElement> | null;
  if (el?.tagName === "TEXTAREA") return true;
  if (el?.tagName === "INPUT") return !NON_TEXT_INPUT_TYPES.has(el.type ?? "");
  return !!el?.isContentEditable;
};
