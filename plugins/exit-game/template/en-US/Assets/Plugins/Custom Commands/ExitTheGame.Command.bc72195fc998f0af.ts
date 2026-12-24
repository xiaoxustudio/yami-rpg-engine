export default class ExitTheGame implements Script<Command> {
  call(): void {
    if (Stats.shell === 'electron') {
      window.close()
    }
  }
}