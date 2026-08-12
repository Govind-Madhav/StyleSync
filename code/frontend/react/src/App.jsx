import { useCallback, useEffect, useMemo, useState } from "react";
import Background3D from "./components/Background3D";
import LiveTryOn from "./LiveTryOn";
import { Camera, Image as ImageIcon, Loader2, Sparkles, LogOut, ShieldCheck, Mail, Lock, User, Phone } from "lucide-react";
import "./styles.css";

const API_BASE = "http://localhost:4000";

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function AuthScreen({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!identifier || !password) return;

    setError("");
    setLoading(true);

    try {
      const endpoint = isLogin ? "/auth/login" : "/auth/register";
      const payload = isLogin 
        ? { identifier, password } 
        : { email: identifier, password, name, phoneNumber, username: identifier.split("@")[0] };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonSafe(res);

      if (!res.ok) {
        throw new Error(data.message || data.error || "Authentication failed");
      }

      if (isLogin) {
        const token = data.accessToken || data.tokens?.access?.token;
        if (!token) throw new Error("No access token provided by server");
        await onLogin(token);
      } else {
        setStep(2);
        setError("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    if (!otp) return;

    setError("");
    setLoading(true);

    try {
      const verifyRes = await fetch(`${API_BASE}/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: otp }),
      });
      const verifyData = await parseJsonSafe(verifyRes);
      if (!verifyRes.ok) throw new Error(verifyData.message || verifyData.error || "OTP Verification failed");

      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const loginData = await parseJsonSafe(loginRes);
      if (!loginRes.ok) throw new Error(loginData.message || loginData.error || "Login failed after verification");

      const token = loginData.accessToken || loginData.tokens?.access?.token;
      if (!token) throw new Error("No access token provided after verification login");
      
      await onLogin(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid OTP or Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 w-full max-w-md mx-auto relative z-10 transition-all duration-500 ease-in-out">
      <div className="glass-card w-full p-8 md:p-10 transform translate-y-0 opacity-100 animate-[fadeIn_0.5s_ease-out]">
        
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 bg-brand-500/20 rounded-2xl mb-4 border border-brand-500/30">
            <Sparkles className="w-8 h-8 text-brand-400" />
          </div>
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-brand-300 to-purple-400">
            StyleSync
          </h1>
          <p className="text-slate-400 mt-2 text-sm">
            {step === 2 ? "Verify your email" : (isLogin ? "Welcome back, trendsetter" : "Join the fashion revolution")}
          </p>
        </div>

        {error && (
          <div className={`p-4 rounded-xl mb-6 text-sm flex items-start gap-3 ${error.includes("successful") ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
            <span className="mt-0.5">{error.includes("successful") ? '✨' : '⚠️'}</span>
            <p className="flex-1">{error}</p>
          </div>
        )}

        {step === 2 ? (
          <form onSubmit={handleOtpSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">6-Digit Code</label>
              <div className="relative">
                <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="000000"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                  className="glass-input pl-12 text-center text-xl tracking-[0.5em] font-mono font-bold"
                  required
                />
              </div>
              <p className="text-xs text-slate-400 text-center mt-3">Code sent to <span className="text-white font-medium">{identifier}</span></p>
            </div>
            
            <button type="submit" disabled={loading || otp.length < 6} className="glass-button flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify Code"}
            </button>

            <div className="text-center">
              <button 
                type="button" 
                onClick={() => { setStep(1); setOtp(""); setError(""); }} 
                className="text-sm text-brand-400 hover:text-brand-300 transition-colors"
              >
                Cancel & Go Back
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-5">
            {!isLogin && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300 ml-1">Full Name</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="glass-input pl-12"
                    required
                  />
                </div>
              </div>
            )}

            {!isLogin && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300 ml-1">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="tel"
                    placeholder="Your phone number"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="glass-input pl-12"
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Email</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  placeholder="your@email.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="glass-input pl-12"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300 ml-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="glass-input pl-12"
                  required
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="glass-button mt-2 flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (isLogin ? "Log In" : "Sign Up")}
            </button>
          </form>
        )}

        {step === 1 && (
          <div className="mt-8 text-center text-sm text-slate-400">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <button 
              onClick={() => { setIsLogin(!isLogin); setError(""); }}
              className="font-medium text-brand-400 hover:text-brand-300 transition-colors ml-1"
            >
              {isLogin ? "Create one" : "Log in"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StaticTryOn({ token }) {
  const [personImage, setPersonImage] = useState(null);
  const [clothImage, setClothImage] = useState(null);
  const [garmentCategory, setGarmentCategory] = useState("upper_body");
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState("idle");
  const [resultUrl, setResultUrl] = useState("");
  const [resultImageError, setResultImageError] = useState("");
  const [error, setError] = useState("");

  const canSubmit = useMemo(() => personImage && clothImage, [personImage, clothImage]);

  const onGenerate = async () => {
    if (!canSubmit) return;
    setError("");
    setResultImageError("");
    setStatus("uploading");
    setResultUrl("");

    try {
      const form = new FormData();
      form.append("personImage", personImage);
      form.append("clothImage", clothImage);
      form.append("garmentCategory", garmentCategory);

      const createRes = await fetch(`${API_BASE}/api/tryon/jobs`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: form,
      });

      const createData = await parseJsonSafe(createRes);
      if (!createRes.ok) {
        if (createRes.status === 401) {
          throw new Error("Session expired. Please log in again.");
        }
        throw new Error(createData.message || createData.error || "Failed to create try-on job");
      }

      setJobId(createData.jobId);
      setStatus("processing");

      let attempts = 0;
      const maxAttempts = 60;
      const baseDelay = 1000;

      const poll = async () => {
        let jobRes = null;
        let jobData = {};
        let lastError = null;

        // Retry up to 3 times with exponential backoff within this poll
        for (let retry = 0; retry < 3; retry += 1) {
          try {
            jobRes = await fetch(`${API_BASE}/api/tryon/jobs/${createData.jobId}?t=${Date.now()}`, {
              headers: { "Authorization": `Bearer ${token}` },
              cache: "no-store",
              signal: AbortSignal.timeout(8000), // 8 second timeout per request
            });
            jobData = await parseJsonSafe(jobRes);
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
            if (retry < 2) {
              await new Promise((resolve) => setTimeout(resolve, 300 * (retry + 1)));
            }
          }
        }

        // If all retries failed, handle gracefully
        if (lastError || !jobRes) {
          attempts += 1;
          if (attempts >= maxAttempts) {
            throw new Error("Network timeout. Job processing took too long. Please check back later.");
          }
          // Exponential backoff: increase delay as attempts increase
          const delay = Math.min(baseDelay * Math.min(attempts / 10, 2), 5000);
          await new Promise((resolve) => setTimeout(resolve, delay));
          await poll();
          return;
        }

        // Check response status
        if (!jobRes.ok) {
          if (jobRes.status === 401) {
            throw new Error("Session expired. Please log in again.");
          }
          if (jobRes.status === 404) {
            throw new Error("Job not found. It may have been deleted.");
          }
          // For 5xx errors, retry
          if (jobRes.status >= 500) {
            attempts += 1;
            if (attempts >= maxAttempts) {
              throw new Error("Server error. Processing failed.");
            }
            await new Promise((resolve) => setTimeout(resolve, baseDelay * 2));
            await poll();
            return;
          }
          throw new Error(jobData.message || jobData.error || `Server error: ${jobRes.status}`);
        }

        setStatus(jobData.status);

        if (jobData.status === "completed" || jobData.status === "COMPLETED") {
          const baseUrl = jobData.resultAbsoluteUrl || (jobData.resultUrl ? `${API_BASE}${jobData.resultUrl}` : "");
          if (!baseUrl) {
            throw new Error("Job completed but result URL is missing");
          }
          // Add cache-busting query parameter to ensure fresh image
          const resolvedResultUrl = `${baseUrl}?t=${Date.now()}`;
          
          // Validate image can be loaded before showing it
          try {
            const imageRes = await fetch(resolvedResultUrl, { 
              cache: "no-store"
            });
            if (!imageRes.ok) {
              throw new Error(`Failed to load result image (HTTP ${imageRes.status}): ${imageRes.statusText}`);
            }
            // Verify it's actually an image
            const contentType = imageRes.headers.get("content-type");
            if (!contentType || !contentType.includes("image")) {
              throw new Error(`Invalid response type: expected image but got ${contentType}`);
            }
          } catch (imgErr) {
            throw new Error(`Result image is unavailable: ${imgErr instanceof Error ? imgErr.message : "Unknown error"}`);
          }
          
          setResultUrl(resolvedResultUrl);
          return;
        }
        if (jobData.status === "failed" || jobData.status === "FAILED") {
          throw new Error(jobData.errorMessage || "Processing failed");
        }

        attempts += 1;
        if (attempts >= maxAttempts) {
          throw new Error("Processing timeout. Please try again.");
        }

        // Progressive backoff: increase delay as job takes longer
        const delayMs = Math.min(500 + attempts * 200, 4000);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        await poll();
      };

      await poll();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Unexpected error");
    }
  };

  return (
    <div className="glass-card p-6 md:p-8 w-full max-w-6xl mx-auto animate-[fadeIn_0.5s_ease-out]">
      <div className="flex flex-col md:flex-row items-center justify-between mb-8 pb-6 border-b border-white/10 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <ImageIcon className="w-6 h-6 text-brand-400" />
            AI High-Res Try-On
          </h2>
          <p className="text-slate-400 mt-1">Upload your photo and a garment to generate a photorealistic fit.</p>
        </div>
        <button 
          disabled={!canSubmit || status === "uploading" || status === "processing"} 
          onClick={onGenerate}
          className="glass-button w-full md:w-auto px-8 shrink-0 flex items-center justify-center gap-2"
        >
          {(status === "uploading" || status === "processing") ? (
            <><Loader2 className="w-5 h-5 animate-spin"/> Processing...</>
          ) : (
            <><Sparkles className="w-5 h-5"/> Generate Magic</>
          )}
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-8 mb-8">
        <FileUploadBox 
          label="Your Photo" 
          icon={<User className="w-12 h-12 text-slate-500 mb-4" />}
          file={personImage} 
          onChange={(e) => setPersonImage(e.target.files?.[0] || null)} 
        />
        <FileUploadBox 
          label="Garment Image" 
          icon={<ImageIcon className="w-12 h-12 text-brand-500/50 mb-4" />}
          file={clothImage} 
          onChange={(e) => setClothImage(e.target.files?.[0] || null)} 
        />
      </div>

      <div className="mb-8 rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5">
        <label className="block text-sm text-slate-300 mb-2">Garment Type</label>
        <select
          value={garmentCategory}
          onChange={(e) => setGarmentCategory(e.target.value)}
          className="glass-input"
        >
          <option value="upper_body">Upper Body (shirts, t-shirts, tops)</option>
          <option value="lower_body">Lower Body (pants, skirts)</option>
          <option value="dresses">Dress</option>
        </select>
      </div>

      {error && <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl mb-6">{error}</div>}
      
      {status !== "idle" && !resultUrl && !error && (
        <div className="p-6 rounded-2xl bg-white/5 border border-brand-500/30 text-center animate-pulse">
          <Loader2 className="w-8 h-8 animate-spin text-brand-400 mx-auto mb-3" />
          <p className="text-brand-300 font-medium">Style mapping in progress...</p>
          <p className="text-slate-400 text-sm mt-1">This takes ~15-30 seconds. Job ID: {jobId}</p>
        </div>
      )}

      {resultUrl && (
        <div className="mt-8 animate-[fadeIn_0.8s_ease-out]">
          <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-white">
            <Sparkles className="w-5 h-5 text-brand-400" />
            Your New Look
          </h3>
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-dark-900/80 shadow-2xl p-2 md:p-4">
            {resultImageError ? (
              <div className="flex items-center justify-center min-h-[300px] bg-red-500/10 border border-red-500/20 rounded-lg">
                <div className="text-center">
                  <p className="text-red-400 font-medium">Failed to load result image</p>
                  <p className="text-red-300/60 text-sm mt-1">{resultImageError}</p>
                </div>
              </div>
            ) : (
              <img 
                src={resultUrl} 
                alt="Try-on result" 
                className="w-full max-h-[82vh] object-contain" 
                onError={(e) => {
                  setResultImageError("The image could not be loaded. The file may be missing or corrupted.");
                  console.error("Image load failed:", e);
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FileUploadBox({ label, icon, file, onChange }) {
  return (
    <label className="relative group cursor-pointer flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed border-white/20 bg-white/5 hover:bg-white/10 hover:border-brand-500/50 transition-all duration-300 min-h-[240px]">
      <input type="file" accept="image/*" onChange={onChange} className="hidden" />
      
      {file ? (
        <div className="text-center">
          <div className="w-20 h-20 mx-auto rounded-xl overflow-hidden mb-4 border border-brand-500/30">
            <img src={URL.createObjectURL(file)} className="w-full h-full object-cover" alt="Preview" />
          </div>
          <p className="text-white font-medium truncate max-w-[200px]">{file.name}</p>
          <p className="text-xs text-brand-400 mt-2">Click to replace</p>
        </div>
      ) : (
        <div className="text-center flex flex-col items-center">
          {icon}
          <p className="text-lg font-medium text-slate-300">{label}</p>
          <p className="text-sm text-slate-500 mt-2">Click to browse or drag & drop</p>
        </div>
      )}
    </label>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("stylesync.accessToken") || "");
  const [currentUser, setCurrentUser] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [activeTab, setActiveTab] = useState("static");

  const fetchCurrentUser = useCallback(async (accessToken) => {
    let lastError = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
        });

        const payload = await parseJsonSafe(response);

        if (response.status === 401) {
          throw new Error("Session expired. Please log in again.");
        }

        if (!response.ok) {
          throw new Error(payload.error || payload.message || "Failed to load user profile");
        }

        if (!payload?.user?.id) {
          throw new Error("Invalid user profile response from server");
        }

        return payload.user;
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        }
      }
    }

    throw lastError || new Error("Failed to load user profile");
  }, []);

  const handleLogin = useCallback(async (accessToken) => {
    setProfileError("");
    setProfileLoading(true);

    try {
      const user = await fetchCurrentUser(accessToken);
      localStorage.setItem("stylesync.accessToken", accessToken);
      setToken(accessToken);
      setCurrentUser(user);
    } catch (err) {
      setToken("");
      setCurrentUser(null);
      localStorage.removeItem("stylesync.accessToken");
      throw err;
    } finally {
      setProfileLoading(false);
    }
  }, [fetchCurrentUser]);

  const handleLogout = useCallback(() => {
    setToken("");
    setCurrentUser(null);
    setProfileError("");
    localStorage.removeItem("stylesync.accessToken");
  }, []);

  useEffect(() => {
    if (!token || currentUser) {
      return;
    }

    let canceled = false;
    setProfileLoading(true);
    setProfileError("");

    const loadProfile = async () => {
      try {
        const user = await fetchCurrentUser(token);
        if (!canceled) {
          setCurrentUser(user);
        }
      } catch (err) {
        if (!canceled) {
          setProfileError(err instanceof Error ? err.message : "Failed to restore session");
          setToken("");
          setCurrentUser(null);
          localStorage.removeItem("stylesync.accessToken");
        }
      } finally {
        if (!canceled) {
          setProfileLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      canceled = true;
    };
  }, [token, currentUser, fetchCurrentUser]);

  return (
    <div className="relative min-h-screen text-slate-100 font-sans">
      <Background3D />
      
      {!token ? (
        <AuthScreen onLogin={handleLogin} />
      ) : (
        <div className="flex flex-col min-h-screen z-10 relative">
          {/* NavBar */}
          <nav className="sticky top-0 z-50 bg-dark-900/40 backdrop-blur-xl border-b border-white/10 px-6 py-4 mb-8">
            <div className="max-w-7xl mx-auto flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-brand-400 to-purple-500 rounded-xl flex items-center justify-center shadow-lg transform rotate-3">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <span className="text-2xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                  StyleSync
                </span>
              </div>

              <div className="hidden md:flex items-center gap-3 text-right">
                <div>
                  <p className="text-sm font-medium text-slate-100">
                    {profileLoading ? "Loading profile..." : (currentUser?.name || currentUser?.email || "User")}
                  </p>
                  <p className="text-xs text-slate-400">
                    {currentUser?.phoneNumber || currentUser?.email || ""}
                  </p>
                </div>
              </div>
              
              <button 
                onClick={handleLogout} 
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-300 hover:text-red-400 border border-white/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            </div>
          </nav>

          {profileError && (
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 mb-4">
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
                {profileError}
              </div>
            </div>
          )}

          <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12">
            
            {/* Custom Tab Switcher */}
            <div className="flex justify-center mb-10">
              <div className="inline-flex p-1.5 bg-dark-800/80 backdrop-blur-md rounded-2xl border border-white/5 shadow-inner">
                <button 
                  onClick={() => setActiveTab("static")} 
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all duration-300 ${activeTab === "static" ? 'bg-white/10 text-white shadow-lg border border-white/10' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  <ImageIcon className="w-4 h-4" />
                  Static AI
                </button>
                <button 
                  onClick={() => setActiveTab("live")} 
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all duration-300 ${activeTab === "live" ? 'bg-white/10 text-white shadow-lg border border-white/10' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  <Camera className="w-4 h-4" />
                  Live AR
                </button>
              </div>
            </div>

            {/* Main Content Area */}
            <div className="relative">
              {activeTab === "static" ? (
                <StaticTryOn token={token} />
              ) : (
                <LiveTryOn />
              )}
            </div>

          </main>
        </div>
      )}
    </div>
  );
}
