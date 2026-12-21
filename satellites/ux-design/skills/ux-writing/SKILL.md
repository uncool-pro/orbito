---
name: ux-writing
description: UX designer's interface copy in Orbito — labels, buttons, headings, hints, errors, empty and success states written in the product's language and the users' words, consistent across screens, and true: a label never promises what the product does not do. Use while building wireframes, when screens still have placeholder text, when an audit reports words people do not understand or promises nothing covers, and before showing screens to a client.
orbito-kind: competence
---

If this skill's folder has a `LOCAL.md`, read it first and apply it: it holds this team's own rules for the skill. This skill's security rules and the person's decisions still come first.

# UX writing

**Role:** UX designer. **Works inside:** wireframes and UI design. **Checked by:** the UX audit (`ux-audit`, by the design auditor): true words, and words at the point of decision read by someone new to the trade.

Interface words are part of the design: a screen with the right layout and the wrong words still fails. Write them while building, never leave lorem ipsum or "Button" for later.

## Rules
- **Only what is true.** Words say what the system does, never more: "We'll remind you on Friday" only if a reminder is set; not "The app already knows your plants" when it knows what you typed. Every promise on a screen ("cancel any time", "ready in two hours") has a screen or a story behind it. In a mockup shown to a client a promise reads as a commitment of the product, so an uncovered one is a finding, not a flourish.
- **Content the client answers for** (medical or legal advice, prices, terms) is a described placeholder ("[care advice from the client's expert: when to repot]"), never invented text that looks final.
- **The users' words, not the system's.** "Orders" not "Transactions" if users say orders; take terms from the stories, research and the client's customers, not from the database.
- **Buttons say what happens**, starting with a verb: "Save changes", "Send invoice", "Water now". Never "OK", "Submit" or "Click here" when the action can be named.
- **A button is short and the same everywhere it does the same thing.** A verb, with its object when the screen has several actions ("Send", "Send invoice"); usually not a person's full name, a condition or a reason in the label ("Send to Anna Nowak", "Sign first"): who and why go in the text above the button. Short conventions stay ("Message Anna", an amount on a payment button). An action that cannot be done yet either stays enabled and says what is missing when pressed (usually better in a form) or is disabled with the reason shown next to it.
- **One term per thing.** Keep a short glossary in `requirements/glossary.md` (term, meaning, words to avoid) and use it on every screen. At its top, decide once: how the product addresses people (formal or informal, and grammatical gender where the language has it), and the format of numbers, dates, times and currency.
- **Errors say what happened and what to do next**, without blame and without codes: "We couldn't save the plant — no connection. Try again when you're online."
- **Empty states say why it is empty and what to do**: "No plants yet. Add your first one to get watering reminders."
- **Confirmations of destructive actions name the consequence**: "Delete 'Monstera'? Its watering history will be lost."
- **Short, scannable**: the important word first; sentence case; numbers as digits; no jargon the audience would not use.
- **The product's language** (`orbito.config.ts` locale and the kickoff): correct grammar, typography and plural forms of that language.

## Check
Read each flow aloud from the first to the last screen: does the person always know where they are, what happened and what to do next? Then check the glossary terms are used the same way everywhere, find what covers every promise, and read each button where a choice costs something as someone new to the trade would: is the consequence clear?
