import fs from 'fs';
import os from 'os';
import path, { resolve } from 'path';
import { fileURLToPath } from 'url';
import ts from 'typescript';
import { defineConfig, type Plugin } from 'vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

const RUNTIME_FILES = [
	'util',
	'loader',
	'codec',
	'webgl',
	'audio',
	'printer',
	'variable',
	'animation',
	'data',
	'local',
	'stage',
	'camera',
	'scene',
	'actor',
	'trigger',
	'filter',
	'input',
	'ui',
	'time',
	'event',
	'command',
	'flow'
];

function transformTopLevelClasses(
	source: string,
	file: string,
	counter: { value: number }
): string {
	const sourceFile = ts.createSourceFile(
		file,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS
	);
	const edits: Array<{ start: number; end: number; text: string }> = [];
	for (const statement of sourceFile.statements) {
		if (!ts.isVariableStatement(statement)) continue;
		for (const declaration of statement.declarationList.declarations) {
			let initializer = declaration.initializer;
			if (initializer && ts.isParenthesizedExpression(initializer)) {
				initializer = initializer.expression;
			}
			if (
				!initializer ||
				!ts.isNewExpression(initializer) ||
				(initializer.arguments && initializer.arguments.length > 0)
			) {
				continue;
			}
			let expression: ts.Expression = initializer.expression;
			if (expression && ts.isParenthesizedExpression(expression)) {
				expression = expression.expression;
			}
			if (!expression || !ts.isClassExpression(expression)) continue;
			const uniqueName = `__YamiGlobal${++counter.value}`;
			const className = expression
				.getText(sourceFile)
				.replace(/^class(?:\s+[A-Za-z_$][\w$]*)?/, `class ${uniqueName}`);
			const variableName = declaration.name.getText(sourceFile);
			edits.push({
				start: statement.getStart(sourceFile),
				end: statement.getEnd(),
				text: `${className}\nlet ${variableName} = new ${uniqueName}();`
			});
		}
	}
	if (edits.length === 0) return source;
	edits.sort((a, b) => b.start - a.start);
	let result = source;
	for (const edit of edits) {
		result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
	}
	return result;
}

function collectTypeNames(source: string, file: string): string[] {
	const names: string[] = [];
	const sourceFile = ts.createSourceFile(
		file,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS
	);
	for (const statement of sourceFile.statements) {
		if (
			(ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) &&
			statement.name
		) {
			const name = statement.name.text;
			if (!names.includes(name)) names.push(name);
		}
	}
	return names;
}

function createRuntimeDeclarations(): { ambient: string; module: string } {
	const engineFiles = [...RUNTIME_FILES, 'main'].map((name) =>
		resolve(ROOT, 'src', `${name}.ts`)
	);
	const typeFile = resolve(ROOT, 'src', 'types.ts');
	const emitted: string[] = [];
	const options: ts.CompilerOptions = {
		declaration: true,
		emitDeclarationOnly: true,
		outDir: resolve(os.tmpdir(), 'template-arpg-types'),
		rootDir: ROOT,
		target: ts.ScriptTarget.ESNext,
		module: ts.ModuleKind.ESNext,
		moduleResolution: ts.ModuleResolutionKind.Bundler,
		strict: true,
		skipLibCheck: true,
		esModuleInterop: true,
		types: ['node'],
		lib: ['lib.esnext.d.ts', 'lib.dom.d.ts']
	};
	const host = ts.createCompilerHost(options, true);
	const defaultGetSourceFile = host.getSourceFile.bind(host);
	const transformed = new Map<string, string>();
	const counter = { value: 0 };
	for (const file of engineFiles) {
		transformed.set(
			path.resolve(file),
			transformTopLevelClasses(fs.readFileSync(file, 'utf8'), file, counter)
		);
	}
	host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
		const normalized = path.resolve(fileName);
		const source = transformed.get(normalized);
		if (source !== undefined) {
			return ts.createSourceFile(fileName, source, languageVersion, true, ts.ScriptKind.TS);
		}
		return defaultGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
	};
	host.writeFile = (fileName, data) => {
		if (fileName.endsWith('.d.ts')) emitted.push(data);
	};
	const program = ts.createProgram([...engineFiles, typeFile], options, host);
	program.emit();
	const diagnostics = ts
		.getPreEmitDiagnostics(program)
		.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
	if (diagnostics.length > 0) {
		throw new Error(
			ts.formatDiagnosticsWithColorAndContext(diagnostics, {
				getCurrentDirectory: () => ROOT,
				getCanonicalFileName: (fileName) => fileName,
				getNewLine: () => '\n'
			})
		);
	}
	const ambient = `${emitted.join('\n')}\n`;
	const typeNames = collectTypeNames(fs.readFileSync(typeFile, 'utf8'), typeFile);
	const exports = typeNames.includes('Plugin')
		? ''
		: '\nexport type { PluginScriptKind as Plugin, GlobalScriptKind as Global };\n';
	const module = `${ambient}export type { ${typeNames.join(', ')} };${exports}`;
	return { ambient, module };
}

function collectTopLevelBindings(
	source: string,
	file: string
): Array<{ name: string; writable: boolean }> {
	const bindings: Array<{ name: string; writable: boolean }> = [];
	const sourceFile = ts.createSourceFile(
		file,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS
	);
	const addName = (name: string, writable: boolean): void => {
		const existing = bindings.find((binding) => binding.name === name);
		if (existing) existing.writable ||= writable;
		else bindings.push({ name, writable });
	};
	for (const statement of sourceFile.statements) {
		if (
			ts.isClassDeclaration(statement) ||
			ts.isFunctionDeclaration(statement) ||
			ts.isEnumDeclaration(statement)
		) {
			if (
				statement.name &&
				!statement.modifiers?.some(
					(modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword
				)
			) {
				addName(statement.name.text, false);
			}
			continue;
		}
		if (
			ts.isVariableStatement(statement) &&
			!statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword)
		) {
			const writable = (statement.declarationList.flags & ts.NodeFlags.Const) === 0;
			for (const declaration of statement.declarationList.declarations) {
				const collect = (name: ts.BindingName): void => {
					if (ts.isIdentifier(name)) {
						addName(name.text, writable);
					} else {
						for (const element of name.elements) {
							if (ts.isBindingElement(element)) collect(element.name);
						}
					}
				};
				collect(declaration.name);
			}
		}
	}
	return bindings;
}

function createRuntimeSource(): string {
	const fileNames = [...RUNTIME_FILES, 'main'];
	const bindings: Array<{ name: string; writable: boolean }> = [
		{ name: 'axios', writable: false },
		{ name: 'ExcelJS', writable: false }
	];
	const chunks: string[] = ["import axios from 'axios';", "import ExcelJS from 'exceljs';"];
	for (const name of fileNames) {
		const file = resolve(ROOT, 'src', `${name}.ts`);
		const source = fs.readFileSync(file, 'utf8');
		for (const binding of collectTopLevelBindings(source, file)) {
			const existing = bindings.find((item) => item.name === binding.name);
			if (existing) existing.writable ||= binding.writable;
			else bindings.push(binding);
		}
		if (name !== 'main') chunks.push(source);
		else {
			const call = 'Game.initialize()';
			const index = source.lastIndexOf(call);
			chunks.push(index === -1 ? source : source.slice(0, index));
		}
	}
	const descriptors = bindings.map(({ name, writable }) => {
		const setter = writable ? `, set: (value) => { ${name} = value }` : '';
		return `\t${name}: { configurable: true, enumerable: true, get: () => ${name}${setter} }`;
	});
	chunks.push(`Object.defineProperties(globalThis, {\n${descriptors.join(',\n')}\n});`);
	chunks.push('Game.initialize();');
	return chunks.join('\n');
}

function runtimeBundlePlugin(): Plugin {
	const virtualId = 'virtual:runtime.ts';
	const resolvedId = '\0virtual:runtime.ts';
	return {
		name: 'template-arpg-runtime',
		resolveId(id) {
			if (id === virtualId) return resolvedId;
		},
		load(id) {
			if (id === resolvedId) return createRuntimeSource();
		}
	};
}

function templateSkeletonPlugin(): Plugin {
	return {
		name: 'template-arpg-skeleton',
		apply: 'build',
		closeBundle() {
			const dist = resolve(ROOT, 'dist');
			const scriptDir = resolve(dist, 'Script');
			fs.mkdirSync(scriptDir, { recursive: true });
			fs.copyFileSync(resolve(ROOT, 'src', 'yami.ts'), resolve(scriptDir, 'yami.ts'));
			const declarations = createRuntimeDeclarations();
			fs.writeFileSync(resolve(scriptDir, 'runtime.d.ts'), declarations.ambient);
			fs.writeFileSync(resolve(dist, 'index.d.ts'), declarations.module);
			fs.copyFileSync(resolve(ROOT, 'index.html'), resolve(dist, 'index.html'));
		}
	};
}

export default defineConfig({
	root: ROOT,
	publicDir: 'public',
	plugins: [runtimeBundlePlugin(), templateSkeletonPlugin()],
	build: {
		outDir: 'dist',
		emptyOutDir: true,
		target: 'esnext',
		minify: false,
		sourcemap: false,
		modulePreload: false,
		rollupOptions: {
			input: 'virtual:runtime.ts',
			external: ['electron', 'fs', 'fs/promises', 'path', 'os'],
			output: {
				format: 'es',
				entryFileNames: 'Dist/Script/runtime.js'
			}
		}
	}
});
