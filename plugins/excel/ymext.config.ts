import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.excel',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Excel',
	description: 'Excel extension for template-arpg',
	author: '',
	version: '1.0.0',
	engines: {
		editor: '^1.0.0',
		core: '^1.0.0',
		pluginApi: '^2.0.0'
	},
	activationEvents: ['onTemplate:template-arpg'],
	devEntry: './src/index.ts',
	entries: {
		editor: './dist/editor.js'
	},
	contributes: {
		'runtime.commands': [
			{
				id: '54a6570d8aa52362',
				title: 'Excel操作',
				description:
					'Excel操作\n默认是从1开始\ndeps module: exceljs\nPS：读取Excel文件，转换为二维数组在主事件运行，其他操作都是在回调事件运行',
				alias: '',
				keywords: 'excel',
				parameters: [
					{
						key: 'operation',
						type: 'option',
						title: '操作类型',
						description:
							'读取Excel文件：读取Excel文件\n写入Excel文件：写入Excel文件（只能在回调事件中运行）\n转换为二维数组：将Excel文件转换为二维数组\n获取行：获取Excel文件中指定行的数据\n获取列：获取Excel文件中指定列的数据\n获取行列值：获取Excel文件中指定行列的值\n回送数组：将二维数组回送到指定Excel对象中（类似于commit操作），当你修改数据后，需要调用此操作才能将已修改数据提交到Excel对象中',
						options: [
							{
								label: '读取Excel文件',
								value: 'read'
							},
							{
								label: '写入Excel文件',
								value: 'write'
							},
							{
								label: '转换为二维数组',
								value: 'to-array'
							},
							{
								label: '获取行',
								value: 'get-row'
							},
							{
								label: '获取列',
								value: 'get-column'
							},
							{
								label: '获取行列值',
								value: 'get-cell'
							},
							{
								label: '回送数组',
								value: 'reserve-array'
							}
						],
						default: 'read'
					},
					{
						key: 'getterData',
						type: 'variable-setter',
						title: '操作对象',
						default: ''
					},
					{
						key: 'filePath',
						type: 'string',
						title: '文件路径',
						description:
							'路径操作符：\n$ ：指向当前Assets文件夹\n% ：指向当前工程项目文件夹\n也可以使用GUID',
						default: ''
					},
					{
						key: 'outputVariableString',
						type: 'string',
						title: '输出变量',
						default: ''
					},
					{
						key: 'sheetIndex',
						type: 'number',
						title: '工作表索引',
						default: 1,
						description: '第几个工作表，默认从1开始'
					},
					{
						key: 'inhertEvent',
						type: 'boolean',
						title: '继承',
						default: false,
						description: '继承事件上下文'
					},
					{
						key: 'commandFile',
						type: 'file',
						title: '回调事件',
						description: '本地变量：@index-> 工作表索引、@result-> 转换过后的数据',
						filter: 'command',
						default: ''
					},
					{
						key: 'Index',
						type: 'number',
						title: '索引',
						description: '默认从1开始（行）',
						default: 1
					},
					{
						key: 'IndexColumn',
						type: 'string',
						title: '索引',
						description: '默认从1开始（列），可使用字母A-Z（行）',
						default: 1
					},
					{
						key: 'noEmpty',
						type: 'boolean',
						title: '忽略空值',
						default: false
					},
					{
						key: 'outputVariableRow',
						type: 'variable-setter',
						title: '输出变量',
						default: ''
					},
					{
						key: 'outputVariableColumn',
						type: 'variable-setter',
						title: '输出变量',
						default: ''
					},
					{
						key: 'outputVariableCell',
						type: 'variable-setter',
						title: '输出变量',
						default: ''
					}
				],
				script: 'Assets/Extensions/excel/ExcelCommand.ts',
				enabled: true,
				i18nKey: 'excelCommand'
			}
		]
	}
} satisfies PluginManifest;
