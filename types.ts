import type { LUT_TYPES } from './constants';

export type LutType = typeof LUT_TYPES[number];

export interface LutRequest {
  lutType: LutType;
}

export interface ImageData {
  base64: string;
  mimeType: string;
}

export type RGB = [number, number, number];
export type LAB = [number, number, number];
export type HSV = [number, number, number];
export type XYZ = [number, number, number];

export interface ColorGradeParams {
  lift: RGB;
  gamma: RGB;
  gain: RGB;
  saturation: number;
}

export interface ColorShade {
  name: string;
  shades: string[];
}

export interface PaletteResponse {
  mood: string;
  palette: ColorShade[];
}
