// A refusal in both languages of the app. Thrown inside the server manager, answered at its door.
export class Refusal extends Error {
  constructor(en, zh) { super(en); this.zh = zh; }
}
export const refuse = (en, zh) => { throw new Refusal(en, zh); };
