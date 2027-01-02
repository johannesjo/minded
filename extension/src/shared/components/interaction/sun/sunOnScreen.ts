/** Where the one sun stands now: the pause's own, or the dashboard's shell sun. */
export const getSunRect = (
  within: Element | null | undefined,
): DOMRect | undefined => {
  const sun =
    within?.querySelector(".minded-sun") ??
    document.querySelector(".minded-sun");
  const rect = sun?.getBoundingClientRect();
  return rect?.width ? rect : undefined;
};
