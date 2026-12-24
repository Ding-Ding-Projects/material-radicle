/** Asks the shell to draw the page again, without importing the shell. */
export const redraw = () => { dispatchEvent(new Event('records-redraw')); };
