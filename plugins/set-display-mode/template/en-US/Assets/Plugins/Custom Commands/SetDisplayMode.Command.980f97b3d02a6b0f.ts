export default class SwitchWindowDisplay implements Script<Command> {
  // 接口属性
  display!: 'windowed' | 'maximized' | 'fullscreen'

  call(): void {
    if (window.process) {
      Data.config.window.display = this.display
      const path = Loader.route('Data/config.json')
      const json = JSON.stringify(Data.config, null, 2)
      Data.writeFile(path, json)
      require('electron').ipcRenderer.send('set-display-mode', this.display)
    }
  }
}