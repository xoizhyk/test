import React, { useState, useEffect, useRef } from 'react';
import { CopyIcon, CheckIcon, DownloadIcon, SparklesIcon } from './icons';
import { TestFootage } from './TestFootage';
import type { PaletteResponse } from '../types';
import { autoAdjustColorGroup } from '../services/geminiService';


interface OutputDisplayProps {
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  lutOutput: string;
  paletteInfo: PaletteResponse | null;
  testFileUrl: string | null;
  testFileType: 'image' | 'video' | null;
  onTestFileChange: (file: File | undefined) => void;
  onPaletteChange: (palette: PaletteResponse) => void;
}

interface PaletteDisplayProps {
    paletteInfo: PaletteResponse;
    onPaletteChange: (palette: PaletteResponse) => void;
    isUpdating: boolean;
}

const PaletteDisplay: React.FC<PaletteDisplayProps> = ({ paletteInfo, onPaletteChange, isUpdating }) => {
    const [activePicker, setActivePicker] = useState<{ groupIndex: number; shadeIndex: number } | null>(null);
    const [adjustingGroupIndex, setAdjustingGroupIndex] = useState<number | null>(null);
    const pickerPopoverRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (pickerPopoverRef.current && !pickerPopoverRef.current.contains(event.target as Node)) {
                const target = event.target as HTMLElement;
                if (!target.closest('button[data-swatch]')) {
                   setActivePicker(null);
                }
            }
        };

        if (activePicker) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [activePicker]);


    const handleColorChange = (groupIndex: number, shadeIndex: number, newColor: string) => {
        const newPaletteData = JSON.parse(JSON.stringify(paletteInfo));
        newPaletteData.palette[groupIndex].shades[shadeIndex] = newColor;
        onPaletteChange(newPaletteData);
    };

    const handleAutoAdjust = async (groupIndex: number) => {
        setAdjustingGroupIndex(groupIndex);
        try {
            const groupToAdjust = paletteInfo.palette[groupIndex];
            const result = await autoAdjustColorGroup(groupToAdjust.name, groupToAdjust.shades);
            
            const newPaletteData = JSON.parse(JSON.stringify(paletteInfo));
            newPaletteData.palette[groupIndex].shades = result.shades;
            onPaletteChange(newPaletteData);

        } catch (e) {
            console.error("Failed to auto-adjust shades:", e);
        } finally {
            setAdjustingGroupIndex(null);
        }
    };

    return (
      <div className="relative mb-4 animate-fade-in">
         {isUpdating && (
            <div className="absolute inset-0 bg-gray-900/60 flex items-center justify-center z-20 rounded-lg backdrop-blur-sm">
                <div className="flex items-center gap-2 text-sky-300">
                    <div className="w-5 h-5 border-2 border-t-transparent border-sky-400 rounded-full animate-spin"></div>
                    <span className="text-sm font-semibold">Updating grade...</span>
                </div>
            </div>
        )}
        <h3 className="text-lg font-semibold mb-2 text-gray-300 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-sky-400" />
          AI-Extracted Palette
        </h3>
        <div className="bg-gray-900/50 p-4 rounded-lg border border-gray-700 space-y-4">
          <p className="text-sm text-gray-400 italic">"{paletteInfo.mood}"</p>
          <div className="space-y-3">
            {paletteInfo.palette.map((colorGroup, groupIndex) => (
              <div key={`${colorGroup.name}-${groupIndex}`}>
                 <div className="flex items-center gap-2 mb-1">
                    <p className="text-xs font-medium text-gray-400">{colorGroup.name}</p>
                    <button 
                        onClick={() => handleAutoAdjust(groupIndex)}
                        disabled={adjustingGroupIndex === groupIndex}
                        className="text-gray-500 hover:text-sky-400 disabled:text-gray-600 disabled:cursor-wait transition-colors"
                        title="Auto-adjust shades"
                    >
                        {adjustingGroupIndex === groupIndex ? (
                            <div className="w-3 h-3 border-b-2 border-sky-400 rounded-full animate-spin"></div>
                        ) : (
                            <SparklesIcon className="w-3 h-3"/>
                        )}
                    </button>
                 </div>
                <div className="flex gap-1 flex-wrap">
                  {colorGroup.shades.map((color, shadeIndex) => {
                    const isActive = activePicker?.groupIndex === groupIndex && activePicker.shadeIndex === shadeIndex;
                    return (
                        <div key={`${groupIndex}-${shadeIndex}`} className="relative">
                            <button
                                type="button"
                                data-swatch="true"
                                onClick={() => setActivePicker(isActive ? null : { groupIndex, shadeIndex })}
                                className={`w-6 h-6 rounded-md border shadow-sm transition-transform duration-150 ${isActive ? 'border-sky-400 scale-110' : 'border-gray-600/50 hover:scale-110'}`}
                                style={{ backgroundColor: color }}
                                title={`Click to edit ${color}`}
                                aria-label={`Edit color ${color}`}
                            />
                            {isActive && (
                                <div 
                                    ref={pickerPopoverRef}
                                    className="absolute z-10 top-full mt-2 left-1/2 -translate-x-1/2 p-1 bg-gray-700 rounded-lg shadow-xl border border-gray-600"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <input
                                        type="color"
                                        value={color}
                                        onChange={(e) => handleColorChange(groupIndex, shadeIndex, e.target.value)}
                                        className="w-10 h-10 p-0 border-none cursor-pointer bg-transparent"
                                        autoFocus
                                    />
                                </div>
                            )}
                        </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
};

const Skeletons: React.FC = () => (
    <div className="space-y-4 animate-pulse">
        {/* Palette Skeleton */}
        <div className="h-4 bg-gray-700 rounded w-1/2"></div>
        <div className="h-20 bg-gray-700/50 rounded-lg"></div>
        {/* Test Footage Skeleton */}
        <div className="h-4 bg-gray-700 rounded w-1/3 mt-4"></div>
        <div className="aspect-video bg-gray-700/50 rounded-lg"></div>
    </div>
);

const Placeholder: React.FC = () => (
    <div className="text-center text-gray-500 flex flex-col items-center justify-center h-full">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <p className="font-semibold">Your generated LUT will appear here.</p>
        <p className="text-sm">Upload a reference image and click "Generate LUT".</p>
    </div>
);

const LutDataDisplay: React.FC<{ lutOutput: string }> = ({ lutOutput }) => {
    const [isCopied, setIsCopied] = useState(false);

    useEffect(() => {
      if (isCopied) {
        const timer = setTimeout(() => setIsCopied(false), 2000);
        return () => clearTimeout(timer);
      }
    }, [isCopied]);
  
    const handleCopy = () => {
      navigator.clipboard.writeText(lutOutput);
      setIsCopied(true);
    };
  
    const handleDownload = () => {
        const blob = new Blob([lutOutput], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ai_look.cube';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="bg-gray-900 rounded-lg overflow-hidden flex-grow flex flex-col">
          <div className="flex justify-between items-center p-3 bg-gray-950/50 border-b border-gray-700">
            <p className="text-sm font-mono text-gray-400">Generated .cube Data</p>
            <div className="flex items-center gap-2">
              <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 text-sm bg-sky-600 hover:bg-sky-700 text-white px-3 py-1 rounded-md transition-colors font-semibold"
              >
                  <DownloadIcon className="w-4 h-4"/>
                  Download .cube
              </button>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-sm bg-gray-700 hover:bg-gray-600 text-gray-200 px-3 py-1 rounded-md transition-colors"
              >
                {isCopied ? <CheckIcon className="w-4 h-4 text-green-400"/> : <CopyIcon className="w-4 h-4"/>}
                {isCopied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs text-gray-300 overflow-x-auto h-full min-h-[100px] whitespace-pre-wrap font-mono">
            <code>{lutOutput}</code>
          </pre>
        </div>
    );
};

export const OutputDisplay: React.FC<OutputDisplayProps> = ({ isLoading, isUpdating, error, lutOutput, paletteInfo, testFileUrl, testFileType, onTestFileChange, onPaletteChange }) => {
  if (error) {
    return (
      <div className="bg-red-900/20 border border-red-500/50 text-red-300 p-4 rounded-lg h-full flex flex-col items-center justify-center text-center">
        <h3 className="font-bold text-lg mb-2">Error Generating LUT</h3>
        <p className="text-sm">{error}</p>
      </div>
    );
  }

  if (!isLoading && !lutOutput) {
    return <Placeholder />;
  }
  
  if (isLoading && !paletteInfo) {
    return <Skeletons />;
  }

  return (
    <div className="h-full flex flex-col gap-4">
      {paletteInfo && <PaletteDisplay paletteInfo={paletteInfo} onPaletteChange={onPaletteChange} isUpdating={isUpdating} />}
      
      {lutOutput ? (
        <>
            <TestFootage 
                lutOutput={lutOutput} 
                fileUrl={testFileUrl}
                fileType={testFileType}
                onFileChange={onTestFileChange}
            />
            <LutDataDisplay lutOutput={lutOutput} />
        </>
      ) : (
        <div className="space-y-4 animate-pulse">
            <div className="h-4 bg-gray-700 rounded w-1/3 mt-4"></div>
            <div className="aspect-video bg-gray-700/50 rounded-lg"></div>
        </div>
      )}
    </div>
  );
};