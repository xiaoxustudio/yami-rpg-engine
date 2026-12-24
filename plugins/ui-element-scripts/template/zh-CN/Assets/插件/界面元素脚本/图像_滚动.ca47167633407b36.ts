export default class Image_Scrolling implements Script<ImageElement> {
  // 接口属性
  velocityX!: number
  velocityY!: number

  // 脚本属性
  image!: ImageElement

  onStart(element: ImageElement): void {
    if (element instanceof ImageElement) {
      this.image = element
    } else {
      this.update = Function.empty
    }
  }

  update(deltaTime: number): void {
    this.image.shiftX += this.velocityX * deltaTime / 1000
    this.image.shiftY += this.velocityY * deltaTime / 1000
  }
}