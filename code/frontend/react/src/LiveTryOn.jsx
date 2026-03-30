import { useEffect, useRef, useState } from "react";
import { Camera, Upload, AlertCircle } from "lucide-react";

function colorDistanceSq(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function removeGarmentBackground(file, tolerance = 46, edgeSoftness = 22) {
  // NOTE: Feature temporarily disabled by request.
  // Returning the original file keeps uploads visible and avoids aggressive foreground erasure.
  // Keep the implementation below for future re-enable/tuning.
  return file;

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas not supported");

  ctx.drawImage(bitmap, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Estimate background color from corners (works for plain backgrounds).
  const corners = [
    [0, 0],
    [canvas.width - 1, 0],
    [0, canvas.height - 1],
    [canvas.width - 1, canvas.height - 1],
  ];

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [x, y] of corners) {
    const i = (y * canvas.width + x) * 4;
    bgR += data[i];
    bgG += data[i + 1];
    bgB += data[i + 2];
  }
  bgR = Math.round(bgR / corners.length);
  bgG = Math.round(bgG / corners.length);
  bgB = Math.round(bgB / corners.length);

  const hard = tolerance * tolerance;
  const soft = (tolerance + edgeSoftness) * (tolerance + edgeSoftness);
  let opaqueCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const d2 = colorDistanceSq(r, g, b, bgR, bgG, bgB);

    if (d2 <= hard) {
      data[i + 3] = 0;
      continue;
    }

    if (d2 < soft) {
      const t = (d2 - hard) / Math.max(1, (soft - hard));
      const alpha = clamp(Math.round(255 * t), 0, 255);
      data[i + 3] = Math.min(data[i + 3], alpha);
    }

    if (data[i + 3] > 25) {
      opaqueCount += 1;
    }
  }

  const totalPixels = canvas.width * canvas.height;
  const foregroundRatio = opaqueCount / Math.max(1, totalPixels);
  if (foregroundRatio < 0.03) {
    throw new Error("Foreground too small after background removal");
  }

  ctx.putImageData(imageData, 0, 0);
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to export processed garment"));
        return;
      }
      const out = new File([blob], `bg-removed-${file.name.replace(/\s+/g, "-")}`, { type: "image/png" });
      resolve(out);
    }, "image/png");
  });
}

export default function LiveTryOn() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [clothImage, setClothImage] = useState(null);
  const [clothFile, setClothFile] = useState(null);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [fitScale, setFitScale] = useState(2.0);
  const [fitYOffset, setFitYOffset] = useState(0.12);
  const [clothOpacity, setClothOpacity] = useState(0.9);
  const [bgTolerance, setBgTolerance] = useState(46);
  const [bgSoftness, setBgSoftness] = useState(22);
  const [autoBgRemove, setAutoBgRemove] = useState(false);
  const [bgNotice, setBgNotice] = useState("");

  useEffect(() => {
    // MediaPipe relies on these global window objects from the CDN
    if (!window.Pose || !window.Camera) {
      console.error("MediaPipe not loaded from CDN");
      return;
    }

    const pose = new window.Pose({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
    });

    pose.setOptions({
      modelComplexity: 2, // Heavy model for max accuracy
      smoothLandmarks: true,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });

    pose.onResults((results) => {
      const canvasCtx = canvasRef.current?.getContext("2d");
      if (!canvasCtx || !results.poseLandmarks) return;

      canvasCtx.save();
      canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      
      // Draw the video frame
      canvasCtx.drawImage(results.image, 0, 0, canvasRef.current.width, canvasRef.current.height);

      const leftShoulder = results.poseLandmarks[11];
      const rightShoulder = results.poseLandmarks[12];
      const leftHip = results.poseLandmarks[23];
      const rightHip = results.poseLandmarks[24];

      if (
        leftShoulder &&
        rightShoulder &&
        leftShoulder.visibility > 0.5 &&
        rightShoulder.visibility > 0.5 &&
        leftHip &&
        rightHip &&
        leftHip.visibility > 0.4 &&
        rightHip.visibility > 0.4 &&
        clothImage
      ) {
        const width = canvasRef.current.width;
        const height = canvasRef.current.height;

        const x1 = leftShoulder.x * width;
        const y1 = leftShoulder.y * height;
        const x2 = rightShoulder.x * width;
        const y2 = rightShoulder.y * height;

        const hipMidX = ((leftHip.x + rightHip.x) / 2) * width;
        const hipMidY = ((leftHip.y + rightHip.y) / 2) * height;

        const shoulderWidth = Math.hypot(x2 - x1, y2 - y1);
        const torsoHeight = Math.max(40, hipMidY - ((y1 + y2) / 2));
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;

        if (shoulderWidth > 20) {
          const targetWidth = shoulderWidth * fitScale;
          const baseHeightFromAspect = (clothImage.height / clothImage.width) * targetWidth;
          const targetHeight = Math.max(baseHeightFromAspect, torsoHeight * 1.25);
          const centerY = midY + torsoHeight * fitYOffset;

          canvasCtx.save();
          canvasCtx.translate(midX, centerY);
          canvasCtx.rotate(angle);
          canvasCtx.globalAlpha = clothOpacity;
          canvasCtx.drawImage(
            clothImage,
            -targetWidth / 2,
            -targetHeight * 0.22,
            targetWidth,
            targetHeight
          );
          canvasCtx.restore();

          // Prevent unused vars if future tuning hides this anchor.
          void hipMidX;
        }
      }
      canvasCtx.restore();
    });
    
    let cameraInstance = null;

    if (videoRef.current) {
      cameraInstance = new window.Camera(videoRef.current, {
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
  }, [clothImage, fitScale, fitYOffset, clothOpacity]);

  const handleClothUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setBgNotice("");
      if (!autoBgRemove) {
        setClothFile(file);
        const img = new window.Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => setClothImage(img);
        return;
      }

      setIsRemovingBg(true);
      try {
        const processed = await removeGarmentBackground(file, bgTolerance, bgSoftness);
        setClothFile(processed);

        const img = new window.Image();
        img.src = URL.createObjectURL(processed);
        img.onload = () => setClothImage(img);
      } catch (err) {
        console.error("Background removal failed, using original image", err);
        setBgNotice("Auto background removal was too aggressive. Using original image.");
        setClothFile(file);
        const img = new window.Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => setClothImage(img);
      } finally {
        setIsRemovingBg(false);
      }
    }
  };

  return (
    <div className="glass-card p-6 md:p-8 w-full max-w-4xl mx-auto animate-[fadeIn_0.5s_ease-out]">
      <div className="flex flex-col md:flex-row items-center justify-between mb-8 pb-6 border-b border-white/10 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <Camera className="w-6 h-6 text-brand-400" />
            Live AR Try-On
          </h2>
          <p className="text-slate-400 mt-1">Real-time virtual mirror powered by MediaPipe pose tracking.</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px] gap-8">
        
        {/* Cinematic Studio Viewport */}
        <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-black/60 shadow-2xl border-4 border-white/5 ring-1 ring-white/20">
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
                Background is auto-removed on upload. Best results still come from flat front-view garments.
              </p>
            </div>

            <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={autoBgRemove}
                onChange={(e) => setAutoBgRemove(e.target.checked)}
              />
              Auto remove background on upload (disabled by default)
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
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Fit Scale</span>
                  <span>{fitScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="1.4"
                  max="2.8"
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
