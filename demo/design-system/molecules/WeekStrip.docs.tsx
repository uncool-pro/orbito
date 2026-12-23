import { defineDocs } from '@uncool-pro/orbito-core';

import { WeekStrip } from './WeekStrip';

const week = [
  { name: 'Mon', date: 30, tasks: 0 },
  { name: 'Tue', date: 1, tasks: 2 },
  { name: 'Wed', date: 2, tasks: 1 },
  { name: 'Thu', date: 3, tasks: 2 },
  { name: 'Fri', date: 4, tasks: 0 },
  { name: 'Sat', date: 5, tasks: 1 },
  { name: 'Sun', date: 6, tasks: 0 },
];

export default defineDocs({
  component: 'WeekStrip',
  group: 'Lists and cards',
  description:
    'The week at a glance: day, date and one dot per care task, today in ink. It answers "is this week busy?" before the list below says what.',
  guidelines: {
    do: ['Start the week on the day the phone settings say (Monday here).'],
    dont: ["Don't print the number of tasks as text: the dots are enough at this size."],
  },
  variants: [
    { name: 'Today is Tuesday', width: 358, render: () => <WeekStrip days={week} today={1} /> },
    { name: 'Today is Saturday', width: 358, render: () => <WeekStrip days={week} today={5} /> },
  ],
});
