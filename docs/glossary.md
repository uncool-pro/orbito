# Glossary

Five words name how Orbito works with your AI. From the biggest to the smallest:

| Word | What it is | Examples |
|---|---|---|
| **Satellite** | A package you switch on or off: the roles, skills and processes for one kind of work, and sometimes a mode of the board. The orbit, Orbito itself, is always on. A **group** shows several satellites as one, with **moons**. | Product Design (a group: the UX Design and UI Design moons), Rapid Prototype, Dev Handoff, Research |
| **Mode** | How the board looks for the person using it: what the side panels show and which tools are there. A satellite can bring one. Board, Flows and Prototype are **views**, not modes: every mode has them. | Product Design, Rapid Prototype and Dev Handoff, each from the satellite of the same name |
| **Role** | An agent: an AI with one job, its own competences and the model it runs on. Orbito, the lead, calls the roles; you talk to Orbito. | UX designer, UI designer, design auditor |
| **Skill** | What an agent knows. A **competence** is one thing a role does well; a **process** is a plan of steps, each done by a role with one of its competences, with the places where you decide. | Competences: `wireframes`, `look-and-feel`, `hifi-screens`. Processes: `process-new-product`, `process-rapid-prototype` |
| **Step** | One row of a process: who does it, with which competence, what comes out and what has to pass before the next one. Orbito keeps where the project is in `.orbito/process.md`. | "Screens (hi-fi): UI designer, `hifi-screens`" |

## Where things live

- A satellite's roles, skills and processes are in its folder, `satellites/<id>/` (`agents/`, `skills/`).
- The processes that run across product design (new product, redesign, landing page) are in the orbit, because they call the roles of both moons and a group has no skills of its own ([satellites](satellites.md#groups)). A process that belongs to one optional satellite travels with it: `process-rapid-prototype` is in Rapid Prototype.
- The map of who does what, with every process drawn as its steps, is on the board at `#/skills`, and in each satellite's profile under "How it works under the hood".

## Words that are not the same

- A satellite that brings a mode gives it its own name: **Product Design**, **Rapid Prototype** and **Dev Handoff** are each a satellite and the mode it turns on. `process-rapid-prototype` is Rapid Prototype's process; its id is `rapid-prototyping`.
- **Dev Handoff** hands the design over to developers: nobody writes code there (its id stays `dev`; `dev-handoff` is its skill).
- **UI Design** is the moon (its id is `ui-design`); `hifi-screens` is one of the UI designer's competences.
