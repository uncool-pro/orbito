# Messages, badges and selection

The parts of an interface a model draws worst: a warning, an error, a status, a chosen row. Each one alone looks fine on white; together, on a tinted background, they lose their contrast and their meaning. This is what the mature design systems agree on (GitHub Primer, IBM Carbon, Atlassian, Shopify Polaris, WCAG 2.2), as heuristics to judge with, not rules to apply blindly: a dense trading screen and a calm booking app will use them differently.

## Messages (banner, inline message, toast)
- **The tint is light; the meaning is in the icon and the words.** The background is a pale tint of the status colour, the text stays in the normal text colour, and the strong colour is in the icon (and, at most, a thin outline). A whole box in strong colour is a separate, high-contrast style for what must stop the person; do not mix the two on one screen. Carbon's advice holds: when unsure, use the quiet one.
- **Never the colour alone.** Every status has its icon and a short title or label, so it reads in grey, for people who do not see the colour, and at a glance.
- **An accent line belongs to its shape.** A thin coloured stripe on one side fits a box with square corners, or sits inside a rounded one as a marker with its own rounded ends. Drawn as the box's border, it bends into the rounded corners and usually reads as a mistake (and as a generated look): then a full thin outline in the status colour, or no line, works better.
- **Actions inside a tinted message must stand out from the tint**, not only from white. A link, a ghost button with a visible edge, or a solid button; a pale filled button whose fill is close to the tint stops reading as a button. WCAG does not require a text button to have a visible edge, so this is the design systems' practice rather than a WCAG rule: declare the pair in `nonTextOn` anyway, and the check keeps it at 3:1. One or two actions, one of them preferred.
- **Short and close to what it concerns.** About two lines, one message per box. A message about a field stands by the field, about a section at its top, about the whole page at the top of the page; at most one prominent banner at a time.
- **A toast only confirms what just happened** and disappears; anything the person must act on is never only a toast, and a message that needs an action usually stays until it is done.

## Badges (status labels)
- Small, one or two words, always the same tone for the same status across the product, in their own column in a table.
- A badge has its own base (its fill or its outline), so it reads the same on any row. Its text is measured against its own fill; that its base stands apart from a coloured row is good practice, not a WCAG rule.

## Selection (a chosen row, card or item)
- **The selection must not compete with the statuses inside it.** A strong coloured tint under a row with a yellow badge makes two colours fight. Show the selection with something the statuses do not use: a neutral grey tint, a side marker on a row with square ends, a checkbox, a thicker outline.
- The sign of the selection itself needs 3:1 against what is around it when it is the only sign (WCAG 1.4.11): a faint tint alone is not enough; add the marker.

## How to check it
- On the token values, not by eye: every pair a component makes on a background other than the page goes into `on` (text) or `nonTextOn` (edges, fills, icons), and `npm run check:ds` measures it.
- On the screen: look at each message, badge and selected row on a screenshot at real size, then the same screenshot in greyscale. If a status or a selection disappears in grey and has no icon or word, it relies on colour alone.

Sources: GitHub Primer (Banner), IBM Carbon (Notification: inline, actionable, toast), Atlassian Design System (Section message, Banner, Flag, Lozenge), Shopify Polaris (Banner, Badge), W3C WCAG 2.2 (1.4.1 use of colour, 1.4.3 contrast, 1.4.11 non-text contrast). How a side stripe meets rounded corners is not documented in these systems: the advice above is ours, drawn from how they shape their boxes.
