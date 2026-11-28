import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { TestInfo } from '@playwright/test'
import pixelmatch from 'pixelmatch'

type Image = { width: number; height: number; data: Buffer }
type Region = { top?: number; left?: number; right?: number; bottom?: number }
type PixelmatchOptions = Parameters<typeof pixelmatch>[5];
type ComparisonOptions = { pixelmatch?: PixelmatchOptions; excludedRegions?: Required<Region>[]; measureRgb?: boolean }
const require = createRequire(import.meta.url)
const { PNG } = require('pngjs') as {
  PNG: {
    new (size: { width: number; height: number }): Image
    sync: { read(bytes: Buffer): Image; write(image: Image): Buffer }
  }
}

function compare(first: Image, second: Image, options?: PixelmatchOptions) {
  if (first.width !== second.width || first.height !== second.height) {
    throw new Error('视觉比较需要相同的视口和 DPR')
  }
  const { width, height } = first
  const diff = new PNG({ width, height })
  const pixels = pixelmatch(first.data, second.data, diff.data, width, height, { threshold: 0.1, ...options })
  return { pixels, image: PNG.sync.write(diff) }
}

function rgbBounds(first: Image, second: Image) {
  let maxChannelDelta = 0;
  let left = first.width;
  let top = first.height;
  let right = 0;
  let bottom = 0;
  for (let i = 0; i < first.data.length; i += 4) {
    const delta = Math.max(Math.abs(first.data[i] - second.data[i]), Math.abs(first.data[i + 1] - second.data[i + 1]),
      Math.abs(first.data[i + 2] - second.data[i + 2]));
    if (!delta) continue;
    maxChannelDelta = Math.max(maxChannelDelta, delta);
    const pixel = i / 4;
    const x = pixel % first.width;
    const y = Math.floor(pixel / first.width);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  return { maxChannelDelta, bounds: maxChannelDelta ? { left, top, right, bottom } : null };
}

function cropRegion(image: Image, { top = 0, left = 0, right = image.width, bottom = image.height }: Region = {}) {
  if (left < 0 || top < 0 || right > image.width || bottom > image.height || right <= left || bottom <= top) {
    throw new Error('比较区域必须在画板内')
  }
  const clipped = new PNG({ width: right - left, height: bottom - top })
  for (let y = top; y < bottom; y++) {
    image.data.copy(clipped.data, (y - top) * clipped.width * 4, (y * image.width + left) * 4, (y * image.width + right) * 4)
  }
  return clipped
}

function withReference(browser: Image, design: Image, region?: Region) {
  if (browser.width !== design.width || browser.height !== design.height) {
    throw new Error('正式画板与浏览器必须使用相同的视口和 DPR')
  }
  return [cropRegion(browser, region), cropRegion(design, region)]
}

async function loadBoard(board: string, width: number) {
  const file = new URL('../../docs/design/frontend/exports/' + board + '-' + width + '.png', import.meta.url);
  return PNG.sync.read(await readFile(fileURLToPath(file)));
}

export async function designEvidence(info: TestInfo, board: string, width: number, actual: Buffer, top = 0) {
  return attachComparison(info, board + '-' + width, actual, await loadBoard(board, width), { top })
}

export async function variantEvidence(info: TestInfo, label: string, actual: Buffer, reference: Buffer,
  region?: Region, options?: ComparisonOptions) {
  return attachComparison(info, label, actual, PNG.sync.read(reference), region, options)
}

export async function componentEvidence(info: TestInfo, label: string, actual: Buffer, reference: Buffer,
  browserRegion: Region, designRegion: Region) {
  const browser = cropRegion(PNG.sync.read(actual), browserRegion);
  const design = cropRegion(PNG.sync.read(reference), designRegion);
  return attachComparison(info, label, PNG.sync.write(browser), design);
}

async function attachComparison(info: TestInfo, label: string, actual: Buffer, original: Image,
  region?: Region, options?: ComparisonOptions) {
  const [screen, reference] = withReference(PNG.sync.read(actual), original, region)
  const result = compare(screen, reference, options?.pixelmatch)
  const images = [
    { name: '浏览器', bytes: PNG.sync.write(screen) },
    { name: '正式画板', bytes: PNG.sync.write(reference) },
    { name: '差异', bytes: result.image },
  ]
  const excludedRegions = options?.excludedRegions;
  let comparedScreen = screen;
  let comparedReference = reference;
  let withoutExcluded: { pixels: number; image: Buffer } | undefined;
  if (excludedRegions?.length) {
    const masked = [screen, reference].map(image => {
      const data = Buffer.from(image.data);
      for (const { top, left, right, bottom } of excludedRegions) {
        for (let y = top; y < bottom; y++) data.fill(0, (y * image.width + left) * 4, (y * image.width + right) * 4);
      }
      return { ...image, data };
    });
    [comparedScreen, comparedReference] = masked;
    withoutExcluded = compare(comparedScreen, comparedReference, options?.pixelmatch);
    images.push({ name: '按批准范围排除后的差异', bytes: withoutExcluded.image });
  }
  await Promise.all(images.map(async ({ name, bytes }) => {
    const path = info.outputPath(label + '-' + name + '.png')
    await writeFile(path, bytes)
    await info.attach(label + '-' + name, { path, contentType: 'image/png' })
  }))
  const measurement = { differingPixels: result.pixels, totalPixels: reference.width * reference.height, region,
    ...(withoutExcluded && { excludedRegions, differingPixelsOutsideExcluded: withoutExcluded.pixels,
      differingPixelsWithinExcluded: result.pixels - withoutExcluded.pixels }),
    ...(options?.measureRgb && { rgb: rgbBounds(comparedScreen, comparedReference) }) }
  const measurementPath = info.outputPath(label + '.pixels.json')
  await writeFile(measurementPath, JSON.stringify(measurement))
  await info.attach(label + '-像素计数', { path: measurementPath, contentType: 'application/json' })
  return measurement
}

export async function pixelCalibration(info: TestInfo, original: Buffer, repeat: Buffer, options: {
  board: string; width: number; toleratedPixels: number; shiftPixels: number; top?: number; reference?: Buffer; region?: Region;
}) {
  const { board, width, toleratedPixels, shiftPixels, top = 0, region = { top } } = options;
  const label = board + '-' + width;
  const design = options.reference ? PNG.sync.read(options.reference) : await loadBoard(board, width);
  const [first, reference] = withReference(PNG.sync.read(original), design, region);
  const shifted = new PNG(first);
  const bytesPerRow = first.width * 4;
  const shiftBytes = shiftPixels * 4;
  for (let row = 0; row < first.height; row++) {
    const offset = row * bytesPerRow;
    for (let pixel = 0; pixel < shiftBytes; pixel += 4) first.data.copy(shifted.data, offset + pixel, offset, offset + 4);
    first.data.copy(shifted.data, offset + shiftBytes, offset, offset + bytesPerRow - shiftBytes);
  }
  const repeated = compare(first, cropRegion(PNG.sync.read(repeat), region));
  const shiftedAgainstBoard = compare(reference, shifted);
  await info.attach(label + '-重复', { body: repeat, contentType: 'image/png' });
  await info.attach(label + '-偏移后与正式图差异', { body: shiftedAgainstBoard.image, contentType: 'image/png' });
  const calibrationPath = info.outputPath(label + '.calibration.json');
  await writeFile(calibrationPath, JSON.stringify({
    repeat: repeated.pixels, shiftedAgainstBoard: shiftedAgainstBoard.pixels, shiftPixels, toleratedPixels, region,
  }));
  await info.attach(label + '-校准计数', { path: calibrationPath, contentType: 'application/json' });
  return { repeatedPixels: repeated.pixels, deliberateShiftRejected: shiftedAgainstBoard.pixels > toleratedPixels };
}

function translateDialog(image: Image, xOffset: number, yOffset: number) {
  const { width, height } = image;
  const shifted = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    const sourceRow = Math.min(height - 1, Math.max(0, y - yOffset)) * width;
    for (let x = 0; x < width; x++) {
      const source = (sourceRow + Math.min(width - 1, Math.max(0, x - xOffset))) * 4;
      image.data.copy(shifted.data, (y * width + x) * 4, source, source + 4);
    }
  }
  return shifted;
}

export async function dialogEvidence(info: TestInfo, name: string, viewportWidth: number, first: Buffer, repeat: Buffer) {
  const label = name + '-' + viewportWidth;
  const browser = PNG.sync.read(first);
  const design = PNG.sync.read(await readFile(new URL('../../docs/design/frontend/exports/' + name + '.png', import.meta.url)));
  const browserRepeat = PNG.sync.read(repeat);
  const region = { right: Math.min(browser.width, design.width), bottom: Math.min(browser.height, design.height) };
  const browserRegion = cropRegion(browser, region);
  const designRegion = cropRegion(design, region);
  const designDiff = compare(browserRegion, designRegion);
  const repeated = compare(browser, browserRepeat);
  const directions = [
    { direction: 'right', x: 1, y: 0 }, { direction: 'left', x: -1, y: 0 },
    { direction: 'down', x: 0, y: 1 }, { direction: 'up', x: 0, y: -1 },
  ];
  const probes = [1, 2, 4].flatMap(distance => directions.map(({ direction, x, y }) => {
    const difference = compare(designRegion, translateDialog(browserRegion, x * distance, y * distance));
    return { direction, distance, ...difference };
  }));
  const toleratedPixels = 3_200;
  const dimensionsMatch = browser.width === design.width && browser.height === design.height;
  const evidence = {
    name, viewportWidth,
    browser: [browser.width, browser.height],
    design: [design.width, design.height],
    region,
    differingPixels: designDiff.pixels,
    repeatedPixels: repeated.pixels,
    shiftedAgainstDesign: probes.map(({ direction, distance, pixels }) => ({ direction, distance, pixels })),
    toleratedPixels,
  };
  const artifacts = [
    [label + '-browser.png', first],
    [label + '-openpencil.png', PNG.sync.write(design)],
    [label + '-difference.png', designDiff.image],
    [label + '-shifted-difference.png', probes[0].image],
    [label + '.pixels.json', JSON.stringify(evidence, null, 2)],
  ] as const;
  await Promise.all(artifacts.map(([file, contents]) => writeFile(info.outputPath(file), contents)));
  return {
    name,
    dimensionsMatch,
    designMatches: designDiff.pixels <= toleratedPixels,
    calibrationPasses: dimensionsMatch && repeated.pixels === 0 && probes.every(probe => probe.pixels > toleratedPixels),
  };
}
