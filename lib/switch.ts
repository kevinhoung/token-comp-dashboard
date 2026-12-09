import { PERSONAS } from "./model/personas";
export function validTarget(id: string): boolean { return PERSONAS.some((p) => p.id === id); }
