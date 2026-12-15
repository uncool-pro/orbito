# Leafy design system (example)

Atomic structure: each level builds only on the levels below it. The look is called "Kolor": every plant has its own soft colour (sage, butter, sky, clay, mint, lilac) on a warm off-white ground, with Bricolage Grotesque heavy and tight for statements and numbers.

| Level | Folder | Builds on | Components |
|---|---|---|---|
| tokens | `tokens.json`, `fonts.css` | — | colour, font, type, tracking, space, size, radius, shadow, effect, motion |
| atoms | `atoms/` | tokens | Text, Icon, Button, IconButton, IconTile, Badge, Switch, Avatar, StateMark, HomeIndicator, PlantPhoto |
| molecules | `molecules/` | atoms | PlantTile, PlantThumb, PlantStack, ListItem, Field, SegmentedControl, ColourPicker, PhotoSlot, Stat, Fact, Notice, WeekStrip, Sheet, Skeleton, Card, BarRow, NavItem |
| organisms | `organisms/` | molecules, atoms | AppBar, TabBar, ActionBar, ListGroup, ColourHero (mobile) · SideNav, PageHeader, DataTable (web) |
| templates | `templates/` | organisms and below | PhoneScreen, AdminPage |
| screens | `../screens/` | everything above | — |

Rules: no raw colours, sizes or fonts outside `tokens.json`; screens import from `design-system` only; a new element starts as a component here, then goes into a screen.

House rules of the look:

- A plant colour names a plant, never a status. What is due today is said with words and the ink badge.
- Photos with a clean, light background blend into the plant colour (`PlantPhoto`, multiply); photos with a room behind them are framed. Decided once per photo in the plant's look (`screens/data.ts`).
- The status bar comes from Orbito's `DeviceScreen`; the home indicator from the bars (`TabBar`, `ActionBar`) or from `PhoneScreen`. Lists run under the translucent tab bar, so a cut row says there is more.
- Back is a 44×44 button; the main button is 52px high inside the screen margins; every touch target is at least 44px.
