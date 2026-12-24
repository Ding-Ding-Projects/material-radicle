// A refusal the page can show in either language.
export const problem = (en, zh) => Object.assign(new Error(en), { zh });
