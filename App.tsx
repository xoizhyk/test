import React, { useState, useCallback, useEffect, useRef } from 'react';
import { InputForm } from './components/InputForm';
import { OutputDisplay } from './components/OutputDisplay';
import { generateInitialGradeAndPalette, buildLutString } from './services/lutGenerator';
import { getGradeFromPalette } from './services/geminiService';
import type { LutRequest, ImageData, PaletteResponse, ColorGradeParams } from './types';
import { PaletteIcon } from './components/icons';

const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('Generating...');
  const [error, setError] = useState<string | null>(null);
  const [lutOutput, setLutOutput] = useState<string>('');
  const [paletteInfo, setPaletteInfo] = useState<PaletteResponse | null>(null);
  const [baseColorParams, setBaseColorParams] = useState<ColorGradeParams | null>(null);
  const [activeLutRequest, setActiveLutRequest] = useState<LutRequest | null>(null);
  
  const [testFileUrl, setTestFileUrl] = useState<string | null>(null);
  const [testFileType, setTestFileType] = useState<'image' | 'video' | null>(null);

  const debounceTimeoutRef = useRef<number | null>(null);

  const handleGenerate = useCallback(async (request: LutRequest, imageData: ImageData) => {
    setIsLoading(true);
    setLoadingMessage('Generating...');
    setError(null);
    setLutOutput('');
    setPaletteInfo(null);
    setBaseColorParams(null);
    setActiveLutRequest(request);
    
    try {
      const { palette, params } = await generateInitialGradeAndPalette(
        imageData,
        (status) => setLoadingMessage(status)
      );
      
      setPaletteInfo(palette);
      setBaseColorParams(params);

      const lutSize = parseInt(request.lutType.split('x')[0], 10);
      const lutString = buildLutString(params, isNaN(lutSize) ? 33 : lutSize);
      setLutOutput(lutString);

    } catch (e) {
      if (e instanceof Error) {
        setError(e.message);
      } else {
        setError('An unknown error occurred during LUT generation.');
      }
      setLutOutput('');
    } finally {
      setIsLoading(false);
      setLoadingMessage('Generating...');
    }
  }, []);

  const handlePaletteChange = useCallback((newPalette: PaletteResponse) => {
    setPaletteInfo(newPalette); // Update UI immediately

    if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = window.setTimeout(async () => {
        if (!baseColorParams || !activeLutRequest) return;
        
        setIsUpdating(true);
        setError(null);

        try {
            const newParams = await getGradeFromPalette(newPalette, baseColorParams);
            
            const lutSize = parseInt(activeLutRequest.lutType.split('x')[0], 10);
            const newLut = buildLutString(newParams, isNaN(lutSize) ? 33 : lutSize);
            setLutOutput(newLut);
            // We can also update the base params to allow for iterative changes
            setBaseColorParams(newParams);

        } catch (e) {
            console.error("Failed to update LUT from palette:", e);
            // Optionally set a non-blocking error message
        } finally {
            setIsUpdating(false);
        }
    }, 500); // 500ms debounce time
  }, [baseColorParams, activeLutRequest]);


  const handleTestFileChange = useCallback((selectedFile: File | undefined) => {
    if (testFileUrl) {
      URL.revokeObjectURL(testFileUrl);
    }

    if (selectedFile) {
      const newUrl = URL.createObjectURL(selectedFile);
      setTestFileUrl(newUrl);

      if (selectedFile.type.startsWith('image/')) {
        setTestFileType('image');
      } else if (selectedFile.type.startsWith('video/')) {
        setTestFileType('video');
      } else {
        alert("Unsupported file type. Please upload an image or video.");
        setTestFileUrl(null);
        setTestFileType(null);
        URL.revokeObjectURL(newUrl);
      }
    } else {
      setTestFileUrl(null);
      setTestFileType(null);
    }
  }, [testFileUrl]);

  useEffect(() => {
    return () => {
      if (testFileUrl) {
        URL.revokeObjectURL(testFileUrl);
      }
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [testFileUrl]);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans flex flex-col items-center py-10 px-4">
      <div className="w-full max-w-4xl mx-auto">
        <header className="text-center mb-10">
          <div className="flex justify-center items-center gap-4 mb-2">
            <PaletteIcon className="w-10 h-10 text-sky-400"/>
            <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight">AI LUT Creator</h1>
          </div>
          <p className="text-lg text-gray-400">
            Generate a professional color grading LUT from your own reference image.
          </p>
        </header>

        <main className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-gray-800 p-6 rounded-2xl border border-gray-700 shadow-lg">
            <InputForm onGenerate={handleGenerate} isLoading={isLoading} loadingMessage={loadingMessage} />
          </div>
          <div className="bg-gray-800 p-6 rounded-2xl border border-gray-700 shadow-lg flex flex-col">
            <h2 className="text-2xl font-semibold mb-4 text-white">Generated Output</h2>
            <OutputDisplay 
              isLoading={isLoading}
              isUpdating={isUpdating}
              error={error} 
              lutOutput={lutOutput}
              paletteInfo={paletteInfo}
              testFileUrl={testFileUrl}
              testFileType={testFileType}
              onTestFileChange={handleTestFileChange}
              onPaletteChange={handlePaletteChange}
            />
          </div>
        </main>
        
        <footer className="text-center mt-12 text-gray-500">
          <p>Powered by Gemini for advanced color analysis. Designed for filmmakers and colorists.</p>
        </footer>
      </div>
    </div>
  );
};

export default App;