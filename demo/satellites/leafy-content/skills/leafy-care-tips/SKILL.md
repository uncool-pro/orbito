---
name: leafy-care-tips
description: How Leafy writes the care tip of a plant — the short text on the plant's detail screen and in the admin's care templates — in the app's voice, with one action per sentence and nothing a beginner cannot do. Use when a plant is added to the catalogue, when a tip is rewritten, or when someone asks "does this sound like Leafy?".
orbito-kind: competence
---

# Leafy care tips

**Role:** `leafy-content-writer`. **Comes after:** the plant's care template (how often to water, the light, the room). **Output:** the tip in `content/care-tips/<plant-id>.md`, and the same words in the screens that show it.

**Goal:** someone who has never kept a plant alive knows what to do this week, from two sentences.

## The voice
- Calm and practical. Leafy is a friend who knows plants, not a teacher.
- Say what to do, then when or how to tell: "Let the top 3 cm of soil dry out between waterings."
- Everyday words and units: a finger in the soil, a bright window, once a month. No Latin, no "substrate", no percentages of humidity.
- Never blame: "if the leaves curl" rather than "if you overwater".

## The tip
- Two sentences, three at most: the watering first, then the one other thing this plant needs most.
- Each sentence is one action a beginner can do with what they have at home.
- It agrees with the care template: the same interval, the same light.

## Checks
- Would someone know what to do today, without looking anything up?
- Is every number one the person can measure (cm, days), and does it match the template?
- Read it next to the screen: does it fit the space it has on `plant-detail`?

## Example (fictional)
Template: Monstera, water every 7 days, bright and indirect light. Tip: "Let the top 3 cm of soil dry out between waterings. Wipe the leaves once a month."
