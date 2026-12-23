// The same screens at the smallest supported window. They reuse the bodies, so they cannot drift.
import wizardBoards from './1-wizard.mjs';
import instanceBoards from './3-instances.mjs';

const small = (list, from, name, title, note) => ({ ...list.find((b) => b.name === from), name, title, page: 'small', w: 900, h: 640, note });
export default [
  small(wizardBoards, 'Main', 'Small-Target', 'Choose a target, 900 x 640', { shows: 'All seven targets fit without scrolling. The row descriptions go away, because the right side already says what each one makes.', try: 'Move through the targets with the arrow keys.', unbuilt: 'At 200% scale the side panel moves under the list. Check that in the real window.' }),
  small(wizardBoards, 'Docker-Options', 'Small-Options', 'Docker options, 900 x 640', { shows: 'The form scrolls. The step names, the summary and the buttons stay in place.', try: 'Scroll the form.', unbuilt: 'Keep the focused field in view when the form scrolls.' }),
  small(wizardBoards, 'Plan-Review', 'Small-Plan', 'Plan review, 900 x 640', { shows: 'The whole list of steps is visible before the Deploy button is pressed.', try: 'Show the commands and scroll to read them.', unbuilt: 'Nothing beyond the full-size board.' }),
  small(instanceBoards, 'Instances', 'Small-Instances', 'Instances, 900 x 640', { shows: 'Six instances with status, address and version. The second line of each cell is dropped, except the target.', try: 'Search for vm.', unbuilt: 'The dropped lines must stay reachable in the details screen.' }),
];
