import { useEffect, useRef, useState } from "react";
import { Camera, Upload, AlertCircle } from "lucide-react";

async function getExifOrientation(file) {
  if (!file || !String(file.type || "").toLowerCase().includes("jpeg")) {
    return 1;
  }

  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);

  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    return 1;
  }

  let offset = 2;
  while (offset + 1 < view.byteLength) {
    const marker = view.getUint16(offset, false);
    offset += 2;

    if (marker === 0xffe1) {
      if (offset + 2 > view.byteLength) return 1;
      const segmentLength = view.getUint16(offset, false);
      const exifStart = offset + 2;
      const exifEnd = exifStart + segmentLength - 2;

      if (exifEnd > view.byteLength || exifStart + 6 > view.byteLength) {
        return 1;
      }

      if (view.getUint32(exifStart, false) !== 0x45786966) {
        return 1;
      }

      const tiffOffset = exifStart + 6;
      const littleEndian = view.getUint16(tiffOffset, false) === 0x4949;
      const readU16 = (pos) => view.getUint16(pos, littleEndian);
      const readU32 = (pos) => view.getUint32(pos, littleEndian);

      const firstIfdOffset = readU32(tiffOffset + 4);
      let ifdPos = tiffOffset + firstIfdOffset;
      if (ifdPos + 2 > exifEnd) {
        return 1;
      }

      const numEntries = readU16(ifdPos);
      ifdPos += 2;

      for (let i = 0; i < numEntries; i += 1) {
        const entry = ifdPos + i * 12;
        if (entry + 12 > exifEnd) {
          break;
        }

        const tag = readU16(entry);
        if (tag === 0x0112) {
          const orientation = readU16(entry + 8);
          return orientation >= 1 && orientation <= 8 ? orientation : 1;
        }
      }

      return 1;
    }

    if (marker === 0xffda || marker === 0xffd9) {
      break;
    }

    if (offset + 2 > view.byteLength) {
      break;
    }

    const size = view.getUint16(offset, false);
    offset += size;
  }

  return 1;
}

function drawImageWithOrientation(ctx, image, orientation, width, height) {
  switch (orientation) {
    case 2:
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      break;
    case 3:
      ctx.translate(width, height);
      ctx.rotate(Math.PI);
      break;
    case 4:
      ctx.translate(0, height);
      ctx.scale(1, -1);
      break;
    case 5:
      ctx.rotate(0.5 * Math.PI);
      ctx.scale(1, -1);
      break;
    case 6:
      ctx.rotate(0.5 * Math.PI);
      ctx.translate(0, -height);
      break;
    case 7:
      ctx.rotate(0.5 * Math.PI);
      ctx.translate(width, -height);
      ctx.scale(-1, 1);
      break;
    case 8:
      ctx.rotate(-0.5 * Math.PI);
      ctx.translate(-width, 0);
      break;
    default:
      break;
  }

  ctx.drawImage(image, 0, 0, width, height);
}

async function normalizeImageFileOrientation(file) {
  const orientation = await getExifOrientation(file);
  let sourceImage;
  try {
    // Read raw pixels without implicit EXIF transform to avoid double-rotation.
    sourceImage = await createImageBitmap(file, { imageOrientation: "none" });
  } catch {
    sourceImage = await createImageBitmap(file);
  }

  const sourceWidth = sourceImage.width;
  const sourceHeight = sourceImage.height;
  const shouldSwapDimensions = [5, 6, 7, 8].includes(orientation);

  const canvas = document.createElement("canvas");
  canvas.width = shouldSwapDimensions ? sourceHeight : sourceWidth;
  canvas.height = shouldSwapDimensions ? sourceWidth : sourceHeight;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Failed to get canvas context for image normalization");
  }

  drawImageWithOrientation(ctx, sourceImage, orientation, sourceWidth, sourceHeight);

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => {
      if (!result) {
        reject(new Error("Failed to normalize image orientation"));
        return;
      }
      resolve(result);
    }, "image/png");
  });

  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-normalized.png`, {
    type: "image/png",
  });
}

async function loadImageFromFile(file) {
  const src = URL.createObjectURL(file);
  const img = new globalThis.Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = src;
  });
  URL.revokeObjectURL(src);
  return img;
}

function estimateBackgroundColor(data, width, height, stride = 8) {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;

  for (let x = 0; x < width; x += stride) {
    const top = (x * 4);
    const bottom = ((height - 1) * width + x) * 4;
    r += data[top]; g += data[top + 1]; b += data[top + 2];
    r += data[bottom]; g += data[bottom + 1]; b += data[bottom + 2];
    n += 2;
  }

  for (let y = stride; y < height - stride; y += stride) {
    const left = (y * width) * 4;
    const right = (y * width + (width - 1)) * 4;
    r += data[left]; g += data[left + 1]; b += data[left + 2];
    r += data[right]; g += data[right + 1]; b += data[right + 2];
    n += 2;
  }

  if (n === 0) {
    return { r: 255, g: 255, b: 255 };
  }

  return {
    r: r / n,
    g: g / n,
    b: b / n,
  };
}

async function removeGarmentBackground(file, tolerance = 46, edgeSoftness = 22) {
  const image = await loadImageFromFile(file);

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return file;
  }

  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;

  const bg = estimateBackgroundColor(data, canvas.width, canvas.height);
  const softEdge = Math.max(1, edgeSoftness);

  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - bg.r;
    const dg = data[i + 1] - bg.g;
    const db = data[i + 2] - bg.b;
    const distance = Math.sqrt(dr * dr + dg * dg + db * db);

    if (distance <= tolerance) {
      data[i + 3] = 0;
    } else if (distance <= tolerance + softEdge) {
      const alpha = ((distance - tolerance) / softEdge) * 255;
      data[i + 3] = Math.min(data[i + 3], alpha);
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => {
      if (!result) {
        reject(new Error("Failed to export background-removed image"));
        return;
      }
      resolve(result);
    }, "image/png");
  });

  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-nobg.png`, {
    type: "image/png",
  });
}

function getGarmentBounds(image) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }

  ctx.drawImage(image, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  let hasAlphaEdges = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) {
      hasAlphaEdges = true;
      break;
    }
  }

  if (hasAlphaEdges) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        const alpha = data[idx + 3];
        if (alpha > 20) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    const bg = estimateBackgroundColor(data, width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        const dr = data[idx] - bg.r;
        const dg = data[idx + 1] - bg.g;
        const db = data[idx + 2] - bg.b;
        const distance = Math.sqrt(dr * dr + dg * dg + db * db);
        if (distance > 32) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }

  const padX = Math.max(2, Math.round((maxX - minX + 1) * 0.04));
  const padY = Math.max(2, Math.round((maxY - minY + 1) * 0.04));

  const sx = Math.max(0, minX - padX);
  const sy = Math.max(0, minY - padY);
  const ex = Math.min(width - 1, maxX + padX);
  const ey = Math.min(height - 1, maxY + padY);

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx + 1),
    sh: Math.max(1, ey - sy + 1),
  };
}

export default function LiveTryOn() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const lastPoseRef = useRef({
    leftShoulder: null,
    rightShoulder: null,
    leftHip: null,
    rightHip: null,
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [clothImage, setClothImage] = useState(null);
  const [clothBounds, setClothBounds] = useState(null);
  const [clothFile, setClothFile] = useState(null);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [fitScale, setFitScale] = useState(1.25);
  const [fitYOffset, setFitYOffset] = useState(0.28);
  const [sourceTopTrim, setSourceTopTrim] = useState(0.22);
  const [garmentRotationDeg, setGarmentRotationDeg] = useState(0);
  const [clothOpacity, setClothOpacity] = useState(0.9);
  const [bgTolerance, setBgTolerance] = useState(46);
  const [bgSoftness, setBgSoftness] = useState(22);
  const [autoBgRemove, setAutoBgRemove] = useState(false);
  const [bgNotice, setBgNotice] = useState("");

  useEffect(() => {
    // MediaPipe relies on these global objects from the CDN
    if (!globalThis.Pose || !globalThis.Camera) {
      console.error("MediaPipe not loaded from CDN");
      return;
    }

    const pose = new globalThis.Pose({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
    });

    pose.setOptions({
      modelComplexity: 2, // Heavy model for max accuracy
      smoothLandmarks: true,
      minDetectionConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });

    pose.onResults((results) => {
      const canvasCtx = canvasRef.current?.getContext("2d");
      if (!canvasCtx || !canvasRef.current) return;

      canvasCtx.save();
      canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

      // Draw the video frame
      canvasCtx.drawImage(results.image, 0, 0, canvasRef.current.width, canvasRef.current.height);

      const poseLandmarks = results.poseLandmarks;
      if (!poseLandmarks) {
        canvasCtx.restore();
        return;
      }

      const readLandmark = (index, minVisibility, cacheKey) => {
        const landmark = poseLandmarks[index];
        if (landmark && landmark.visibility > minVisibility) {
          lastPoseRef.current[cacheKey] = landmark;
          return landmark;
        }
        return lastPoseRef.current[cacheKey];
      };

      const leftShoulder = readLandmark(11, 0.18, "leftShoulder");
      const rightShoulder = readLandmark(12, 0.18, "rightShoulder");
      const leftHip = readLandmark(23, 0.1, "leftHip");
      const rightHip = readLandmark(24, 0.1, "rightHip");

      const hasShoulders =
        leftShoulder &&
        rightShoulder &&
        (leftShoulder.visibility ?? 1) > 0.05 &&
        (rightShoulder.visibility ?? 1) > 0.05;

      const hasHips =
        leftHip &&
        rightHip &&
        (leftHip.visibility ?? 1) > 0.03 &&
        (rightHip.visibility ?? 1) > 0.03;

      if (hasShoulders && clothImage) {
        const width = canvasRef.current.width;
        const height = canvasRef.current.height;

        const x1 = leftShoulder.x * width;
        const y1 = leftShoulder.y * height;
        const x2 = rightShoulder.x * width;
        const y2 = rightShoulder.y * height;

        const screenLeftShoulder = x1 <= x2 ? { x: x1, y: y1 } : { x: x2, y: y2 };
        const screenRightShoulder = x1 <= x2 ? { x: x2, y: y2 } : { x: x1, y: y1 };

        const hipMidY = hasHips
          ? ((leftHip.y + rightHip.y) / 2) * height
          : null;

        const shoulderWidth = Math.hypot(
          screenRightShoulder.x - screenLeftShoulder.x,
          screenRightShoulder.y - screenLeftShoulder.y,
        );
        const torsoHeight = hasHips
          ? Math.max(40, hipMidY - ((y1 + y2) / 2))
          : Math.max(80, shoulderWidth * 1.3);
        let angle = Math.atan2(
          screenRightShoulder.y - screenLeftShoulder.y,
          screenRightShoulder.x - screenLeftShoulder.x,
        );
        if (angle > Math.PI / 2) {
          angle -= Math.PI;
        }
        if (angle < -Math.PI / 2) {
          angle += Math.PI;
        }
        const midX = (screenLeftShoulder.x + screenRightShoulder.x) / 2;
        const midY = (screenLeftShoulder.y + screenRightShoulder.y) / 2;

        if (shoulderWidth > 20) {
          const source = clothBounds || {
            sx: 0,
            sy: 0,
            sw: clothImage.width,
            sh: clothImage.height,
          };

          const trimmedSy = source.sy + source.sh * sourceTopTrim;
          const trimmedSh = Math.max(1, source.sh * (1 - sourceTopTrim));

          const targetWidth = shoulderWidth * fitScale;
          const baseHeightFromAspect = (trimmedSh / source.sw) * targetWidth;
          const unclampedHeight = Math.max(baseHeightFromAspect, torsoHeight * 1.05);
          const targetHeight = Math.min(unclampedHeight, torsoHeight * 1.55);
          const effectiveYOffset = hasHips ? fitYOffset : 0.18;
          const shoulderLineY = Math.min(y1, y2);
          let centerY = midY + torsoHeight * effectiveYOffset;

          // Keep garment from drifting into the face region.
          const topPadding = targetHeight * 0.08;
          const minTopY = shoulderLineY + 6;
          const currentTopY = centerY - topPadding;
          if (currentTopY < minTopY) {
            centerY += minTopY - currentTopY;
          }

          canvasCtx.save();
          canvasCtx.translate(midX, centerY);
          canvasCtx.rotate(angle + (garmentRotationDeg * Math.PI) / 180);
          canvasCtx.globalAlpha = clothOpacity;
          canvasCtx.drawImage(
            clothImage,
            source.sx,
            trimmedSy,
            source.sw,
            trimmedSh,
            -targetWidth / 2,
            -targetHeight * 0.08,
            targetWidth,
            targetHeight
          );
          canvasCtx.restore();

        }
      }
      canvasCtx.restore();
    });
    
    let cameraInstance = null;

    if (videoRef.current) {
      cameraInstance = new globalThis.Camera(videoRef.current, {
        onFrame: async () => {
          if (videoRef.current) {
            await pose.send({ image: videoRef.current });
          }
        },
        width: 640,
        height: 480,
      });
      cameraInstance.start().then(() => setIsLoaded(true));
    }

    return () => {
      if (cameraInstance) {
        cameraInstance.stop();
      }
      pose.close();
    };
  }, [clothImage, clothBounds, fitScale, fitYOffset, sourceTopTrim, garmentRotationDeg, clothOpacity]);

  const handleClothUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setBgNotice("");
      const orientedFile = await normalizeImageFileOrientation(file);

      if (!autoBgRemove) {
        setClothFile(orientedFile);
        const img = await loadImageFromFile(orientedFile);
        setClothImage(img);
        setClothBounds(getGarmentBounds(img));
        return;
      }

      setIsRemovingBg(true);
      try {
        const processed = await removeGarmentBackground(orientedFile, bgTolerance, bgSoftness);
        setClothFile(processed);
        const img = await loadImageFromFile(processed);
        setClothImage(img);
        setClothBounds(getGarmentBounds(img));
      } catch (err) {
        console.error("Background removal failed, using original image", err);
        setBgNotice("Auto background removal was too aggressive. Using original image.");
        setClothFile(orientedFile);
        const img = await loadImageFromFile(orientedFile);
        setClothImage(img);
        setClothBounds(getGarmentBounds(img));
      } finally {
        setIsRemovingBg(false);
      }
    }
  };

  return (
    <div className="glass-card p-6 md:p-8 w-full max-w-6xl mx-auto animate-[fadeIn_0.5s_ease-out]">
      <div className="flex flex-col md:flex-row items-center justify-between mb-8 pb-6 border-b border-white/10 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <Camera className="w-6 h-6 text-brand-400" />
            Live AR Try-On
          </h2>
          <p className="text-slate-400 mt-1">Real-time virtual mirror powered by MediaPipe pose tracking.</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_340px] gap-8">
        
        {/* Cinematic Studio Viewport */}
        <div className="relative w-full aspect-[4/3] lg:aspect-[16/10] min-h-[420px] rounded-2xl overflow-hidden bg-black/60 shadow-2xl border-4 border-white/5 ring-1 ring-white/20">
          <video ref={videoRef} className="hidden" autoPlay playsInline muted></video>
          
          {/* Keep camera in natural orientation (not mirrored) */}
          <canvas 
            ref={canvasRef} 
            width={640} 
            height={480} 
            className="w-full h-full object-cover"
          />

          {/* Loading Overlay */}
          {!isLoaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
              <div className="w-16 h-16 border-4 border-brand-500/30 border-t-brand-400 rounded-full animate-spin mb-4"></div>
              <p className="text-brand-300 font-medium tracking-wide">Initializing AR Models...</p>
              <p className="text-slate-400 text-sm mt-2">Allow camera access to proceed</p>
            </div>
          )}
          
          {/* Studio Frame Overlay (Corners) */}
          <div className="absolute top-4 left-4 w-8 h-8 border-t-2 border-l-2 border-white/30 pointer-events-none"></div>
          <div className="absolute top-4 right-4 w-8 h-8 border-t-2 border-r-2 border-white/30 pointer-events-none"></div>
          <div className="absolute bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 border-white/30 pointer-events-none"></div>
          <div className="absolute bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 border-white/30 pointer-events-none"></div>
          
          {/* Live Indicator */}
          {isLoaded && (
             <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
               <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
               <span className="text-xs font-semibold tracking-wider text-white">LIVE</span>
             </div>
          )}
        </div>

        {/* Sidebar Controls */}
        <div className="flex flex-col gap-6">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Upload className="w-5 h-5 text-brand-400" />
              Upload Garment
            </h3>
            
            <label className="cursor-pointer group flex flex-col items-center justify-center p-6 border-2 border-dashed border-white/20 hover:border-brand-500/50 rounded-xl transition-all mb-4 bg-white/5 overflow-hidden relative">
              <input type="file" accept="image/png, image/jpeg" onChange={handleClothUpload} className="hidden" />
              {clothFile ? (
                <div className="absolute inset-0">
                  <img src={URL.createObjectURL(clothFile)} alt="Garment" className="w-full h-full object-cover opacity-60 mix-blend-screen" />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-white text-sm font-medium bg-black/60 px-3 py-1 rounded-full">Change File</span>
                  </div>
                </div>
              ) : (
                <div className="text-center relative z-10">
                  <div className="w-12 h-12 rounded-full bg-brand-500/20 flex items-center justify-center mx-auto mb-3 group-hover:bg-brand-500/30 transition-colors">
                    <Upload className="w-6 h-6 text-brand-400" />
                  </div>
                  <span className="text-slate-300 text-sm font-medium group-hover:text-brand-300 transition-colors">
                    {isRemovingBg ? "Removing Background..." : "Select Garment Image"}
                  </span>
                </div>
              )}
            </label>
            
            <div className="flex items-start gap-3 p-3 bg-brand-500/10 rounded-xl border border-brand-500/20">
              <AlertCircle className="w-5 h-5 text-brand-400 shrink-0 mt-0.5" />
              <p className="text-xs text-brand-200/80 leading-relaxed">
                Auto background removal can fail on dark/complex photos. For best results, upload a flat garment image on a plain light background.
              </p>
            </div>

            <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={autoBgRemove}
                onChange={(e) => setAutoBgRemove(e.target.checked)}
              />
              <span>Auto remove background on upload (optional)</span>
            </label>

            {bgNotice && (
              <div className="mt-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                {bgNotice}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>BG Tolerance</span>
                  <span>{bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min="18"
                  max="90"
                  step="1"
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>BG Softness</span>
                  <span>{bgSoftness}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="42"
                  step="1"
                  value={bgSoftness}
                  onChange={(e) => setBgSoftness(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGarmentRotationDeg((prev) => {
                    const next = prev - 90;
                    return next < -180 ? next + 360 : next;
                  })}
                  className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-slate-200 text-xs hover:bg-white/10"
                >
                  Rotate -90deg
                </button>
                <button
                  type="button"
                  onClick={() => setGarmentRotationDeg((prev) => {
                    const next = prev + 90;
                    return next > 180 ? next - 360 : next;
                  })}
                  className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-slate-200 text-xs hover:bg-white/10"
                >
                  Rotate +90deg
                </button>
                <button
                  type="button"
                  onClick={() => setGarmentRotationDeg(0)}
                  className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-slate-200 text-xs hover:bg-white/10"
                >
                  Reset
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Fit Scale</span>
                  <span>{fitScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="2.2"
                  step="0.05"
                  value={fitScale}
                  onChange={(e) => setFitScale(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Vertical Offset</span>
                  <span>{fitYOffset.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="-0.05"
                  max="0.35"
                  step="0.01"
                  value={fitYOffset}
                  onChange={(e) => setFitYOffset(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Top Trim</span>
                  <span>{Math.round(sourceTopTrim * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.45"
                  step="0.01"
                  value={sourceTopTrim}
                  onChange={(e) => setSourceTopTrim(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Garment Rotation</span>
                  <span>{garmentRotationDeg}deg</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="5"
                  value={garmentRotationDeg}
                  onChange={(e) => setGarmentRotationDeg(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Garment Opacity</span>
                  <span>{Math.round(clothOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.55"
                  max="1"
                  step="0.01"
                  value={clothOpacity}
                  onChange={(e) => setClothOpacity(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </div>
          
          <div className="flex-1 rounded-2xl bg-gradient-to-b from-white/5 focus-to-transparent border border-white/10 p-6 flex flex-col justify-end">
             <div className="text-center">
                <p className="text-xs text-slate-500 uppercase tracking-widest font-semibold mb-2">Instructions</p>
                <p className="text-sm text-slate-400">Step back 3 feet. Make sure your torso is fully visible in the frame.</p>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}
