// The one breakpoint on the site: below this width the page wears the single
// column mobile layout and the tighter mobile spacing. A CSS media query cannot
// read a custom property, so each stylesheet writes the number as a literal and
// the tests compare every literal against this value. One number, written once,
// checked everywhere else.
export const mobileMax = 1149;

// The desktop layout starts one pixel above the mobile one, and both embeds ask
// for the wide frame from the same width the layout goes wide.
export const wideMin = mobileMax + 1;

export const wideQuery = `(min-width: ${wideMin}px)`;

// The header carries four parts for as long as the width allows them: the
// handle column, a divider, the tab list and the status pair. The numbers below
// are the widths at which the header stops holding everything on one row,
// measured in the browser on the tightest view: the game view, with a tab
// selected so its prompt is in the tab list, and the widest badge.
//
// The parts measure, above the mobile breakpoint:
//
//   handle 249, divider 1, tabs 251 with a prompt, pair 174, gap 16,
//   header padding 32
//
//   all four on one row  249 + 16 + 1 + 16 + 251 + 16 + 174 + 32 = 755
//
// Flex wraps greedily, so the row holds a little above that sum: all four parts
// share a row at 757 and the status drops to its own row at 756.
//
// Below that the header stacks. Each number below is the narrowest width at
// which a control is still SHOWN, and at that width the control has already
// wrapped to a row of its own:
//
//   the badge is still shown at 456 and hidden at 455 and below.
//   the toggle is still shown at 328 and hidden at 327 and below.
//
// The handle is 249 px because the mark is 4rem (64 px) above the mobile
// breakpoint. The mark grew from 45 px to 64 px, which moved the handle by
// 19 px and moved the four-part threshold from 744 to 757.
//
// The stylesheet writes each one as a literal, as it does for the mobile
// breakpoint above, and the tests compare every copy against these values.
export const tabsInlineMin = 757;
export const pairRowMin = 456;
export const toggleInlineMin = 328;

// One pixel below each threshold: the width at which that part gives way.
export const tabsWrapMax = tabsInlineMin - 1;
export const statusRowMax = pairRowMin - 1;
export const toggleHideMax = toggleInlineMin - 1;
