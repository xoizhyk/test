import React, { useState, useRef } from 'react';
import { UploadIcon, VideoIcon } from './icons';
import { WebGLPreview } from './WebGLPreview';

interface TestFootageProps {
    lutOutput: string;
    fileUrl: string | null;
    fileType: 'image' | 'video' | null;
    onFileChange: (file: File | undefined) => void;
}

export const TestFootage: React.FC<TestFootageProps> = ({ lutOutput, fileUrl, fileType, onFileChange }) => {
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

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
        onFileChange(e.dataTransfer.files[0]);
    };

    return (
        <div>
            <h3 className="text-lg font-semibold mb-2 text-gray-300">Test on Your Footage</h3>
            {fileUrl && fileType ? (
                 <div>
                    <WebGLPreview 
                        mediaUrl={fileUrl} 
                        mediaType={fileType} 
                        lutOutput={lutOutput} 
                    />
                    <button
                        onClick={() => onFileChange(undefined)}
                        className="w-full text-center mt-2 text-sm text-sky-400 hover:text-sky-300"
                    >
                        Test another file
                    </button>
                </div>
            ) : (
                <div 
                    className={`relative border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors duration-200 aspect-video flex flex-col items-center justify-center ${isDragging ? 'border-sky-500 bg-sky-900/50' : 'border-gray-600 hover:border-sky-600'}`}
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
                        accept="image/png, image/jpeg, image/webp, video/mp4, video/quicktime, video/webm"
                        onChange={(e) => onFileChange(e.target.files?.[0])}
                    />
                    <div className="text-gray-400">
                        <div className="flex justify-center gap-4">
                          <UploadIcon className="w-8 h-8 mx-auto mb-2"/>
                          <VideoIcon className="w-8 h-8 mx-auto mb-2"/>
                        </div>
                        <p className="font-semibold">Drop an image or video here</p>
                        <p className="text-xs">Or click to select a file</p>
                    </div>
                </div>
            )}
        </div>
    );
};