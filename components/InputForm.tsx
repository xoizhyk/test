import React, { useState, useCallback, useRef } from 'react';
import type { LutRequest, LutType, ImageData } from '../types';
import { LUT_TYPES } from '../constants';
import { GenerateIcon, UploadIcon } from './icons';

interface InputFormProps {
  onGenerate: (request: LutRequest, imageData: ImageData) => void;
  isLoading: boolean;
  loadingMessage: string;
}

export const InputForm: React.FC<InputFormProps> = ({ onGenerate, isLoading, loadingMessage }) => {
  const [lutType, setLutType] = useState<LutType>('33x33x33 .cube');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = useCallback((selectedFile: File | undefined) => {
    if (selectedFile && selectedFile.type.startsWith('image/')) {
      setFile(selectedFile);
      const newPreviewUrl = URL.createObjectURL(selectedFile);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(newPreviewUrl);
    } else if (selectedFile) {
      alert("Please select a valid image file.");
    }
  }, [previewUrl]);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFileChange(e.dataTransfer.files[0]);
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (file) {
      const base64 = await fileToBase64(file);
      const imageData = { base64, mimeType: file.type };
      onGenerate({ lutType }, imageData);
    }
  }, [file, lutType, onGenerate]);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">
          Reference Image
        </label>
        <div 
          className={`relative border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors duration-200 ${isDragging ? 'border-sky-500 bg-sky-900/50' : 'border-gray-600 hover:border-sky-600'}`}
          onClick={() => fileInputRef.current?.click()}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/png, image/jpeg, image/webp"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          {previewUrl ? (
             <img src={previewUrl} alt="Reference Preview" className="mx-auto max-h-48 rounded-md object-contain" />
          ) : (
            <div className="text-gray-400">
              <UploadIcon className="w-8 h-8 mx-auto mb-2"/>
              <p className="font-semibold">Click to upload or drag & drop</p>
              <p className="text-xs">PNG, JPG, WEBP</p>
            </div>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="lut_type" className="block text-sm font-medium text-gray-300 mb-1">
          LUT Type
        </label>
        <select
          id="lut_type"
          value={lutType}
          onChange={(e) => setLutType(e.target.value as LutType)}
          className="w-full bg-gray-700 border border-gray-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition"
        >
          {LUT_TYPES.map((type) => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={isLoading || !file}
        className="w-full flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-colors duration-300 shadow-md mt-6"
      >
        {isLoading ? (
          <>
            <div className="w-5 h-5 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
            {loadingMessage}
          </>
        ) : (
          <>
            <GenerateIcon className="w-5 h-5"/>
            Generate LUT
          </>
        )}
      </button>
    </form>
  );
};