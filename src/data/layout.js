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
// The parts measure, below the mobile breakpoint:
//
//   handle 233, divider 1, tabs 251 with a prompt, pair 174, gap 16,
//   header padding 32
//
//   all four on one row  233 + 16 + 1 + 16 + 251 + 16 + 174 + 32 = 739
//
// The row needs that sum plus one pixel to hold, so all four parts share a row
// at 741 and one part gives way at 740 and below. The tab list gives way first,
// because a narrower status row would push the pair down instead.
//
// Below that the header stacks. Each number below is the narrowest width at
// which a control is still SHOWN, and at that width the control has already
// wrapped to a row of its own:
//
//   the badge is still shown at 456 and hidden at 455 and below.
//   the toggle is still shown at 324 and hidden at 323 and below.
//
// A control hides at the width where it would otherwise DROP to a line of its
// own. A dropped control makes the header three rows tall, and one small box on
// a line of its own is not worth a whole row. The fit is the control's natural
// width beside the handle column, plus the gap and the header padding:
//
//   the status pair is 174 px wide and the handle column is 233 px, so
//   233 + 16 + 174 + 32 = 455.
//
//   the toggle alone is 42 px wide and the handle column is 233 px, so
//   233 + 16 + 42 + 32 = 323.
//
// The handle column is 233 px because the mark is 2.8125rem (45 px) below the
// mobile breakpoint. A larger mark widens the column, and every boundary above
// moves with it.
//
// The stylesheet writes each one as a literal, as it does for the mobile
// breakpoint above, and the tests compare every copy against these values.
export const tabsInlineMin = 741;
export const pairRowMin = 456;
export const toggleInlineMin = 324;

// One pixel below each threshold: the width at which that part gives way.
export const tabsWrapMax = tabsInlineMin - 1;
export const statusRowMax = pairRowMin - 1;
export const toggleHideMax = toggleInlineMin - 1;
