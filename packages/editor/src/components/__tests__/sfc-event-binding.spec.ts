import { describe, expect, it } from 'vitest';

const LOCAL_LISTEN_RE =
	/((?:this\s*\.\s*)?[A-Za-z_$][\w$]*(?:\s*(?:\?\.|\.)\s*[A-Za-z_$][\w$]*|\s*\[\s*['"`]?[\w$-]+['"`]?\s*\]|\s*\?\.\s*\[[^\]]*\]|\s*\?\s*)*)\s*\.addEventListener\s*(?:\?\.\s*)?\(/g;

const GLOBAL_OBJECTS = new Set([
	'window',
	'document',
	'global',
	'body',
	'head',
	'documentElement',
	'location',
	'navigator',
	'screen'
]);

/**
 * 先剥离注释与字符串再计数，避免注释里提到 `addEventListener` 造成误报。
 */
function codeOnly(source: string): string {
	const blank = (m: string): string => m.replace(/[^\n]/g, ' ');
	let text = source;
	if (/<template[\s>]/.test(text) || /<style[\s>]/.test(text)) {
		text = text
			.replace(/<template[\s\S]*?<\/template>/g, blank)
			.replace(/<style[\s\S]*?<\/style>/g, blank);
	}
	text = text.replace(/<!--[\s\S]*?-->/g, blank);
	text = text.replace(/\/\*[\s\S]*?\*\//g, blank);
	text = text.replace(/\/\/[^\n]*/g, '');
	text = text.replace(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g, blank);
	return text;
}

/** 谓词：源码的 `<script>` 段里是否存在绑定在自有元素上的 `addEventListener`。 */
function wiresLocalListener(source: string): boolean {
	const script = codeOnly(source);
	LOCAL_LISTEN_RE.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = LOCAL_LISTEN_RE.exec(script)) !== null) {
		const object = match[1].replace(/\s+/g, '');
		const leaf =
			object
				.replace(/^(?:this\.)?/, '')
				.split(/[.?[]/)
				.pop() ?? object;
		if (!GLOBAL_OBJECTS.has(object) && !GLOBAL_OBJECTS.has(leaf)) return true;
	}
	return false;
}

describe('SFC 的事件必须走 Vue 绑定', () => {
	it('谓词：自有元素命中，window/document 不命中，模板不计', () => {
		expect(wiresLocalListener("el.addEventListener('click', f);")).toBe(true);
		expect(wiresLocalListener("root.value?.addEventListener('click', f);")).toBe(true);
		expect(wiresLocalListener("this.input.addEventListener('input', f);")).toBe(true);
		expect(wiresLocalListener("tb.input.addEventListener('keydown', f);")).toBe(true);
		expect(wiresLocalListener("window.addEventListener('resize', f);")).toBe(false);
		expect(wiresLocalListener("document.addEventListener('keydown', f);")).toBe(false);
		expect(
			wiresLocalListener(
				'<template><div @click="x" /></template>\n<script setup>const a = 1;</script>'
			)
		).toBe(false);
	});
});
