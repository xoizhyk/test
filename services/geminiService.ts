import { GoogleGenAI, Type } from "@google/genai";
import type { ImageData, ColorGradeParams, PaletteResponse } from "../types";

const gradeSchema = {
  type: Type.OBJECT,
  properties: {
    lift: {
      type: Type.ARRAY,
      description: 'RGB color shift for shadows [R, G, B]. Values typically between -0.1 and 0.1.',
      items: { type: Type.NUMBER },
    },
    gamma: {
      type: Type.ARRAY,
      description: 'RGB gamma adjustment for midtones [R, G, B]. Values typically between 0.8 and 1.2. A value of 1.0 is neutral.',
      items: { type: Type.NUMBER },
    },
    gain: {
      type: Type.ARRAY,
      description: 'RGB multiplier for highlights [R, G, B]. Values typically between 0.9 and 1.1. A value of 1.0 is neutral.',
      items: { type: Type.NUMBER },
    },
    saturation: {
      type: Type.NUMBER,
      description: 'Overall saturation multiplier. 1.0 is no change. 1.2 is a 20% boost.'
    }
  },
  required: ['lift', 'gamma', 'gain', 'saturation']
};

const gradePrompt = `Analyze the color grade of the provided image. Your goal is not just to replicate the look, but to enhance it to be brighter, lovelier, and more beautiful, while also improving its contrast, clarity, and richness, making it perfect for romantic photography.

Create a professional color grade that:
- Maintains deep, rich shadows while revealing subtle detail, preventing a 'crushed' or washed-out look.
- Adds punch and dimension to the mid-tones, enhancing skin tones to look healthy and pleasing.
- Keeps the highlights soft and controlled, avoiding harsh clipping.
- Boosts vibrancy and saturation slightly to make the colors pop in a natural, beautiful way.

Based on this enhanced interpretation, provide precise numerical values for a 3-way color corrector (lift, gamma, gain) and a master saturation control.
The output must be a single, valid JSON object that strictly adheres to the provided schema. Do not include any text, explanations, code block fences (\`\`\`json), or markdown formatting outside of the JSON object itself. Ensure all string values within the JSON are properly escaped (e.g., use \\" for double quotes inside a string).

- Lift adjusts the shadows. Positive values add color, negative values subtract it.
- Gamma adjusts the midtones. A value > 1.0 brightens the midtones, < 1.0 darkens them.
- Gain adjusts the highlights. A value > 1.0 brightens the highlights, < 1.0 darkens them.
- Saturation is a multiplier for color intensity.
`;

const paletteSchema = {
  type: Type.OBJECT,
  properties: {
    mood: {
      type: Type.STRING,
      description: 'A short, descriptive summary of the image\'s color mood (e.g., "Warm & Cinematic", "Cool & Moody", "Faded Vintage").'
    },
    palette: {
      type: Type.ARRAY,
      description: 'An array of 4-6 color groups. Each group should represent a key color theme from the image.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description: 'A descriptive name for the color group (e.g., "Sky Blues", "Golden Highlights", "Shadow Tones").'
          },
          shades: {
            type: Type.ARRAY,
            description: 'An array of 3-5 hex color codes (#RRGGBB) representing a gradient or shade variation for this color group, ordered from darkest to lightest.',
            items: { type: Type.STRING }
          }
        },
        required: ['name', 'shades']
      }
    }
  },
  required: ['mood', 'palette']
};

const palettePrompt = `Analyze the provided image to understand its color story.
1. Identify a concise, descriptive mood (e.g., "Warm & Cinematic", "Cool & Moody", "Faded Vintage").
2. Extract the key color themes. For each theme, generate a palette of shades.
This should result in 4-6 distinct color groups. Each group must have a descriptive name and a corresponding array of 3-5 hex color codes (#RRGGBB) that form a smooth gradient from darkest to lightest.

The output must be a single, valid JSON object that strictly adheres to the provided schema. Do not include any text, explanations, code block fences (\`\`\`json), or markdown formatting outside of the JSON object itself. Ensure all string values within the JSON are properly escaped (e.g., use \\" for double quotes inside a string).`;

const autoAdjustShadesSchema = {
    type: Type.OBJECT,
    properties: {
      shades: {
        type: Type.ARRAY,
        description: 'An array of hex color codes (#RRGGBB) representing a re-balanced, harmonious gradient for the color group, ordered from darkest to lightest.',
        items: { type: Type.STRING }
      }
    },
    required: ['shades']
};


async function callGemini<T>(parts: ({ text: string } | { inlineData: { mimeType: string, data: string }})[], prompt: string, schema: object): Promise<T> {
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
    
        const allParts = [...parts, { text: prompt }];
    
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-pro',
            contents: { parts: allParts },
            config: {
                responseMimeType: "application/json",
                responseSchema: schema,
            }
        });
    
        const jsonText = response.text.trim();
        return JSON.parse(jsonText) as T;

    } catch (error) {
        console.error("Error calling Gemini API:", error);
        if (error instanceof Error && error.message.includes('SAFETY')) {
            throw new Error("The request was blocked by the safety filter. Try a different image.");
        }
        throw new Error("The AI model failed to process the request. This can happen with unusual images or during high API traffic. Please try again.");
    }
}


export async function analyzeImageGrade(imageData: ImageData): Promise<ColorGradeParams> {
  const imagePart = { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } };
  const params = await callGemini<ColorGradeParams>([imagePart], gradePrompt, gradeSchema);
  if (!params.lift || !params.gamma || !params.gain || params.saturation === undefined) {
    throw new Error("AI response was missing required color parameters.");
  }
  return params;
}

export async function extractPaletteAndMood(imageData: ImageData): Promise<PaletteResponse> {
    const imagePart = { inlineData: { mimeType: imageData.mimeType, data: imageData.base64 } };
    const params = await callGemini<PaletteResponse>([imagePart], palettePrompt, paletteSchema);
    if (!params.mood || !params.palette || !Array.isArray(params.palette) || params.palette.some(p => !p.name || !p.shades || !Array.isArray(p.shades))) {
        throw new Error("AI response was missing required palette parameters.");
    }
    return params;
}

export async function getGradeFromPalette(newPalette: PaletteResponse, baseParams: ColorGradeParams): Promise<ColorGradeParams> {
    const prompt = `You are an expert colorist AI. A color grade was generated with these parameters: ${JSON.stringify(baseParams)}. The user has now modified the aesthetic palette to this: ${JSON.stringify(newPalette.palette)} with the mood "${newPalette.mood}".
    Your task is to generate new color grade parameters (lift, gamma, gain, saturation) that reflect the user's desired palette changes while maintaining the overall structure and feel of the original grade.
    The output must be a single, valid JSON object that strictly adheres to the provided schema. Do not include any extra text.`;

    const params = await callGemini<ColorGradeParams>([], prompt, gradeSchema);
    if (!params.lift || !params.gamma || !params.gain || params.saturation === undefined) {
      throw new Error("AI response was missing required color parameters for palette update.");
    }
    return params;
}

export async function autoAdjustColorGroup(groupName: string, currentShades: string[]): Promise<{ shades: string[] }> {
    const prompt = `You are a color theory expert AI. A color group from an image palette, named "${groupName}", currently has these shades: ${JSON.stringify(currentShades)}.
The user wants to auto-adjust this group to create a more beautiful and harmonious gradient that still represents the original intent of "${groupName}".
Generate a new array of hex color codes for this group, with the same number of shades as the original. The shades should form a smooth gradient and be ordered from darkest to lightest.
The output must be a single, valid JSON object that strictly adheres to the provided schema. Do not include any text, explanations, or code block fences.`;
    
    const result = await callGemini<{ shades: string[] }>([], prompt, autoAdjustShadesSchema);

    if (!result.shades || !Array.isArray(result.shades) || result.shades.length === 0) {
        throw new Error("AI response was missing the 'shades' array for auto-adjustment.");
    }
    return result;
}