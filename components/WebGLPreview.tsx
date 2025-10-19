import React, { useRef, useEffect, useState } from 'react';

// --- WebGL Shaders (Upgraded to GLSL 3.0.0 for WebGL2) ---
const vertexShaderSource = `#version 300 es
  in vec4 a_position;
  in vec2 a_texCoord;
  out vec2 v_texCoord;
  void main() {
    gl_Position = a_position;
    v_texCoord = a_texCoord;
  }
`;

const fragmentShaderSource = `#version 300 es
  precision highp float;
  uniform sampler2D u_image;
  uniform highp sampler3D u_lut;
  uniform float u_lutSize;
  uniform float u_sliderPos;
  in vec2 v_texCoord;
  out vec4 outColor;

  vec3 applyLut(vec3 color) {
    float bias = 0.5 / u_lutSize;
    return texture(u_lut, color * (1.0 - 2.0 * bias) + bias).rgb;
  }

  void main() {
    vec4 originalColor = texture(u_image, v_texCoord);
    vec3 gradedColor = applyLut(originalColor.rgb);
    
    // Mix between original and graded based on slider position
    outColor = vec4(mix(originalColor.rgb, gradedColor, step(u_sliderPos, v_texCoord.x)), originalColor.a);
  }
`;

// --- Helper Functions ---
function createShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  console.error('Shader compilation error:', gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

function createProgram(gl: WebGL2RenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) {
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  console.error('Program linking error:', gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

function parseLut(lutString: string): { size: number, data: Float32Array } | null {
    const lines = lutString.split('\n').filter(line => line.trim() !== '' && !line.startsWith('#') && !line.startsWith('TITLE'));
    let size = 0;
    const data: number[] = [];
    
    for (const line of lines) {
        if (line.startsWith('LUT_3D_SIZE')) {
            size = parseInt(line.split(' ')[1], 10);
        } else if (line.match(/^[0-9.eE\s-]+$/)) {
            data.push(...line.trim().split(/\s+/).map(parseFloat));
        }
    }

    if (size > 0 && size * size * size * 3 !== data.length) {
        console.error(`LUT parse error: Size is ${size}, but data length is ${data.length}. Expected ${size*size*size*3}.`);
        return null;
    }
    
    if (size === 0 && data.length > 0) {
        console.error("LUT parse error: Data found but LUT_3D_SIZE is missing or zero.");
        return null;
    }

    return { size, data: new Float32Array(data) };
}

// --- Component ---
interface WebGLPreviewProps {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  lutOutput: string;
}

export const WebGLPreview: React.FC<WebGLPreviewProps> = ({ mediaUrl, mediaType, lutOutput }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const textureRef = useRef<WebGLTexture | null>(null);
  const lutTextureRef = useRef<WebGLTexture | null>(null);
  const animationFrameId = useRef<number>(0);
  
  const [sliderPos, setSliderPos] = useState(0.5);
  const [isDragging, setIsDragging] = useState(false);

  // Initialize WebGL context and shaders
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Request a WebGL2 context
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
    if (!gl) { console.error("WebGL2 not supported"); return; }
    glRef.current = gl;

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vertexShader || !fragmentShader) return;
    const program = createProgram(gl, vertexShader, fragmentShader);
    if (!program) return;
    programRef.current = program;

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), gl.STATIC_DRAW);

    const posLocation = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(posLocation, 2, gl.FLOAT, false, 0, 0);

    const texCoordLocation = gl.getAttribLocation(program, 'a_texCoord');
    gl.enableVertexAttribArray(texCoordLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);

  }, []);

  // Parse and upload LUT data when it changes
  useEffect(() => {
    const gl = glRef.current;
    if (!gl || !lutOutput) return;

    const lutData = parseLut(lutOutput);
    if (!lutData || lutData.size === 0) return;
    
    const { size, data } = lutData;
    
    if (lutTextureRef.current) gl.deleteTexture(lutTextureRef.current);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    
    // Use texImage3D with a sized, floating-point internal format (RGB16F)
    // This is crucial for correctly storing the high-precision float data on the GPU.
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, size, size, size, 0, gl.RGB, gl.FLOAT, data);
    
    lutTextureRef.current = texture;

  }, [lutOutput]);

  // Main render loop
  const drawScene = (source: TexImageSource) => {
    const gl = glRef.current;
    const program = programRef.current;
    if (!gl || !program || !lutTextureRef.current) return;

    if (!textureRef.current) {
        textureRef.current = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, textureRef.current);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    
    gl.bindTexture(gl.TEXTURE_2D, textureRef.current);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textureRef.current);
    gl.uniform1i(gl.getUniformLocation(program, "u_image"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, lutTextureRef.current);
    gl.uniform1i(gl.getUniformLocation(program, "u_lut"), 1);
    
    const lutSize = parseLut(lutOutput)?.size || 33;
    gl.uniform1f(gl.getUniformLocation(program, "u_lutSize"), lutSize);
    gl.uniform1f(gl.getUniformLocation(program, "u_sliderPos"), sliderPos);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  
  // Load media and trigger render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    cancelAnimationFrame(animationFrameId.current);

    if (mediaType === 'image') {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = mediaUrl;
        image.onload = () => {
            if (image.naturalWidth === 0 || image.naturalHeight === 0) return;
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            drawScene(image);
        };
    } else if (mediaType === 'video') {
        const video = videoRef.current;
        if (!video) return;
        video.style.display = 'none';

        const renderLoop = () => {
            if (video.paused || video.ended) return;
            drawScene(video);
            animationFrameId.current = requestAnimationFrame(renderLoop);
        };

        const onLoadedData = () => {
            if (video.videoWidth === 0 || video.videoHeight === 0) return;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
        };

        video.addEventListener('loadeddata', onLoadedData);
        video.addEventListener('playing', renderLoop);
        video.src = mediaUrl;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.play().catch(console.error);
        
        return () => {
          video.removeEventListener('loadeddata', onLoadedData);
          video.removeEventListener('playing', renderLoop);
        }
    }

    return () => cancelAnimationFrame(animationFrameId.current);
  }, [mediaUrl, mediaType, lutOutput, sliderPos]); // Re-render when slider changes
  
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    setSliderPos(Math.max(0, Math.min(1, x / rect.width)));
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.touches[0].clientX - rect.left;
    setSliderPos(Math.max(0, Math.min(1, x / rect.width)));
  };
  
  const handleDragStart = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(true);
  }


  return (
    <div 
        className="relative w-full aspect-video rounded-lg overflow-hidden cursor-ew-resize select-none bg-gray-950/50 touch-none"
        onMouseDown={handleDragStart}
        onMouseUp={() => setIsDragging(false)}
        onMouseLeave={() => setIsDragging(false)}
        onMouseMove={handleMouseMove}
        onTouchStart={handleDragStart}
        onTouchEnd={() => setIsDragging(false)}
        onTouchCancel={() => setIsDragging(false)}
        onTouchMove={handleTouchMove}
    >
        <canvas ref={canvasRef} className="w-full h-full object-contain" />
        <div 
            className="absolute top-0 bottom-0 w-1 bg-sky-400/80 pointer-events-none" 
            style={{ left: `calc(${sliderPos * 100}% - 2px)` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow-lg"></div>
        </div>
        {mediaType === 'video' && <video ref={videoRef} />}
    </div>
  );
};