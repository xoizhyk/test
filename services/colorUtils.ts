import type { RGB, ColorGradeParams } from '../types';

// --- Color Space Conversions (sRGB <-> Linear) ---

/**
 * Converts a gamma-encoded sRGB color component [0,1] to linear space.
 */
function srgbToLinear(c: number): number {
    c = Math.max(0, c);
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Converts a linear color component [0,1] to gamma-encoded sRGB space.
 */
function linearToSrgb(c: number): number {
    c = Math.max(0, c);
    return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
}

/**
 * Converts a full sRGB color [0,1] to linear space.
 */
export function srgbToLinearRGB(color: RGB): RGB {
    return color.map(srgbToLinear) as RGB;
}

/**
 * Converts a full linear color [0,1] to sRGB space.
 */
export function linearToSrgbRGB(color: RGB): RGB {
    return color.map(linearToSrgb) as RGB;
}


// --- Color Grading Functions ---

/**
 * Applies saturation adjustment to a color.
 */
function applySaturation(color: RGB, saturation: number): RGB {
    // Standard luminance weights for linear RGB
    const luminance = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
    const grey: RGB = [luminance, luminance, luminance];
    
    const out: RGB = [0, 0, 0];
    out[0] = grey[0] + saturation * (color[0] - grey[0]);
    out[1] = grey[1] + saturation * (color[1] - grey[1]);
    out[2] = grey[2] + saturation * (color[2] - grey[2]);

    return out;
}

/**
 * Applies a full color grade (Lift, Gamma, Gain, Saturation) to a linear RGB color.
 */
export function applyColorGrade(color: RGB, params: ColorGradeParams): RGB {
    const { lift, gamma, gain, saturation } = params;
    let out: RGB = [...color];

    // 1. Apply Gain (multiplicative) - affects highlights
    out[0] *= gain[0];
    out[1] *= gain[1];
    out[2] *= gain[2];

    // 2. Apply Gamma (power function) - affects midtones
    // The 1.0/gamma convention is standard for tools where >1 lightens mids.
    out[0] = Math.pow(Math.max(0, out[0]), 1.0 / Math.max(0.01, gamma[0]));
    out[1] = Math.pow(Math.max(0, out[1]), 1.0 / Math.max(0.01, gamma[1]));
    out[2] = Math.pow(Math.max(0, out[2]), 1.0 / Math.max(0.01, gamma[2]));
    
    // 3. Apply Lift (additive) - affects shadows
    out[0] += lift[0];
    out[1] += lift[1];
    out[2] += lift[2];

    // 4. Apply Saturation
    if (saturation !== 1.0) {
        out = applySaturation(out, saturation);
    }
    
    return out;
}