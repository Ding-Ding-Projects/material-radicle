export interface Row { on?: boolean; key: string; value: string }
export interface Auth { type: 'none' | 'bearer' | 'basic' | 'apikey'; token?: string; username?: string; password?: string; key?: string; value?: string; in?: 'header' | 'query' }
export interface Body { mode: 'none' | 'json' | 'text' | 'form'; text?: string; form?: Row[] }
export interface RequestSpec { method: string; url: string; params?: Row[]; headers?: Row[]; body?: Body; auth?: Auth }
export interface Built { method: string; url: string; headers: Record<string, string>; body?: string; missing: string[] }
export const METHODS: string[];
export function substitute(text: unknown, vars: Record<string, string>, missing?: Set<string>): string;
export function buildRequest(spec: RequestSpec, vars?: Record<string, string>): Built;
export function mask(text: unknown, secrets: Record<string, string>): string;
