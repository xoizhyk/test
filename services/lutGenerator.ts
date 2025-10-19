import { analyzeImageGrade, extractPaletteAndMood } from './geminiService';
import type { ImageData, RGB, ColorGradeParams, PaletteResponse } from '../types';
import { 
    srgbToLinearRGB,
    linearToSrgbRGB,
    applyColorGrade,
} from './colorUtils';

type StatusCallback = (message: string) => void;
type MappingFunction = (color: RGB) => RGB;

/**
 * Creates a color transformation function based on parameters from the Gemini API.
 */
function makeMappingFromColorParams(params: ColorGradeParams): MappingFunction {
    return (sample: RGB): RGB => {
        // 1. The input sample from the LUT grid is sRGB. Convert to linear for math.
        const linearSample = srgbToLinearRGB(sample);
        
        // 2. Apply the color grading operations (LGG, Saturation) in linear space.
        const gradedLinear = applyColorGrade(linearSample, params);

        // 3. Convert the result back to gamma-encoded sRGB for the LUT file.
        const finalRgb = linearToSrgbRGB(gradedLinear);
        
        // 4. Clamp the final values to the valid [0, 1] range.
        return finalRgb.map(c => Math.max(0, Math.min(1, c))) as RGB;
    };
}

/**
 * Builds the content of a .cube LUT file from color grade parameters.
 */
export function buildLutString(params: ColorGradeParams, size: number): string {
    const mappingFn = makeMappingFromColorParams(params);

    let lutStr = `TITLE "AI-Generated LUT (gemini-2.5-pro)"\n\n`;
    lutStr += `LUT_3D_SIZE ${size}\n`;
    lutStr += `DOMAIN_MIN 0.0 0.0 0.0\n`;
    lutStr += `DOMAIN_MAX 1.0 1.0 1.0\n\n`;

    const table: string[] = [];
    // Standard .cube order is R-major, so the red component changes fastest.
    for (let b = 0; b < size; b++) {
        for (let g = 0; g < size; g++) {
            for (let r = 0; r < size; r++) {
                const inColor: RGB = [
                    r / (size - 1),
                    g / (size - 1),
                    b / (size - 1),
                ];
                const outColor = mappingFn(inColor);
                table.push(`${outColor[0].toFixed(6)} ${outColor[1].toFixed(6)} ${outColor[2].toFixed(6)}`);
            }
        }
    }
    return lutStr + table.join('\n');
}

/**
 * Orchestrates the initial calls to Gemini to get both palette and color grade parameters.
 */
export async function generateInitialGradeAndPalette(
    imageData: ImageData, 
    onStatus: StatusCallback,
): Promise<{ palette: PaletteResponse, params: ColorGradeParams }> {
  try {
    // Run both calls in parallel for efficiency
    onStatus('Extracting color palette & grade...');
    
    const [palette, params] = await Promise.all([
        extractPaletteAndMood(imageData),
        analyzeImageGrade(imageData)
    ]);
    
    onStatus('Constructing LUT...');
    return { palette, params };

  } catch (e) {
    console.error("Error during initial grade generation:", e);
    // Re-throw the error so it can be caught by the UI component
    throw e;
  }
}