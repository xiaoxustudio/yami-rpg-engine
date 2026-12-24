export default class Steamworks {
  // 接口属性
  appId!: number
  verify!: boolean

  onStart(): void {
    if (window.process) {
      try {
        const steamworks = require(this.getSteamworksPath())
        const client = steamworks.init(this.appId)
        Object.setPrototypeOf(this, client)
      } catch (error) {
        if (Stats.debug) {
          console.error(error)
        } else if (this.verify) {
          window.close()
        }
      }
    }
  }

  /**
   * 获取steamworks路径
   * @returns 路径字符串
   */
  getSteamworksPath(): string {
    if (Stats.debug) {
      let match
      const regexp = /^--app-path=(.+)$/
      for (const arg of process.argv) {
        if (match = arg.match(regexp)) {
          return require('path').resolve(match[1], 'node_modules', 'steamworks.js')
        }
      }
    }
    return 'steamworks.js'
  }
}