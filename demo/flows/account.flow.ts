import { definePage } from '@uncool-pro/orbito-core';

// Four features that share no screen: the flows diagram draws each as a field, with a dashed arrow wherever one leads
// into another (from the profile to each of the others, and back from the invite).
export default definePage({
  key: 'account',
  name: 'Schedule & profile',
  flows: [
    { key: 'A1', name: 'Plan the week', screens: ['schedule', 'plant-detail'] },
    { key: 'A2', name: 'Set reminders', screens: ['profile', 'reminders'] },
    { key: 'A3', name: 'Organise rooms', screens: ['rooms', 'room-detail'] },
    { key: 'A4', name: 'Invite a plant sitter', screens: ['sitter-invite', 'sitter-sent'] },
  ],
});
