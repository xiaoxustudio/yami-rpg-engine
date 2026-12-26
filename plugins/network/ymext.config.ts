import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.network',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Network',
	description: 'Network commands extension for template-arpg',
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
		'runtime.commandGroups': [
			{
				id: 'network',
				i18nKey: 'network',
				title: 'Network',
				description: 'HTTP, file transfer and WebSocket commands',
				commands: [
					{
						id: 'c921b4b371c3912d',
						i18nKey: 'network.requestURL',
						title: 'Request URL',
						description:
							'Send an HTTP request through axios and trigger a callback event',
						keywords: 'requestURL,requestLink,http',
						script: 'Assets/Extensions/network/RequestURL.ts',
						parameters: [
							{
								key: 'url',
								type: 'string',
								title: 'URL',
								default: ''
							},
							{
								key: 'method',
								type: 'option',
								title: 'Method',
								default: 'GET',
								options: [
									{
										label: 'GET',
										value: 'GET'
									},
									{
										label: 'POST',
										value: 'POST'
									},
									{
										label: 'PUT',
										value: 'PUT'
									},
									{
										label: 'DELETE',
										value: 'DELETE'
									},
									{
										label: 'PATCH',
										value: 'PATCH'
									}
								]
							},
							{
								key: 'headers',
								type: 'param-list',
								title: 'Headers',
								description: '',
								default: []
							},
							{
								key: 'data',
								type: 'param-list',
								title: 'Data',
								description: '',
								default: []
							},
							{
								key: 'callback',
								type: 'file',
								title: 'Callback Event',
								filter: 'event',
								default: ''
							}
						]
					},
					{
						id: 'ff5a0fadb8ceeb4c',
						i18nKey: 'network.downloadFile',
						title: 'Download File',
						description: 'Download a file and trigger callback and progress events',
						keywords: 'downloadFile,download,http',
						script: 'Assets/Extensions/network/DownloadFile.ts',
						parameters: [
							{
								key: 'url',
								type: 'string',
								title: 'URL',
								default: ''
							},
							{
								key: 'method',
								type: 'option',
								title: 'Method',
								default: 'GET',
								options: [
									{
										label: 'GET',
										value: 'GET'
									},
									{
										label: 'POST',
										value: 'POST'
									},
									{
										label: 'PUT',
										value: 'PUT'
									},
									{
										label: 'DELETE',
										value: 'DELETE'
									},
									{
										label: 'PATCH',
										value: 'PATCH'
									}
								]
							},
							{
								key: 'headers',
								type: 'param-list',
								title: 'Headers',
								description: '',
								default: []
							},
							{
								key: 'data',
								type: 'param-list',
								title: 'Data',
								description: '',
								default: []
							},
							{
								key: 'callback',
								type: 'file',
								title: 'Callback Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'rateCallback',
								type: 'file',
								title: 'Progress Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'isBackground',
								type: 'boolean',
								title: 'Background Download',
								default: false
							},
							{
								key: 'isBackgroundPath',
								type: 'string',
								title: 'Background Path',
								default: ''
							}
						]
					},
					{
						id: 'f2aa278318b52cd9',
						i18nKey: 'network.uploadFile',
						title: 'Upload File',
						description: 'Upload a local file with multipart form data',
						keywords: 'uploadFile,upload,http',
						script: 'Assets/Extensions/network/UploadFile.ts',
						parameters: [
							{
								key: 'url',
								type: 'string',
								title: 'URL',
								default: ''
							},
							{
								key: 'method',
								type: 'option',
								title: 'Method',
								default: 'POST',
								options: [
									{
										label: 'POST',
										value: 'POST'
									},
									{
										label: 'PUT',
										value: 'PUT'
									},
									{
										label: 'PATCH',
										value: 'PATCH'
									}
								]
							},
							{
								key: 'path',
								type: 'string',
								title: 'Local Path',
								default: ''
							},
							{
								key: 'field',
								type: 'string',
								title: 'Field Name',
								default: 'file'
							},
							{
								key: 'headers',
								type: 'param-list',
								title: 'Headers',
								description: '',
								default: []
							},
							{
								key: 'callback',
								type: 'file',
								title: 'Callback Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'rateCallback',
								type: 'file',
								title: 'Progress Event',
								filter: 'event',
								default: ''
							}
						]
					},
					{
						id: '64b9ab3b8b26f54b',
						i18nKey: 'network.httpRequest',
						title: 'HTTP Request',
						description:
							'General HTTP request with timeout, response type, credentials and auth options',
						keywords: 'httpRequest,http,request',
						script: 'Assets/Extensions/network/HttpRequest.ts',
						parameters: [
							{
								key: 'url',
								type: 'string',
								title: 'URL',
								default: ''
							},
							{
								key: 'method',
								type: 'option',
								title: 'Method',
								default: 'GET',
								options: [
									{
										label: 'GET',
										value: 'GET'
									},
									{
										label: 'POST',
										value: 'POST'
									},
									{
										label: 'PUT',
										value: 'PUT'
									},
									{
										label: 'DELETE',
										value: 'DELETE'
									},
									{
										label: 'PATCH',
										value: 'PATCH'
									}
								]
							},
							{
								key: 'headers',
								type: 'param-list',
								title: 'Headers',
								description: '',
								default: []
							},
							{
								key: 'data',
								type: 'param-list',
								title: 'Data',
								description: '',
								default: []
							},
							{
								key: 'callback',
								type: 'file',
								title: 'Callback Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'timeout',
								type: 'number',
								title: 'Timeout',
								minimum: 0,
								default: 0
							},
							{
								key: 'responseType',
								type: 'option',
								title: 'Response Type',
								default: 'json',
								options: [
									{
										label: 'json',
										value: 'json'
									},
									{
										label: 'text',
										value: 'text'
									},
									{
										label: 'blob',
										value: 'blob'
									},
									{
										label: 'arraybuffer',
										value: 'arraybuffer'
									},
									{
										label: 'document',
										value: 'document'
									},
									{
										label: 'stream',
										value: 'stream'
									}
								]
							},
							{
								key: 'withCredentials',
								type: 'boolean',
								title: 'With Credentials',
								default: false
							},
							{
								key: 'authUser',
								type: 'string',
								title: 'Auth User',
								default: ''
							},
							{
								key: 'authPass',
								type: 'string',
								title: 'Auth Password',
								default: ''
							}
						]
					},
					{
						id: '2ae772d6a7b01039',
						i18nKey: 'network.webSocketConnect',
						title: 'WebSocket Connect',
						description: 'Connect to a WebSocket endpoint and bind lifecycle events',
						keywords: 'webSocketConnect,websocket,ws',
						script: 'Assets/Extensions/network/WebSocketConnect.ts',
						parameters: [
							{
								key: 'url',
								type: 'string',
								title: 'URL',
								default: ''
							},
							{
								key: 'id',
								type: 'string',
								title: 'Connection ID',
								default: ''
							},
							{
								key: 'protocols',
								type: 'string',
								title: 'Protocols',
								default: ''
							},
							{
								key: 'onOpen',
								type: 'file',
								title: 'On Open Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'onMessage',
								type: 'file',
								title: 'On Message Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'onError',
								type: 'file',
								title: 'On Error Event',
								filter: 'event',
								default: ''
							},
							{
								key: 'onClose',
								type: 'file',
								title: 'On Close Event',
								filter: 'event',
								default: ''
							}
						]
					},
					{
						id: '594dba2584c60112',
						i18nKey: 'network.webSocketSend',
						title: 'WebSocket Send',
						description: 'Send data through an open WebSocket connection',
						keywords: 'webSocketSend,websocket,send',
						script: 'Assets/Extensions/network/WebSocketSend.ts',
						parameters: [
							{
								key: 'id',
								type: 'string',
								title: 'Connection ID',
								default: ''
							},
							{
								key: 'data',
								type: 'string',
								title: 'Data',
								default: ''
							}
						]
					},
					{
						id: 'e6b2314996c83a9c',
						i18nKey: 'network.webSocketClose',
						title: 'WebSocket Close',
						description: 'Close an open WebSocket connection',
						keywords: 'webSocketClose,websocket,close',
						script: 'Assets/Extensions/network/WebSocketClose.ts',
						parameters: [
							{
								key: 'id',
								type: 'string',
								title: 'Connection ID',
								default: ''
							},
							{
								key: 'code',
								type: 'number',
								title: 'Close Code',
								minimum: 0,
								default: 0
							},
							{
								key: 'reason',
								type: 'string',
								title: 'Reason',
								default: ''
							}
						]
					}
				]
			}
		]
	}
} satisfies PluginManifest;
