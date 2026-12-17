import Phaser from 'phaser'
export function mount(canvas) {
  return new Promise((resolve) => {
    new Phaser.Game({
      type: Phaser.CANVAS,
      canvas,
      width: 640,
      height: 360,
      banner: false,
      audio: { noAudio: true },
      scene: {
        create() {
          this.add.rectangle(320, 180, 84, 84, 0x56f5cb)
          this.game.events.once('postrender', () => {
            this.game.loop.sleep()
            resolve(() => this.game.step(performance.now(), 16))
          })
        },
      },
    })
  })
}
