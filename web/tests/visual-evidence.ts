import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { TestInfo } from '@playwright/test'
import pixelmatch from 'pixelmatch'

type Image = { width: number; height: number; data: Buffer }
const require = createRequire(import.meta.url)
const { PNG } = require('pngjs') as {
  PNG: {
    new (size: { width: number; height: number }): Image
    sync: { read(bytes: Buffer): Image; write(image: Image): Buffer }
  }
}

function compare(first: Image, second: Image) {
  if (first.width !== second.width || first.height !== second.height) {
    throw new Error('视觉比较需要相同的视口和 DPR')
  }
  const { width, height } = first
  const diff = new PNG({ width, height })
  const pixels = pixelmatch(first.data, second.data, diff.data, width, height, { threshold: 0.1 })
  return { pixels, image: PNG.sync.write(diff) }
}

function belowTopBar(image: Image, top: number) {
  const clipped = new PNG({ width: image.width, height: image.height - top });
  image.data.copy(clipped.data, 0, top * image.width * 4);
  return clipped;
}

async function loadBoard(board: string, width: number) {
  const file = new URL('../../docs/design/frontend/exports/' + board + '-' + width + '.png', import.meta.url);
  return PNG.sync.read(await readFile(fileURLToPath(file)));
}

export async function designEvidence(info: TestInfo, board: string, width: number, actual: Buffer, top = 0) {
  const label = board + '-' + width
  const reference = belowTopBar(await loadBoard(board, width), top)
  const result = compare(belowTopBar(PNG.sync.read(actual), top), reference)
  await info.attach(label + '-差异', { body: result.image, contentType: 'image/png' })
  const measurement = { differingPixels: result.pixels, totalPixels: reference.width * reference.height }
  await info.attach(label + '-像素计数', {
    body: JSON.stringify(measurement),
    contentType: 'application/json',
  })
  return measurement
}

export async function pixelCalibration(info: TestInfo, original: Buffer, repeat: Buffer, options: {
  board: string; width: number; toleratedPixels: number; shiftPixels: number; top?: number;
}) {
  const { board, width, toleratedPixels, shiftPixels, top = 0 } = options;
  const label = board + '-' + width;
  const first = belowTopBar(PNG.sync.read(original), top);
  const reference = belowTopBar(await loadBoard(board, width), top);
  const shifted = new PNG(first);
  const bytesPerRow = first.width * 4;
  const shiftBytes = shiftPixels * 4;
  for (let row = 0; row < first.height; row++) {
    const offset = row * bytesPerRow;
    for (let pixel = 0; pixel < shiftBytes; pixel += 4) first.data.copy(shifted.data, offset + pixel, offset, offset + 4);
    first.data.copy(shifted.data, offset + shiftBytes, offset, offset + bytesPerRow - shiftBytes);
  }
  const repeated = compare(first, belowTopBar(PNG.sync.read(repeat), top));
  const shiftedAgainstBoard = compare(reference, shifted);
  await info.attach(label + '-重复', { body: repeat, contentType: 'image/png' });
  await info.attach(label + '-偏移后与正式图差异', { body: shiftedAgainstBoard.image, contentType: 'image/png' });
  await info.attach(label + '-校准计数', {
    body: JSON.stringify({ repeat: repeated.pixels, shiftedAgainstBoard: shiftedAgainstBoard.pixels, shiftPixels, toleratedPixels }),
    contentType: 'application/json',
  });
  return { repeatedPixels: repeated.pixels, deliberateShiftRejected: shiftedAgainstBoard.pixels > toleratedPixels };
}
