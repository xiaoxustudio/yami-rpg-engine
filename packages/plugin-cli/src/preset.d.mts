import type { Plugin } from 'vite';

export const SHARED_MODULES: Record<string, string>;
export function readPluginManifest(root: string): Record<string, unknown>;
export function resolveSourceEntry(root: string, manifest: Record<string, unknown>): string;
export function builtManifest(manifest: Record<string, unknown>): Record<string, unknown>;
export function yamiPlugin(): Plugin;
