import { MeshToonMaterial } from 'three'
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Application } from 'playcanvas'
import { Graphics } from 'pixi.js'
import Phaser from 'phaser'
import Konva from 'konva'
declare const canvas: HTMLCanvasElement
new MeshToonMaterial({ color: 0x56f5cb })
new Engine(canvas, false)
new Application(canvas)
new Graphics().rect(0, 0, 84, 84)
new Phaser.Game({ canvas, type: Phaser.CANVAS })
new Konva.Layer()
canvas.getContext('2d')?.fillRect(0, 0, 84, 84)
